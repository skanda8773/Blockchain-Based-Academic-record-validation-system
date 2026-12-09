const express = require('express');
const router = express.Router();
const path = require('path');
const fs = require('fs');
const multer = require('multer');
const User = require('../models/User');
const Branch = require('../models/Branch');
const Organization = require('../models/Organization');
const AcademicRecord = require('../models/AcademicRecord');
const MigrationRequest = require('../models/MigrationRequest');
const { protect } = require('../middleware/auth');
const { authorize } = require('../middleware/roleCheck');
const { sendApprovalEmail } = require('../utils/emailService');
const { calculateRequiredApprovals, hasReachedQuorum, hasReachedRejectionQuorum } = require('../utils/quorum');
const { recordAuditEvent } = require('../utils/audit');
const { generateFileHash } = require('../utils/fileHash');
const { uploadToIPFS } = require('../utils/ipfs');
const { validatePassword } = require('../utils/passwordValidator');
const { generateAcademicCertificateSvg } = require('../utils/certificateSvg');
const { ensureDefaultCollegeBucket, getCollegeAdminIds, executeStudentCollegeTransfer, resolveNewStudentUsn } = require('../utils/collegeHelper');

// Configure multer for certificate uploads
const storage = multer.memoryStorage();
const upload = multer({
    storage,
    limits: { fileSize: 15 * 1024 * 1024 } // 15MB limit
});

/**
 * @route   GET /api/org-admin/student-requests
 * @desc    Get pending student approval requests for admin's branch
 * @access  Private (Org Admin only)
 */
router.get('/student-requests', protect, authorize('org_admin'), async (req, res) => {
    try {
        const pendingStudents = await User.find({
            organizationId: req.user.organizationId,
            role: 'student',
            isEmailVerified: true,
            isApproved: false
        })
            .populate('organizationId', 'name code')
            .populate('branchId', 'name code')
            .select('-password')
            .sort({ createdAt: -1 });

        const formattedRequests = pendingStudents.map(student => {
            const studentObj = student.toObject();
            if (!studentObj.name || !studentObj.name.trim()) {
                const prefix = studentObj.email ? studentObj.email.split('@')[0] : 'Student';
                studentObj.name = prefix.charAt(0).toUpperCase() + prefix.slice(1);
            }
            return studentObj;
        });

        res.status(200).json({
            success: true,
            count: formattedRequests.length,
            data: formattedRequests
        });
    } catch (error) {
        console.error('Get student requests error:', error);
        res.status(500).json({
            success: false,
            message: 'Error fetching student requests',
            error: error.message
        });
    }
});

/**
 * @route   POST /api/org-admin/approve-student/:userId
 * @desc    Approve student account
 * @access  Private (Org Admin only)
 */
router.post('/approve-student/:userId', protect, authorize('org_admin'), async (req, res) => {
    try {
        const { userId } = req.params;

        const user = await User.findById(userId);
        if (!user) {
            return res.status(404).json({
                success: false,
                message: 'User not found'
            });
        }

        // Verify student belongs to admin's college
        if (user.organizationId.toString() !== req.user.organizationId.toString()) {
            return res.status(403).json({
                success: false,
                message: 'You can only approve students in your college'
            });
        }

        if (user.role !== 'student') {
            return res.status(400).json({
                success: false,
                message: 'User is not a student'
            });
        }

        if (user.isApproved) {
            return res.status(400).json({
                success: false,
                message: 'Student is already approved'
            });
        }

        user.isApproved = true;
        user.approvedBy = req.user._id;
        await user.save();

        // Send approval email safely
        try {
            await sendApprovalEmail(user.email, 'Student', true);
        } catch (emailErr) {
            console.warn('Student approval email warning:', emailErr.message);
        }

        res.status(200).json({
            success: true,
            message: 'Student approved successfully',
            data: user
        });
    } catch (error) {
        console.error('Approve student error:', error);
        res.status(500).json({
            success: false,
            message: 'Error approving student',
            error: error.message
        });
    }
});

/**
 * @route   POST /api/org-admin/reject-student/:userId
 * @desc    Reject student account
 * @access  Private (Org Admin only)
 */
router.post('/reject-student/:userId', protect, authorize('org_admin'), async (req, res) => {
    try {
        const { userId } = req.params;

        const user = await User.findById(userId);
        if (!user) {
            return res.status(404).json({
                success: false,
                message: 'User not found'
            });
        }

        // Verify student belongs to admin's college
        if (user.organizationId.toString() !== req.user.organizationId.toString()) {
            return res.status(403).json({
                success: false,
                message: 'You can only reject students in your college'
            });
        }

        // Send rejection email safely
        try {
            await sendApprovalEmail(user.email, 'Student', false);
        } catch (emailErr) {
            console.warn('Student rejection email warning:', emailErr.message);
        }

        // Delete the user
        await User.findByIdAndDelete(userId);

        res.status(200).json({
            success: true,
            message: 'Student rejected and account deleted'
        });
    } catch (error) {
        console.error('Reject student error:', error);
        res.status(500).json({
            success: false,
            message: 'Error rejecting student',
            error: error.message
        });
    }
});

/**
 * @route   GET /api/org-admin/students
 * @desc    Get all students in admin's branch
 * @access  Private (Org Admin only)
 */
