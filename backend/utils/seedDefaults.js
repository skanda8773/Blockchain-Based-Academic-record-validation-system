const User = require('../models/User');
const Organization = require('../models/Organization');
const Branch = require('../models/Branch');

/**
 * Automatically ensures baseline accounts and demo credentials exist in the database
 * on backend startup so login and registration are never blocked by missing seed data.
 */
async function seedDefaultAccounts() {
    try {
        console.log('🌱 Checking default database accounts...');

        // 1. Ensure Super Admin exists
        const superAdminEmail = (process.env.SUPER_ADMIN_EMAIL || 'admin@example.com').toLowerCase();
        let superAdmin = await User.findOne({ role: 'super_admin' });
        if (!superAdmin) {
            superAdmin = await User.create({
                email: superAdminEmail,
                password: process.env.SUPER_ADMIN_PASSWORD || 'Admin@123',
                name: 'System Super Administrator',
                role: 'super_admin',
                isEmailVerified: true,
                isApproved: true
            });
            console.log(`✓ Default Super Admin created: ${superAdmin.email}`);
        }

        // 2. Ensure default Organization (BMSCE) exists
        let bmsceOrg = await Organization.findOne({ code: 'BMSCE' });
        if (!bmsceOrg) {
            bmsceOrg = await Organization.create({
                name: 'B.M.S. College of Engineering',
                code: 'BMSCE',
                description: 'Autonomous Engineering College Affiliated to VTU'
            });
            console.log('✓ Default Organization created: BMSCE');
        }

        // Ensure RVCE exists as a second VTU-affiliated college for testing transfers & migrations
        let rvceOrg = await Organization.findOne({ code: 'RVCE' });
        if (!rvceOrg) {
            rvceOrg = await Organization.create({
                name: 'R.V. College of Engineering',
                code: 'RVCE',
                description: 'Autonomous Engineering College Affiliated to VTU',
                status: 'active'
            });
            console.log('✓ Default College created: RVCE');
        }

        let rvceBranch = await Branch.findOne({ organizationId: rvceOrg._id });
        if (!rvceBranch) {
            rvceBranch = await Branch.create({
                name: 'Computer Science and Engineering',
                code: 'CSE',
                organizationId: rvceOrg._id,
                description: 'Department of Computer Science & Engineering',
                admins: []
            });
        }

        let rvceAdmin = await User.findOne({ email: 'rvceadmin@example.com' });
        if (!rvceAdmin) {
            rvceAdmin = await User.create({
                email: 'rvceadmin@example.com',
                password: 'Admin@123',
                name: 'RVCE College Admin',
                department: 'CSE',
                role: 'org_admin',
                organizationId: rvceOrg._id,
                branchId: rvceBranch._id,
                isEmailVerified: true,
                isApproved: true
            });
            console.log('✓ Default RVCE Admin created: rvceadmin@example.com');
        }
        if (!rvceBranch.admins.some(id => id.toString() === rvceAdmin._id.toString())) {
            rvceBranch.admins.push(rvceAdmin._id);
            await rvceBranch.save();
        }

        // 3. Ensure default Branch (CSE) exists under BMSCE
        let cseBranch = await Branch.findOne({ organizationId: bmsceOrg._id, code: 'CSE' });
        if (!cseBranch) {
            cseBranch = await Branch.create({
                name: 'Computer Science and Engineering',
                code: 'CSE',
                organizationId: bmsceOrg._id,
                description: 'Department of Computer Science & Engineering',
                admins: []
            });
            console.log('✓ Default Branch created: CSE in BMSCE');
        }

        // 4. Ensure default Org Admin accounts exist
        const defaultOrgAdmins = [
            {
                email: 'orgadmin@example.com',
                password: 'Admin@123',
                name: 'CSE Department Admin'
            },
            {
                email: 'mkskanda.cs25@bmsce.ac.in',
                password: 'Admin@123',
                name: 'BMSCE Branch Head'
            }
        ];

        for (const adminData of defaultOrgAdmins) {
            let admin = await User.findOne({ email: adminData.email.toLowerCase() });
            if (!admin) {
                admin = await User.create({
                    email: adminData.email.toLowerCase(),
                    password: adminData.password,
                    name: adminData.name,
                    role: 'org_admin',
                    organizationId: bmsceOrg._id,
                    branchId: cseBranch._id,
                    isEmailVerified: true,
                    isApproved: true
                });
                console.log(`✓ Default Org Admin created: ${admin.email}`);
            }

            // Make sure admin is in branch admins list
            if (!cseBranch.admins.some(id => id.toString() === admin._id.toString())) {
                cseBranch.admins.push(admin._id);
            }
        }
        await cseBranch.save();

        // 5. Ensure default Student account exists
        const defaultStudents = [
            {
                email: 'student@example.com',
                password: 'Admin@123',
                name: 'K Naga Kumar',
                usn: '1BM22CS001',
                course: 'Computer Science & Engineering',
                batch: '2022-2026',
                phoneNumber: '+91 9876543210'
            },
            {
                email: 'knaga5157@gmail.com',
                password: 'Admin@123',
                name: 'Naga Kumar K',
                usn: '1BM22CS088',
                course: 'Computer Science & Engineering',
                batch: '2022-2026',
                phoneNumber: '+91 9876543211'
            }
        ];

        for (const studData of defaultStudents) {
            let student = await User.findOne({ email: studData.email.toLowerCase() });
            if (!student) {
                student = await User.create({
                    email: studData.email.toLowerCase(),
                    password: studData.password,
                    name: studData.name,
                    usn: studData.usn,
                    course: studData.course,
                    batch: studData.batch,
                    phoneNumber: studData.phoneNumber,
                    role: 'student',
                    organizationId: bmsceOrg._id,
                    branchId: cseBranch._id,
                    isEmailVerified: true,
                    isApproved: true
                });
                console.log(`✓ Default Student created: ${student.email} (USN: ${student.usn})`);
            } else {
                // Ensure name and USN are populated
                let updated = false;
                if (!student.name && studData.name) { student.name = studData.name; updated = true; }
                if (!student.usn && studData.usn) { student.usn = studData.usn; updated = true; }
                if (!student.course && studData.course) { student.course = studData.course; updated = true; }
                if (!student.batch && studData.batch) { student.batch = studData.batch; updated = true; }
                if (!student.isEmailVerified) { student.isEmailVerified = true; updated = true; }
                if (!student.isApproved) { student.isApproved = true; updated = true; }
                if (updated) await student.save();
            }
        }

        console.log('✅ Baseline default accounts checked and ready.');
    } catch (error) {
        console.error('Warning: Failed to seed default accounts:', error.message);
    }
}

module.exports = seedDefaultAccounts;
