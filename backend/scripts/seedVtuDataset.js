require('dotenv').config({ path: require('path').join(__dirname, '../.env') });
const fs = require('fs');
const path = require('path');
const mongoose = require('mongoose');
const User = require('../models/User');
const Organization = require('../models/Organization');
const Branch = require('../models/Branch');
const AcademicRecord = require('../models/AcademicRecord');
const { ensureDefaultCollegeBucket } = require('../utils/collegeHelper');
const { generateFileHash } = require('../utils/fileHash');
const { generateAcademicCertificateSvg } = require('../utils/certificateSvg');
const { recordAuditEvent } = require('../utils/audit');
const blockchainService = require('../utils/blockchainService');
const blockchainQueue = require('../utils/blockchainQueue');

const DATASET_PATH = path.join(__dirname, '../data/vtu_dataset.json');

async function seedVtuDataset() {
    if (!fs.existsSync(DATASET_PATH)) {
        throw new Error(`Dataset file not found at ${DATASET_PATH}`);
    }

    const dataset = JSON.parse(fs.readFileSync(DATASET_PATH, 'utf8'));

    await mongoose.connect(process.env.MONGODB_URI, {
        useNewUrlParser: true,
        useUnifiedTopology: true
    });
    console.log('✓ Connected to MongoDB');

    const blockchainReady = await blockchainService.initialize();
    if (blockchainReady) {
        const loaded = await blockchainService.loadContract();
        if (!loaded) {
            console.log('📝 Deploying smart contract to Ganache...');
            await blockchainService.deployContract();
        }
    } else {
        console.warn('⚠️ Ganache not running — credentials will be queued locally until Ganache is started.');
    }

    // 1. Ensure Super Admin (VTU Authority)
    const superAdminEmail = (process.env.SUPER_ADMIN_EMAIL || 'admin@example.com').toLowerCase();
    let superAdmin = await User.findOne({ role: 'super_admin' });
    if (!superAdmin) {
        superAdmin = await User.create({
            email: superAdminEmail,
            password: process.env.SUPER_ADMIN_PASSWORD || 'Admin@123',
            name: 'VTU Super Administrator',
            role: 'super_admin',
            isEmailVerified: true,
            isApproved: true
        });
        console.log(`✓ Super Admin created: ${superAdmin.email}`);
    }

    // 2. Seed VTU Affiliated Colleges
    const collegeMap = {};
    const bucketMap = {};

    for (const col of dataset.colleges || []) {
        const code = col.code.toUpperCase().trim();
        let org = await Organization.findOne({ code });
        if (!org) {
            org = await Organization.create({
                name: col.name,
                code,
                description: col.description,
                status: col.status || 'active',
                approvedBy: col.status === 'active' ? superAdmin._id : undefined,
                approvedAt: col.status === 'active' ? new Date() : undefined
            });
            console.log(`🏛️ College created: ${org.name} (${org.code}) [${org.status}]`);
        }
        const bucket = await ensureDefaultCollegeBucket(org._id, 'MAIN', 'College Academic Administration');
        collegeMap[code] = org;
        bucketMap[code] = bucket;
    }

    // 3. Seed College Admins
    const adminMap = {};
    for (const adm of dataset.collegeAdmins || []) {
        const org = collegeMap[adm.collegeCode.toUpperCase()];
        const bucket = bucketMap[adm.collegeCode.toUpperCase()];
        if (!org || !bucket) continue;

        const email = adm.email.toLowerCase().trim();
        let user = await User.findOne({ email });
        if (!user) {
            user = await User.create({
                email,
                password: adm.password || 'Admin@123',
                name: adm.name,
                department: adm.department || 'Academic Office',
                role: 'org_admin',
                organizationId: org._id,
                branchId: bucket._id,
                isEmailVerified: true,
                isApproved: adm.isApproved !== false,
                approvedBy: adm.isApproved !== false ? superAdmin._id : undefined
            });
            console.log(`👤 College Admin created: ${user.name} (${user.email}) -> ${org.code}`);
        }
        if (user.isApproved) {
            await Branch.findByIdAndUpdate(bucket._id, { $addToSet: { admins: user._id } });
        }
        adminMap[adm.collegeCode.toUpperCase()] = user;
    }

    // 4. Seed Students
    const studentMap = {};
    for (const stu of dataset.students || []) {
        const org = collegeMap[stu.collegeCode.toUpperCase()];
        const bucket = bucketMap[stu.collegeCode.toUpperCase()];
        if (!org || !bucket) continue;

        const email = stu.email.toLowerCase().trim();
        let user = await User.findOne({ email });
        if (!user) {
            user = await User.create({
                email,
                password: stu.password || 'Admin@123',
                name: stu.name,
                usn: stu.usn.toUpperCase(),
                department: stu.department,
                course: stu.department,
                batch: stu.batch,
                phoneNumber: stu.phoneNumber,
                role: 'student',
                organizationId: org._id,
                branchId: bucket._id,
                isEmailVerified: true,
                isApproved: true
            });
            console.log(`🎓 Student created: ${user.name} [${user.usn}] -> ${org.code}`);
        }
        studentMap[email] = { user, org, bucket };
    }

    // 5. Seed Sample Credentials (SVG Diplomas/Transcripts/PDCs)
    const certifiedDir = path.join(__dirname, '../uploads/certified');
    if (!fs.existsSync(certifiedDir)) {
        fs.mkdirSync(certifiedDir, { recursive: true });
    }

    let createdCerts = 0;
    for (const cred of dataset.sampleCredentials || []) {
        const target = studentMap[cred.studentEmail.toLowerCase().trim()];
        if (!target) continue;

        const { user: student, org, bucket } = target;
        const admin = adminMap[org.code] || superAdmin;

        const existingTitle = await AcademicRecord.findOne({
            studentId: student._id,
            title: cred.title
        });
        if (existingTitle) continue;

        const issueDate = new Date().toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' });
        const svgContent = generateAcademicCertificateSvg({
            organizationName: org.name,
            branchName: student.department || student.course || 'Engineering',
            credentialType: cred.credentialType || 'degree',
            studentName: student.name,
            studentUsn: student.usn,
            studentBatch: cred.convocationBatch || student.batch || '2026',
            title: cred.title,
            description: cred.description || '',
            cgpa: cred.cgpa,
            gradeClass: cred.gradeClass,
            issueDate,
            studentDid: student.did || `did:academic:${student._id}`
        });

        const fileBuffer = Buffer.from(svgContent, 'utf-8');
        const fileHash = generateFileHash(fileBuffer);
        const fileName = `${cred.title.toLowerCase().replace(/[^a-z0-9]/g, '_')}_${student.usn}.svg`;

        const record = new AcademicRecord({
            studentId: student._id,
            organizationId: org._id,
            issuingOrganizationId: org._id,
            issuingOrganizationName: org.name,
            issuingDepartment: student.department || student.course,
            title: cred.title,
            credentialType: cred.credentialType || 'degree',
            usn: student.usn,
            cgpa: cred.cgpa,
            gradeClass: cred.gradeClass,
            convocationBatch: cred.convocationBatch || student.batch,
            semester: cred.semester || 'Cumulative',
            isSoulbound: true,
            description: cred.description,
            fileHash,
            ipfsCid: null,
            fileName,
            fileType: 'image/svg+xml',
            status: 'approved',
            did: student.did || `did:academic:${student._id}`,
            approvals: [{ adminId: admin._id, status: 'approved', comments: 'Seeded VTU dataset credential' }],
            totalAdmins: 1,
            requiredApprovals: 1
        });

        fs.writeFileSync(path.join(certifiedDir, `${record._id}_${fileName}`), fileBuffer);
        fs.writeFileSync(path.join(certifiedDir, `${fileHash}_${fileName}`), fileBuffer);

        const bcData = {
            recordId: record._id.toString(),
            studentId: student._id.toString(),
            organizationId: org._id.toString(),
            branchId: bucket._id.toString(),
            fileHash,
            approvedBy: [admin._id.toString()]
        };

        if (blockchainReady) {
            try {
                const txReceipt = await blockchainService.addRecord(bcData);
                record.blockchainTxId = txReceipt.transactionHash;
                record.blockchainTimestamp = new Date();
            } catch (err) {
                blockchainQueue.addToQueue(bcData);
                record.blockchainTxId = `queued_${Date.now()}_${record._id}`;
                record.blockchainTimestamp = new Date();
            }
        } else {
            blockchainQueue.addToQueue(bcData);
            record.blockchainTxId = `queued_${Date.now()}_${record._id}`;
            record.blockchainTimestamp = new Date();
        }

        await record.save();
        await recordAuditEvent(record._id, 'certificate_uploaded', admin._id, { title: record.title, source: 'vtu_dataset_seed' });
        await recordAuditEvent(record._id, 'admin_approved', admin._id, { comments: 'VTU dataset seed' });
        createdCerts += 1;
        console.log(`📜 Credential seeded: ${record.title} -> ${student.name} (${student.usn})`);
    }

    console.log('\n✅ VTU Dataset Import Complete!');
    console.log(`   Colleges: ${(dataset.colleges || []).length}`);
    console.log(`   College Admins: ${(dataset.collegeAdmins || []).length} (Default password: Admin@123)`);
    console.log(`   Students: ${(dataset.students || []).length} (Default password: Admin@123)`);
    console.log(`   Credentials generated: ${createdCerts}`);

    await mongoose.disconnect();
    process.exit(0);
}

seedVtuDataset().catch((err) => {
    console.error('❌ Dataset import failed:', err);
    process.exit(1);
});