router.get('/students', protect, authorize('org_admin'), async (req, res) => {
    try {
        const students = await User.find({
            organizationId: req.user.organizationId,
            role: 'student',
            isApproved: true
        })
            .select('-password')
            .sort({ createdAt: -1 });

        const formattedStudents = students.map(student => {
            const studentObj = student.toObject();
            if (!studentObj.name || !studentObj.name.trim()) {
                const prefix = studentObj.email ? studentObj.email.split('@')[0] : 'Student';
                studentObj.name = prefix.charAt(0).toUpperCase() + prefix.slice(1);
            }
            return studentObj;
        });

        res.status(200).json({
            success: true,
            count: formattedStudents.length,
            data: formattedStudents
        });
    } catch (error) {
        console.error('Get students error:', error);
        res.status(500).json({
            success: false,
            message: 'Error fetching students',
            error: error.message
        });
    }
});

/**
 * @route   POST /api/org-admin/students
 * @desc    Add a student directly to org admin's branch
 * @access  Private (Org Admin only)
 */
router.post('/students', protect, authorize('org_admin'), async (req, res) => {
    try {
        const { email, password, name, usn, course, batch, phoneNumber } = req.body;

        if (!email) {
            return res.status(400).json({ success: false, message: 'Please provide a student email' });
        }

        const cleanEmail = email.toLowerCase().trim();
        const existingUser = await User.findOne({ email: cleanEmail });
        if (existingUser) {
            return res.status(400).json({ success: false, message: 'A user with this email already exists' });
        }

        const studentPassword = password && password.trim() ? password.trim() : 'Student@123';
        const passwordValidation = validatePassword(studentPassword);
        if (!passwordValidation.isValid) {
            return res.status(400).json({
                success: false,
                message: passwordValidation.errors[0] || 'Password does not meet requirements'
            });
        }

        const studentBranch = req.user.branchId
            ? req.user.branchId
            : (await ensureDefaultCollegeBucket(req.user.organizationId))._id;

        const resolvedUsn = await resolveNewStudentUsn(usn);

        const student = await User.create({
            email: cleanEmail,
            password: studentPassword,
            name: name ? name.trim() : '',
            usn: resolvedUsn,
            course: course ? course.trim() : '',
            department: course ? course.trim() : '',
            batch: batch ? batch.trim() : '',
            phoneNumber: phoneNumber ? phoneNumber.trim() : '',
            role: 'student',
            organizationId: req.user.organizationId,
            branchId: studentBranch,
            isEmailVerified: true,
            isApproved: true,
            approvedBy: req.user._id
        });

        res.status(201).json({
            success: true,
            message: 'Student added successfully to your branch',
            data: {
                _id: student._id,
                email: student.email,
                name: student.name,
                usn: student.usn,
                course: student.course,
                batch: student.batch,
                phoneNumber: student.phoneNumber,
                role: student.role,
                did: student.did,
                isApproved: student.isApproved,
                createdAt: student.createdAt
            }
        });
    } catch (error) {
        console.error('Add student error:', error);
        res.status(500).json({ success: false, message: 'Error creating student', error: error.message });
    }
});

/**
 * @route   PUT /api/org-admin/students/:userId
 * @desc    Edit a student in org admin's branch
 * @access  Private (Org Admin only)
 */
router.put('/students/:userId', protect, authorize('org_admin'), async (req, res) => {
    try {
        const { email, password, name, usn, course, batch, phoneNumber, isApproved } = req.body;
        const student = await User.findById(req.params.userId);

        if (!student || student.role !== 'student') {
            return res.status(404).json({ success: false, message: 'Student not found' });
        }

        if (student.organizationId.toString() !== req.user.organizationId.toString()) {
            return res.status(403).json({ success: false, message: 'You can only edit students in your college' });
        }

        if (email && email.toLowerCase().trim() !== student.email) {
            const cleanEmail = email.toLowerCase().trim();
            const emailExists = await User.findOne({ email: cleanEmail, _id: { $ne: student._id } });
            if (emailExists) {
                return res.status(400).json({ success: false, message: 'Email is already in use by another user' });
            }
            student.email = cleanEmail;
        }

        if (name !== undefined) {
            student.name = name.trim();
        }

        if (usn !== undefined) {
            student.usn = usn.trim().toUpperCase();
        }

        if (course !== undefined) {
            student.course = course.trim();
        }

        if (batch !== undefined) {
            student.batch = batch.trim();
        }

        if (phoneNumber !== undefined) {
            student.phoneNumber = phoneNumber.trim();
        }

        if (password && password.trim()) {
            const passwordValidation = validatePassword(password.trim());
            if (!passwordValidation.isValid) {
                return res.status(400).json({
                    success: false,
                    message: passwordValidation.errors[0] || 'Password does not meet requirements'
                });
            }
            student.password = password.trim();
        }

        if (typeof isApproved === 'boolean') {
            student.isApproved = isApproved;
        }

        await student.save();

        res.json({
            success: true,
            message: 'Student updated successfully',
            data: {
                _id: student._id,
                email: student.email,
                name: student.name,
                usn: student.usn,
                course: student.course,
                batch: student.batch,
                phoneNumber: student.phoneNumber,
                role: student.role,
                did: student.did,
                isApproved: student.isApproved,
                updatedAt: student.updatedAt
            }
        });
    } catch (error) {
        console.error('Edit student error:', error);
        res.status(500).json({ success: false, message: 'Error updating student', error: error.message });
    }
});

/**
 * @route   DELETE /api/org-admin/students/:userId
 * @desc    Remove a student from org admin's branch
 * @access  Private (Org Admin only)
 */
router.delete('/students/:userId', protect, authorize('org_admin'), async (req, res) => {
    try {
        const student = await User.findById(req.params.userId);

        if (!student || student.role !== 'student') {
            return res.status(404).json({ success: false, message: 'Student not found' });
        }

        if (student.organizationId.toString() !== req.user.organizationId.toString()) {
            return res.status(403).json({ success: false, message: 'You can only remove students from your college' });
        }

        await User.findByIdAndDelete(req.params.userId);

        res.json({
            success: true,
            message: `Student ${student.email} has been removed from your branch`
        });
    } catch (error) {
        console.error('Remove student error:', error);
        res.status(500).json({ success: false, message: 'Error removing student', error: error.message });
    }
});

/**
 * @route   POST /api/org-admin/generate-certificate
 * @desc    Generate and issue an official certificate for a student
 * @access  Private (Org Admin only)
 */
router.post('/generate-certificate', protect, authorize('org_admin'), upload.single('file'), async (req, res) => {
    try {
        const {
            studentId,
            title,
            description,
            grade,
            degreeLevel,
            credentialType,
            usn,
            cgpa,
            gradeClass,
            convocationBatch,
            semester,
            expiryDate
        } = req.body;

        if (!studentId) {
            return res.status(400).json({ success: false, message: 'Please select a student' });
        }
        if (!title || !title.trim()) {
            return res.status(400).json({ success: false, message: 'Please provide certificate title' });
        }

        const student = await User.findById(studentId).populate('organizationId').populate('branchId');
        if (!student || student.role !== 'student') {
            return res.status(404).json({ success: false, message: 'Student not found' });
        }
        if (student.organizationId._id.toString() !== req.user.organizationId.toString()) {
            return res.status(403).json({ success: false, message: 'Student does not belong to your college' });
        }

        const studentName = student.name && student.name.trim() ? student.name.trim() : student.email.split('@')[0];
        const studentUsn = usn && usn.trim() ? usn.trim().toUpperCase() : (student.usn || 'N/A');
        const studentCgpa = cgpa && cgpa.trim() ? cgpa.trim() : (grade || '9.10');
        const studentBatch = convocationBatch && convocationBatch.trim() ? convocationBatch.trim() : (student.batch || `${new Date().getFullYear()}`);
        const effectiveGradeClass = gradeClass && gradeClass.trim() ? gradeClass.trim() : 'First Class with Distinction';
        const effectiveType = credentialType || 'degree';

        // File handling: upload or auto-generate certificate document
        let fileBuffer;
        let fileName;
        let fileType;

        if (req.file) {
            fileBuffer = req.file.buffer;
            fileName = req.file.originalname;
            fileType = req.file.mimetype;
        } else {
            // Auto-generate certified digital academic credential SVG document (XML-escaped)
            const issueDate = new Date().toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' });
            const certSvg = generateAcademicCertificateSvg({
                organizationName: student.organizationId?.name || 'UNIVERSITY INSTITUTE OF TECHNOLOGY',
                branchName: student.branchId?.name || student.course || 'COMPUTER SCIENCE & ENGINEERING',
                credentialType: effectiveType,
                studentName,
                studentUsn,
                studentBatch,
                title,
                description,
                cgpa: studentCgpa,
                gradeClass: effectiveGradeClass,
                issueDate,
                studentDid: student.did || `did:academic:${student._id}`
            });
            fileBuffer = Buffer.from(certSvg, 'utf-8');
            fileName = `${title.toLowerCase().replace(/[^a-z0-9]/g, '_')}_${studentUsn}.svg`;
            fileType = 'image/svg+xml';
        }

        const fileHash = generateFileHash(fileBuffer);

        // Check duplicate
        const existingApproved = await AcademicRecord.findOne({ fileHash, status: 'approved', studentId: student._id });
        if (existingApproved) {
            return res.status(400).json({ success: false, message: 'This certificate already exists and has been approved.' });
        }

        const collegeAdminIds = await getCollegeAdminIds(req.user.organizationId);
        const totalAdmins = Math.max(collegeAdminIds.length, 1);
        const requiredApprovals = calculateRequiredApprovals(totalAdmins);

        // Record issuing admin's approval vote
        const initialApprovals = [{
            adminId: req.user._id,
            status: 'approved',
            timestamp: new Date(),
            comments: 'Generated and issued directly by Organization Admin'
        }];

        const quorumReached = hasReachedQuorum(1, totalAdmins);

        let ipfsCid = null;
        let blockchainTxId = null;
        let blockchainTimestamp = null;
        let tempFileName = null;
        let status = 'pending';

        if (quorumReached) {
            status = 'approved';
            try {
                const ipfsResult = await uploadToIPFS(fileBuffer, fileName);
                ipfsCid = ipfsResult.cid;
            } catch (ipfsErr) {
                console.warn('IPFS upload warning during generation:', ipfsErr.message);
            }

            const record = new AcademicRecord({
                studentId: student._id,
                organizationId: student.organizationId._id,
                issuingOrganizationId: student.organizationId._id,
                issuingOrganizationName: student.organizationId?.name || 'Affiliated College',
                issuingDepartment: student.department || student.course || student.branchId?.name || 'Engineering',
                title: title.trim(),
                credentialType: effectiveType,
                usn: studentUsn,
                cgpa: studentCgpa,
                gradeClass: effectiveGradeClass,
                convocationBatch: studentBatch,
                semester: semester || 'Cumulative',
                isSoulbound: true,
                expiryDate: expiryDate ? new Date(expiryDate) : undefined,
                description: description?.trim() || `Conferred by ${student.organizationId?.name || req.user.email}`,
                fileHash,
                ipfsCid,
                fileName,
                fileType,
                status: 'approved',
                did: student.did || `did:academic:${student._id}`,
                approvals: initialApprovals,
                totalAdmins,
                requiredApprovals,
                tempFilePath: null
            });

            // Preserve file permanently in local certified storage
            try {
                const certifiedDir = path.join(__dirname, '../uploads/certified');
                if (!fs.existsSync(certifiedDir)) {
                    fs.mkdirSync(certifiedDir, { recursive: true });
                }
                fs.writeFileSync(path.join(certifiedDir, `${record._id}_${fileName}`), fileBuffer);
                fs.writeFileSync(path.join(certifiedDir, `${fileHash}_${fileName}`), fileBuffer);
            } catch (saveErr) {
                console.warn('Local certified file backup warning:', saveErr.message);
            }

            // Commit to blockchain
            try {
                const blockchainService = require('../utils/blockchainService');
                const blockchainQueue = require('../utils/blockchainQueue');

                const blockchainData = {
                    recordId: record._id.toString(),
                    studentId: student._id.toString(),
                    organizationId: student.organizationId?._id?.toString() || req.user.organizationId.toString(),
                    branchId: student.branchId?._id?.toString() || req.user.branchId.toString(),
                    fileHash,
                    approvedBy: [req.user._id.toString()]
                };

                try {
                    const txReceipt = await blockchainService.addRecord(blockchainData);
                    record.blockchainTxId = txReceipt.transactionHash;
                    record.blockchainTimestamp = new Date();
                    await recordAuditEvent(record._id, 'certificate_registered', req.user._id, {
                        transactionHash: txReceipt.transactionHash,
                        source: 'admin_generation'
                    });
                } catch (bcError) {
                    blockchainQueue.addToQueue(blockchainData);
                    record.blockchainTxId = `queued_${Date.now()}_${record._id}`;
                    record.blockchainTimestamp = new Date();
                }
            } catch (err) {
                record.blockchainTxId = `tx_${Date.now()}_${record._id}`;
                record.blockchainTimestamp = new Date();
            }

            await record.save();
            await recordAuditEvent(record._id, 'certificate_uploaded', req.user._id, {
                title: record.title,
                source: 'admin_generation'
            });
            await recordAuditEvent(record._id, 'admin_approved', req.user._id, {
                comments: 'Generated by admin'
            });

            return res.status(201).json({
                success: true,
                message: 'Certificate generated, verified, and anchored on the blockchain!',
                data: record
            });

        } else {
            // Branch has multiple admins requiring >1 vote, store in pending
            const uploadsDir = path.join(__dirname, '../uploads/pending');
            if (!fs.existsSync(uploadsDir)) {
                fs.mkdirSync(uploadsDir, { recursive: true });
            }
            tempFileName = `${fileHash}_${fileName}`;
            fs.writeFileSync(path.join(uploadsDir, tempFileName), fileBuffer);

            const record = await AcademicRecord.create({
                studentId: student._id,
                organizationId: student.organizationId._id,
                issuingOrganizationId: student.organizationId._id,
                issuingOrganizationName: student.organizationId?.name || 'Affiliated College',
                issuingDepartment: student.department || student.course || student.branchId?.name || 'Engineering',
                title: title.trim(),
                credentialType: effectiveType,
                usn: studentUsn,
                cgpa: studentCgpa,
                gradeClass: effectiveGradeClass,
                convocationBatch: studentBatch,
                semester: semester || 'Cumulative',
                isSoulbound: true,
                expiryDate: expiryDate ? new Date(expiryDate) : undefined,
                description: description?.trim() || `Issued by ${student.organizationId?.name || req.user.email}`,
                fileHash,
                ipfsCid: null,
                fileName,
                fileType,
                status: 'pending',
                did: student.did || `did:academic:${student._id}`,
                approvals: initialApprovals,
                totalAdmins,
                requiredApprovals,
                tempFilePath: tempFileName
            });

            await recordAuditEvent(record._id, 'certificate_uploaded', req.user._id, {
                title: record.title,
                source: 'admin_generation'
            });
            await recordAuditEvent(record._id, 'admin_approved', req.user._id, {
                comments: 'Generated by admin'
            });

            return res.status(201).json({
                success: true,
                message: `Certificate generated! Registered with your approval. Requires ${requiredApprovals - 1} more co-signature(s) from branch admins.`,
                data: record
            });
        }

    } catch (error) {
        console.error('Generate certificate error:', error);
        res.status(500).json({ success: false, message: 'Error generating certificate', error: error.message });
    }
});

/**
 * @route   GET /api/org-admin/pending-records
 * @desc    Get academic records pending admin's approval
 * @access  Private (Org Admin only)
 */
router.get('/pending-records', protect, authorize('org_admin'), async (req, res) => {
    try {
        // Get all students in admin's college
        const students = await User.find({
            organizationId: req.user.organizationId,
            role: 'student'
        }).select('_id');

        const studentIds = students.map(s => s._id);

        // Get pending records where admin hasn't voted yet
        const pendingRecords = await AcademicRecord.find({
            $or: [
                { studentId: { $in: studentIds } },
                { organizationId: req.user.organizationId }
            ],
            status: 'pending',
            'approvals.adminId': { $ne: req.user._id }
        })
            .populate('studentId', 'email name usn course phoneNumber')
            .sort({ createdAt: -1 });

        res.status(200).json({
            success: true,
            count: pendingRecords.length,
            data: pendingRecords
        });

    } catch (error) {
        console.error('Get pending records error:', error);
        res.status(500).json({
            success: false,
            message: 'Error fetching pending records',
            error: error.message
        });

    }
});

/**
 * @route   POST /api/org-admin/approve-record/:recordId
 * @desc    Approve academic record (sloppy quorum)
 * @access  Private (Org Admin only)
 */
router.post('/approve-record/:recordId', protect, authorize('org_admin'), async (req, res) => {
    try {
        const { recordId } = req.params;
        const { comments } = req.body;

        const record = await AcademicRecord.findById(recordId).populate('studentId');
        if (!record) {
            return res.status(404).json({
                success: false,
                message: 'Record not found'
            });
        }

        // Verify student belongs to admin's college
        if (record.studentId.organizationId.toString() !== req.user.organizationId.toString()) {
            return res.status(403).json({
                success: false,
                message: 'You can only approve records from students in your college'
            });
        }

        // Check if admin already voted
        const existingVote = record.approvals.find(
            a => a.adminId.toString() === req.user._id.toString()
        );
        if (existingVote) {
            return res.status(400).json({
                success: false,
                message: 'You have already voted on this record'
            });
        }

        // Add approval
        record.approvals.push({
            adminId: req.user._id,
            status: 'approved',
            comments
        });

        // Count approvals
        const approvalCount = record.approvals.filter(a => a.status === 'approved').length;

        // Check if quorum reached
        if (hasReachedQuorum(approvalCount, record.totalAdmins)) {
            record.status = 'approved';

            // NOW upload to IPFS (file was stored locally until now)
            console.log('✅ Quorum reached! Uploading file to IPFS...');

            const path = require('path');
            const fs = require('fs');
            const { uploadToIPFS } = require('../utils/ipfs');

            // Read file from local storage
            const tempFilePath = path.join(__dirname, '../uploads/pending', record.tempFilePath);

            if (fs.existsSync(tempFilePath)) {
                const fileBuffer = fs.readFileSync(tempFilePath);

                // Preserve file in permanent certified uploads directory
                try {
                    const certifiedDir = path.join(__dirname, '../uploads/certified');
                    if (!fs.existsSync(certifiedDir)) {
                        fs.mkdirSync(certifiedDir, { recursive: true });
                    }
                    fs.writeFileSync(path.join(certifiedDir, `${record._id}_${record.fileName}`), fileBuffer);
                    fs.writeFileSync(path.join(certifiedDir, `${record.fileHash}_${record.fileName}`), fileBuffer);
                } catch (copyErr) {
                    console.warn('Could not copy file to certified folder:', copyErr.message);
                }

                // Upload to IPFS
                const ipfsResult = await uploadToIPFS(fileBuffer, record.fileName);
                record.ipfsCid = ipfsResult.cid;
                console.log(`✓ File uploaded to IPFS: ${ipfsResult.cid}`);

                // Delete temp file after successful upload
                fs.unlinkSync(tempFilePath);
                console.log(`✓ Temp file deleted: ${record.tempFilePath}`);
            } else {
                console.error(`⚠️ Temp file not found: ${tempFilePath}`);
            }


            // Commit to blockchain with offline queue support
            try {
                const blockchainService = require('../utils/blockchainService');
                const blockchainQueue = require('../utils/blockchainQueue');

                const blockchainData = {
                    recordId: record._id.toString(),
                    studentId: record.studentId._id.toString(),
                    organizationId: record.studentId.organizationId.toString(),
                    branchId: record.studentId.branchId.toString(),
                    fileHash: record.fileHash,
                    approvedBy: record.approvals.map(a => a.adminId.toString())
                };

                try {
                    // Try to add to blockchain immediately
                    const txReceipt = await blockchainService.addRecord(blockchainData);
                    record.blockchainTxId = txReceipt.transactionHash;
                    record.blockchainTimestamp = new Date();
                    await recordAuditEvent(record._id, 'certificate_registered', req.user._id, {
                        transactionHash: txReceipt.transactionHash
                    });

                    console.log(`✓ Record committed to blockchain: ${txReceipt.transactionHash}`);

                    // Process any queued records while we're connected
                    const queueSize = blockchainQueue.getQueueSize();
                    if (queueSize > 0) {
                        console.log(`📤 Processing ${queueSize} queued records...`);
                        blockchainQueue.processQueue(blockchainService).catch(err =>
                            console.error('Queue processing error:', err)
                        );
                    }
                } catch (blockchainError) {
                    // Blockchain is offline - add to queue
                    console.warn('⚠️  Blockchain offline, adding to queue:', blockchainError.message);
                    blockchainQueue.addToQueue(blockchainData);
                    record.blockchainTxId = `queued_${Date.now()}_${record._id}`;
                    record.blockchainTimestamp = new Date();
                }
            } catch (error) {
                console.error('Failed to commit to blockchain:', error);
                // Continue even if blockchain fails - record is still approved
                record.blockchainTxId = `tx_${Date.now()}_${record._id}`;
                record.blockchainTimestamp = new Date();
            }
        }

        await record.save();
        await recordAuditEvent(record._id, 'admin_approved', req.user._id, { comments });

        res.status(200).json({
            success: true,
            message: hasReachedQuorum(approvalCount, record.totalAdmins)
                ? 'Record approved and committed to blockchain'
                : 'Your approval has been recorded',
            data: {
                record,
                approvalProgress: {
                    current: approvalCount,
                    required: record.requiredApprovals,
                    total: record.totalAdmins
                }
            }
        });
    } catch (error) {
        console.error('Approve record error:', error);
        res.status(500).json({
            success: false,
            message: 'Error approving record',
            error: error.message
        });
    }
});

/**
 * @route   POST /api/org-admin/reject-record/:recordId
 * @desc    Reject academic record (sloppy quorum)
 * @access  Private (Org Admin only)
 */
router.post('/reject-record/:recordId', protect, authorize('org_admin'), async (req, res) => {
    try {
        const { recordId } = req.params;
        const { comments } = req.body;

        const record = await AcademicRecord.findById(recordId).populate('studentId');
        if (!record) {
            return res.status(404).json({
                success: false,
                message: 'Record not found'
            });
        }

        // Verify student belongs to admin's college
        if (record.studentId.organizationId.toString() !== req.user.organizationId.toString()) {
            return res.status(403).json({
                success: false,
                message: 'You can only reject records from students in your college'
            });
        }

        // Check if admin already voted
        const existingVote = record.approvals.find(
            a => a.adminId.toString() === req.user._id.toString()
        );
        if (existingVote) {
            return res.status(400).json({
                success: false,
                message: 'You have already voted on this record'
            });
        }

        // Add rejection
        record.approvals.push({
            adminId: req.user._id,
            status: 'rejected',
            comments
        });

        // Count rejections
        const rejectionCount = record.approvals.filter(a => a.status === 'rejected').length;

        // Check if rejection quorum reached
        if (hasReachedRejectionQuorum(rejectionCount, record.totalAdmins)) {
            record.status = 'rejected';
        }

        await record.save();
        await recordAuditEvent(record._id, 'admin_rejected', req.user._id, { comments });

        res.status(200).json({
            success: true,
            message: hasReachedRejectionQuorum(rejectionCount, record.totalAdmins)
                ? 'Record rejected'
                : 'Your rejection has been recorded',
            data: {
                record,
                rejectionProgress: {
                    current: rejectionCount,
                    required: record.requiredApprovals,
                    total: record.totalAdmins
                }
            }
        });

    } catch (error) {
        console.error('Reject record error:', error);
        res.status(500).json({
            success: false,
            message: 'Error rejecting record',
            error: error.message
        });

    }
});

/**
 * @route   GET /api/org-admin/migration-requests
 * @desc    Get incoming student college transfer requests to admin's college
 * @access  Private (Org Admin only)
 */
router.get('/migration-requests', protect, authorize('org_admin'), async (req, res) => {
    try {
        const migrationRequests = await MigrationRequest.find({
            destinationOrganizationId: req.user.organizationId,
            migrationType: 'student',
            status: 'pending',
            'approvals.adminId': { $ne: req.user._id }
        })
            .populate('userId', 'email name usn course department role')
            .populate('sourceOrganizationId', 'name code')
            .populate('sourceBranchId', 'name code')
            .populate('destinationOrganizationId', 'name code')
            .populate('destinationBranchId', 'name code')
            .sort({ createdAt: -1 });

        res.status(200).json({
            success: true,
            count: migrationRequests.length,
            data: migrationRequests
        });
    } catch (error) {
        console.error('Get migration requests error:', error);
        res.status(500).json({
            success: false,
            message: 'Error fetching migration requests',
            error: error.message
        });
    }
});

/**
 * @route   POST /api/org-admin/approve-migration/:requestId
 * @desc    Approve incoming student college-to-college transfer (preserves issuing college provenance)
 * @access  Private (Org Admin only)
 */
router.post('/approve-migration/:requestId', protect, authorize('org_admin'), async (req, res) => {
    try {
        const { requestId } = req.params;
        const { comments } = req.body;

        const migrationRequest = await MigrationRequest.findById(requestId).populate('userId');
        if (!migrationRequest) {
            return res.status(404).json({
                success: false,
                message: 'Migration request not found'
            });
        }

        // Verify migration is to admin's college
        if (migrationRequest.destinationOrganizationId.toString() !== req.user.organizationId.toString()) {
            return res.status(403).json({
                success: false,
                message: 'You can only approve transfers into your college'
            });
        }

        // Check if admin already voted
        const existingVote = migrationRequest.approvals.find(
            a => a.adminId.toString() === req.user._id.toString()
        );
        if (existingVote) {
            return res.status(400).json({
                success: false,
                message: 'You have already voted on this transfer request'
            });
        }

        migrationRequest.approvals.push({
            adminId: req.user._id,
            status: 'approved',
            comments
        });

        const approvalCount = migrationRequest.approvals.filter(a => a.status === 'approved').length;

        if (hasReachedQuorum(approvalCount, migrationRequest.totalAdmins)) {
            await executeStudentCollegeTransfer(migrationRequest, req.user._id);
            migrationRequest.status = 'approved';
            migrationRequest.processedAt = new Date();
        }

        await migrationRequest.save();

        res.status(200).json({
            success: true,
            message: hasReachedQuorum(approvalCount, migrationRequest.totalAdmins)
                ? 'Student transfer approved! Profile and credentials linked to your college.'
                : 'Your approval has been recorded',
            data: {
                migrationRequest,
                approvalProgress: {
                    current: approvalCount,
                    required: migrationRequest.requiredApprovals,
                    total: migrationRequest.totalAdmins
                }
            }
        });
    } catch (error) {
        console.error('Approve migration error:', error);
        res.status(500).json({
            success: false,
            message: error.message || 'Error approving migration',
            error: error.message
        });
    }
});

/**
 * @route   POST /api/org-admin/reject-migration/:requestId
 * @desc    Reject student transfer request
 * @access  Private (Org Admin only)
 */
router.post('/reject-migration/:requestId', protect, authorize('org_admin'), async (req, res) => {
    try {
        const { requestId } = req.params;
        const { comments } = req.body;

        const migrationRequest = await MigrationRequest.findById(requestId);
        if (!migrationRequest) {
            return res.status(404).json({
                success: false,
                message: 'Migration request not found'
            });
        }

        if (migrationRequest.destinationOrganizationId.toString() !== req.user.organizationId.toString()) {
            return res.status(403).json({
                success: false,
                message: 'You can only reject transfers into your college'
            });
        }

        const existingVote = migrationRequest.approvals.find(
            a => a.adminId.toString() === req.user._id.toString()
        );
        if (existingVote) {
            return res.status(400).json({
                success: false,
                message: 'You have already voted on this transfer request'
            });
        }

        migrationRequest.approvals.push({
            adminId: req.user._id,
            status: 'rejected',
            comments
        });

        const rejectionCount = migrationRequest.approvals.filter(a => a.status === 'rejected').length;

        if (hasReachedRejectionQuorum(rejectionCount, migrationRequest.totalAdmins)) {
            migrationRequest.status = 'rejected';
            migrationRequest.processedAt = new Date();
        }

        await migrationRequest.save();

        res.status(200).json({
            success: true,
            message: hasReachedRejectionQuorum(rejectionCount, migrationRequest.totalAdmins)
                ? 'Student transfer rejected'
                : 'Your rejection has been recorded',
            data: {
                migrationRequest,
                rejectionProgress: {
                    current: rejectionCount,
                    required: migrationRequest.requiredApprovals,
                    total: migrationRequest.totalAdmins
                }
            }
        });
    } catch (error) {
        console.error('Reject migration error:', error);
        res.status(500).json({
            success: false,
            message: 'Error rejecting transfer',
            error: error.message
        });
    }
});

/**
 * @route   POST /api/org-admin/request-own-migration
 * @desc    College Admin requests Whole-College Merger/Closure OR Admin Relocation (requires VTU Super Admin approval)
 * @access  Private (Org Admin only)
 */
router.post('/request-own-migration', protect, authorize('org_admin'), async (req, res) => {
    try {
        const {
            destinationOrganizationId,
            destinationBranchId,
            migrationType,
            migrateAdmins,
            reason
        } = req.body;

        const effectiveType = migrationType === 'org_admin' ? 'org_admin' : 'college_merger';

        if (!destinationOrganizationId || !reason) {
            return res.status(400).json({
                success: false,
                message: 'Please select destination college and provide justification'
            });
        }

        if (destinationOrganizationId.toString() === req.user.organizationId.toString()) {
            return res.status(400).json({
                success: false,
                message: 'Destination college must be different from your current college'
            });
        }

        const destOrg = await Organization.findById(destinationOrganizationId);
        if (!destOrg || destOrg.status !== 'active') {
            return res.status(400).json({
                success: false,
                message: 'Destination college must be an active VTU-approved college'
            });
        }

        const destinationBranch = destinationBranchId
            ? await Branch.findById(destinationBranchId)
            : await ensureDefaultCollegeBucket(destOrg._id);

        // Check for existing pending college-level or admin migration request
        const existingRequest = await MigrationRequest.findOne({
            sourceOrganizationId: req.user.organizationId,
            migrationType: effectiveType,
            status: 'pending'
        });

        if (existingRequest) {
            return res.status(400).json({
                success: false,
                message: effectiveType === 'college_merger'
                    ? 'A whole-college migration request is already pending VTU approval'
                    : 'You already have a pending admin transfer request'
            });
        }

        if (effectiveType === 'org_admin') {
            const approvedAdmins = await User.countDocuments({
                organizationId: req.user.organizationId,
                role: 'org_admin',
                isApproved: true
            });

            if (approvedAdmins <= 1) {
                return res.status(400).json({
                    success: false,
                    message: 'Cannot move the last admin out of an active college. Select "Whole-College Merger / Closure" instead.'
                });
            }
        }

        const migrationRequest = await MigrationRequest.create({
            userId: req.user._id,
            userRole: 'org_admin',
            migrationType: effectiveType,
            transferCategory: effectiveType === 'college_merger' ? 'college_merger' : 'admin_relocation',
            migrateAdmins: Boolean(migrateAdmins),
            sourceOrganizationId: req.user.organizationId,
            sourceBranchId: req.user.branchId,
            destinationOrganizationId: destOrg._id,
            destinationBranchId: destinationBranch._id,
            reason: reason.trim(),
            status: 'pending',
            approvals: [],
            totalAdmins: 1,
            requiredApprovals: 1
        });

        res.status(201).json({
            success: true,
            message: effectiveType === 'college_merger'
                ? `Whole-college migration to ${destOrg.name} submitted! Awaiting VTU (Super Admin) approval.`
                : `Admin transfer request submitted! Awaiting VTU (Super Admin) approval.`,
            data: migrationRequest
        });
    } catch (error) {
        console.error('College migration request error:', error);
        res.status(500).json({
            success: false,
            message: 'Error creating migration request',
            error: error.message
        });
    }
});

/**
 * @route   GET /api/org-admin/my-migration-status
 * @desc    Get college merger or admin relocation migration status
 * @access  Private (Org Admin only)
 */
router.get('/my-migration-status', protect, authorize('org_admin'), async (req, res) => {
    try {
        const migrationRequest = await MigrationRequest.findOne({
            $or: [
                { sourceOrganizationId: req.user.organizationId, migrationType: 'college_merger' },
                { userId: req.user._id, migrationType: 'org_admin' }
            ]
        })
            .populate('sourceOrganizationId', 'name code')
            .populate('sourceBranchId', 'name code')
            .populate('destinationOrganizationId', 'name code')
            .populate('destinationBranchId', 'name code')
            .sort({ createdAt: -1 })
            .limit(1);

        res.status(200).json({
            success: true,
            data: migrationRequest
        });
    } catch (error) {
        console.error('Get migration status error:', error);
        res.status(500).json({
            success: false,
            message: 'Error fetching migration status',
            error: error.message
        });
    }
});

router.get('/records', protect, authorize('org_admin'), async (req, res) => {
    try {
        const students = await User.find({ organizationId: req.user.organizationId, role: 'student' }).select('_id');
        const records = await AcademicRecord.find({
            $or: [
                { studentId: { $in: students.map((student) => student._id) } },
                { organizationId: req.user.organizationId }
            ],
            status: { $in: ['approved', 'revoked'] }
        }).populate('studentId', 'email name usn course phoneNumber').sort({ updatedAt: -1 });
        res.json({ success: true, count: records.length, data: records });
    } catch (error) {
        console.error('Get college records error:', error);
        res.status(500).json({ success: false, message: 'Error fetching college records' });
    }
});

router.post('/revoke-record/:recordId', protect, authorize('org_admin'), async (req, res) => {
    try {
        const { reason } = req.body;
        if (!reason || reason.trim().length < 3) {
            return res.status(400).json({ success: false, message: 'A revocation reason is required' });
        }

        const record = await AcademicRecord.findById(req.params.recordId).populate('studentId');
        if (!record) {
            return res.status(404).json({ success: false, message: 'Record not found' });
        }
        const recordOrgId = (record.organizationId || record.studentId?.organizationId)?.toString();
        if (recordOrgId !== req.user.organizationId.toString()) {
            return res.status(403).json({ success: false, message: 'You can only revoke records from your college' });
        }
        if (record.status !== 'approved') {
            return res.status(400).json({ success: false, message: 'Only approved certificates can be revoked' });
        }

        const blockchainService = require('../utils/blockchainService');
        if (!blockchainService.contract) {
            const loaded = await blockchainService.loadContract();
            if (!loaded) {
                return res.status(503).json({
                    success: false,
                    message: 'Unable to load the blockchain contract'
                });
            }
        }
        if (!blockchainService.contract?.methods?.revokeRecord) {
            return res.status(503).json({
                success: false,
                message: 'Blockchain contract must be upgraded before certificates can be revoked. Run: node upgradeBlockchain.js'
            });
        }
        const tx = await blockchainService.revokeRecord(record._id.toString(), reason.trim());
        record.status = 'revoked';
        record.revocationReason = reason.trim();
        record.revokedAt = new Date();
        record.revokedBy = req.user._id;
        record.blockchainTxId = tx.transactionHash;
        record.blockchainTimestamp = new Date();
        await record.save();
        await recordAuditEvent(record._id, 'certificate_revoked', req.user._id, {
            reason: reason.trim(),
            transactionHash: tx.transactionHash
        });

        res.json({ success: true, message: 'Certificate revoked', data: record });
    } catch (error) {
        console.error('Revoke record error:', error);
        res.status(500).json({ success: false, message: 'Unable to revoke certificate', error: error.message });
    }
});

module.exports = router;
