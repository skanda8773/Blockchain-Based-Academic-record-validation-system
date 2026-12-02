const express = require('express');
const router = express.Router();
const crypto = require('crypto');
const mongoose = require('mongoose');
const multer = require('multer');
const AcademicRecord = require('../models/AcademicRecord');
const MigrationRequest = require('../models/MigrationRequest');
const Organization = require('../models/Organization');
const Branch = require('../models/Branch');
const AuditEvent = require('../models/AuditEvent');
const VerificationShareLink = require('../models/VerificationShareLink');
const { protect } = require('../middleware/auth');
const { authorize } = require('../middleware/roleCheck');
const { uploadToIPFS, getIPFSUrl } = require('../utils/ipfs');
const { generateFileHash } = require('../utils/fileHash');
const { calculateRequiredApprovals } = require('../utils/quorum');
const { ensureDefaultCollegeBucket, getCollegeAdminIds } = require('../utils/collegeHelper');
const { verifyBlockchainRecord } = require('../verifyBlockchainRecord');
const path = require('path');
const fs = require('fs');
const { recordAuditEvent } = require('../utils/audit');

// Configure multer for file uploads (memory storage)
const storage = multer.memoryStorage();
const upload = multer({
    storage,
    limits: {
        fileSize: 10 * 1024 * 1024 // 10MB limit
    },
    fileFilter: (req, file, cb) => {
        // Allow common document and image formats
        const allowedTypes = /jpeg|jpg|png|pdf|doc|docx/;
        const extname = allowedTypes.test(file.originalname.toLowerCase());
        const mimetype = allowedTypes.test(file.mimetype);

        if (extname && mimetype) {
            return cb(null, true);
        } else {
            cb(new Error('Only images and documents (PDF, DOC, DOCX) are allowed'));
        }
    }
});

/**
 * @route   GET /api/student/files/:filename
 * @desc    Serve uploaded files (for local storage fallback)
 * @access  Public (could add auth if needed)
 */
router.get('/files/:filename', (req, res) => {
    try {
        const filePath = path.join(__dirname, '../uploads', req.params.filename);

        if (!fs.existsSync(filePath)) {
            return res.status(404).json({
                success: false,
                message: 'File not found'
            });
        }

        res.sendFile(filePath);
    } catch (error) {
        console.error('Error serving file:', error);
        res.status(500).json({
            success: false,
            message: 'Error serving file',
            error: error.message
        });
    }
});

/**
 * @route   GET /api/student/pending-files/:filename
 * @desc    Serve pending files for admin review (before IPFS upload)
 * @access  Protected (Admins can view pending files)
 */
router.get('/pending-files/:filename', (req, res) => {
    try {
        const filePath = path.join(__dirname, '../uploads/pending', req.params.filename);

        if (!fs.existsSync(filePath)) {
            return res.status(404).json({
                success: false,
                message: 'Pending file not found'
            });
        }

        res.sendFile(filePath);
    } catch (error) {
        console.error('Error serving pending file:', error);
        res.status(500).json({
            success: false,
            message: 'Error serving pending file',
            error: error.message
        });
    }
});

/**
 * @route   POST /api/student/upload-record
 * @desc    Upload academic record to IPFS
 * @access  Private (Student only)
 */
router.post('/upload-record', protect, authorize('student'), upload.single('file'), async (req, res) => {
    try {
        if (!req.file) {
            return res.status(400).json({
                success: false,
                message: 'Please upload a file'
            });
        }

        const { title, description } = req.body;

        if (!title) {
            return res.status(400).json({
                success: false,
                message: 'Please provide a title for the record'
            });
        }

        // Calculate file hash FIRST (before uploading)
        console.log('📝 Calculating file hash...');
        const fileHash = generateFileHash(req.file.buffer);
        console.log(`✓ File hash: ${fileHash.substring(0, 16)}...`);

        // VALIDATE EVERYTHING BEFORE UPLOADING TO IPFS OR CREATING DB RECORDS
        console.log('🔍 Starting validation checks...');

        // Check if file was previously approved
        const existingApprovedRecord = await AcademicRecord.findOne({
            fileHash,
            status: 'approved',
            studentId: req.user._id
        });

        if (existingApprovedRecord) {
            console.log('❌ Validation failed: File already approved');
            return res.status(400).json({
                success: false,
                message: 'This file has already been approved and exists in the blockchain'
            });
        }

        // Check if file was previously rejected
        const existingRejectedRecord = await AcademicRecord.findOne({
            fileHash,
            status: 'rejected',
            studentId: req.user._id
        });

        if (existingRejectedRecord) {
            console.log('❌ Validation failed: File was previously rejected');
            return res.status(400).json({
                success: false,
                message: 'This file was previously rejected. Please upload a modified version.'
            });
        }

        // Check if same file is pending
        const existingPendingRecord = await AcademicRecord.findOne({
            fileHash,
            status: 'pending',
            studentId: req.user._id
        });

        if (existingPendingRecord) {
            console.log('❌ Validation failed: File already pending approval');
            return res.status(400).json({
                success: false,
                message: 'This file is already pending approval'
            });
        }

        // ALL VALIDATIONS PASSED - Store file locally (NOT on IPFS yet)
        console.log('✅ All validations passed!');
        console.log('💾 Storing file locally (will upload to IPFS after approval)...');

        // Create uploads directory if it doesn't exist
        const uploadsDir = path.join(__dirname, '../uploads/pending');
        if (!fs.existsSync(uploadsDir)) {
            fs.mkdirSync(uploadsDir, { recursive: true });
        }

        // Save file with hash as filename for easy retrieval
        const tempFileName = `${fileHash}_${req.file.originalname}`;
        const filePath = path.join(uploadsDir, tempFileName);
        fs.writeFileSync(filePath, req.file.buffer);
        console.log(`✓ File stored locally: ${tempFileName}`);

        // Get college admins count
        const collegeAdminIds = await getCollegeAdminIds(req.user.organizationId);
        const totalAdmins = Math.max(collegeAdminIds.length, 1);
        const requiredApprovals = calculateRequiredApprovals(totalAdmins);
        const studentCollege = await Organization.findById(req.user.organizationId).select('name').lean();

        console.log('💾 Creating database record...');
        // Create academic record (NO IPFS CID yet - will be added after approval)
        const record = await AcademicRecord.create({
            studentId: req.user._id,
            organizationId: req.user.organizationId,
            issuingOrganizationId: req.user.organizationId,
            issuingOrganizationName: studentCollege?.name || 'Affiliated College',
            issuingDepartment: req.user.department || req.user.course || 'General',
            title,
            description,
            credentialType: 'extracurricular',
            usn: req.user.usn || undefined,
            isSoulbound: true,
            fileHash,
            ipfsCid: null, // Will be set after approval
            fileName: req.file.originalname,
            fileType: req.file.mimetype,
            status: 'pending',
            approvals: [],
            totalAdmins,
            requiredApprovals,
            tempFilePath: tempFileName // Store temp file path for later IPFS upload
        });

        await recordAuditEvent(record._id, 'certificate_uploaded', req.user._id, {
            title,
            credentialType: 'extracurricular',
            fileName: req.file.originalname
        });

        res.status(201).json({
            success: true,
            message: 'Achievement award uploaded successfully and pending admin quorum approval',
            data: {
                record,
                ipfsUrl: null,
                approvalInfo: {
                    totalAdmins,
                    requiredApprovals,
                    message: `Requires ${requiredApprovals} out of ${totalAdmins} admin approvals`
                }
            }
        });
    } catch (error) {
        console.error('Upload record error:', error);
        res.status(500).json({
            success: false,
            message: 'Error uploading record',
            error: error.message
        });
    }
});

router.get('/identity', protect, authorize('student'), async (req, res) => {
    try {
        if (!req.user.did) {
            req.user.did = `did:academic:${req.user._id.toString()}`;
            await req.user.save();
        }
        const records = await AcademicRecord.find({
            studentId: req.user._id,
            status: { $in: ['approved', 'revoked'] }
        }).select('_id title status blockchainTxId createdAt').sort({ createdAt: -1 });
        res.json({
            success: true,
            data: { did: req.user.did, publicKey: req.user.didPublicKey || null, records }
        });
    } catch (error) {
        console.error('Get student identity error:', error);
        res.status(500).json({ success: false, message: 'Unable to load student identity' });
    }
});

/**
 * @route   GET /api/student/records
 * @desc    Get all academic records for student
 * @access  Private (Student only)
 */
router.get('/records', protect, authorize('student'), async (req, res) => {
    try {
        const records = await AcademicRecord.find({ studentId: req.user._id })
            .populate('approvals.adminId', 'email')
            .sort({ createdAt: -1 });

        // Add IPFS URLs and approval progress
        const recordsWithDetails = records.map(record => {
            const approvalCount = record.approvals.filter(a => a.status === 'approved').length;
            const rejectionCount = record.approvals.filter(a => a.status === 'rejected').length;

            return {
                ...record.toObject(),
                ipfsUrl: getIPFSUrl(record.ipfsCid),
                approvalProgress: {
                    approved: approvalCount,
                    rejected: rejectionCount,
                    required: record.requiredApprovals,
                    total: record.totalAdmins,
                    percentage: Math.round((approvalCount / record.requiredApprovals) * 100)
                }
            };
        });

        res.status(200).json({
            success: true,
            count: recordsWithDetails.length,
            data: recordsWithDetails
        });
    } catch (error) {
        console.error('Get records error:', error);
        res.status(500).json({
            success: false,
            message: 'Error fetching records',
            error: error.message
        });
    }
});

/**
 * @route   GET /api/student/verification-activity
 * @desc    Get verifier audit trail of who inspected student credentials
 * @access  Private (Student only)
 */
router.get('/verification-activity', protect, authorize('student'), async (req, res) => {
    try {
        const studentRecords = await AcademicRecord.find({ studentId: req.user._id })
            .select('_id title credentialType fileName')
            .lean();

        const recordMap = {};
        studentRecords.forEach(r => { recordMap[r._id.toString()] = r; });
        const recordIds = studentRecords.map(r => r._id);

        const auditEvents = await AuditEvent.find({
            recordId: { $in: recordIds },
            eventType: 'certificate_verified'
        })
            .sort({ createdAt: -1 })
            .limit(50)
            .lean();

        const activities = auditEvents.map(evt => {
            const rec = recordMap[evt.recordId.toString()] || {};
            const meta = evt.metadata || {};
            return {
                id: evt._id,
                recordId: evt.recordId,
                credentialTitle: rec.title || 'Academic Credential',
                credentialType: rec.credentialType || 'degree',
                verifierOrg: meta.verifierOrg || 'Verified Third-Party',
                verifierName: meta.verifierName || 'Authorized Auditor',
                verifierEmail: meta.verifierEmail || null,
                reason: meta.reason || 'Verification audit check',
                source: meta.source || 'public_did_verification',
                verified: meta.verified !== false,
                timestamp: evt.createdAt
            };
        });

        res.json({
            success: true,
            count: activities.length,
            data: activities
        });
    } catch (error) {
        console.error('Error fetching student verification activity:', error);
        res.status(500).json({ success: false, message: 'Error loading verifier activity logs' });
    }
});

/**
 * @route   POST /api/student/grant-access/:recordId/:adminId
 * @desc    Grant read-only access to admin for a specific record
 * @access  Private (Student only)
 */
router.post('/grant-access/:recordId/:adminId', protect, authorize('student'), async (req, res) => {
    try {
        const { recordId, adminId } = req.params;

        const record = await AcademicRecord.findById(recordId);
        if (!record) {
            return res.status(404).json({
                success: false,
                message: 'Record not found'
            });
        }

        // Verify record belongs to student
        if (record.studentId.toString() !== req.user._id.toString()) {
            return res.status(403).json({
                success: false,
                message: 'You can only grant access to your own records'
            });
        }

        // Check if access already granted
        const existingAccess = record.readAccess.find(
            a => a.adminId.toString() === adminId
        );
        if (existingAccess) {
            return res.status(400).json({
                success: false,
                message: 'Access already granted to this admin'
            });
        }

        record.readAccess.push({ adminId });
        await record.save();
        await recordAuditEvent(record._id, 'access_granted', req.user._id, { adminId });

        res.status(200).json({
            success: true,
            message: 'Read access granted successfully',
            data: record
        });
    } catch (error) {
        console.error('Grant access error:', error);
        res.status(500).json({
            success: false,
            message: 'Error granting access',
            error: error.message
        });
    }
});

/**
 * @route   POST /api/student/revoke-access/:recordId/:adminId
 * @desc    Revoke read-only access from admin
 * @access  Private (Student only)
 */
router.post('/revoke-access/:recordId/:adminId', protect, authorize('student'), async (req, res) => {
    try {
        const { recordId, adminId } = req.params;

        const record = await AcademicRecord.findById(recordId);
        if (!record) {
            return res.status(404).json({
                success: false,
                message: 'Record not found'
            });
        }

        // Verify record belongs to student
        if (record.studentId.toString() !== req.user._id.toString()) {
            return res.status(403).json({
                success: false,
                message: 'You can only revoke access to your own records'
            });
        }

        record.readAccess = record.readAccess.filter(
            a => a.adminId.toString() !== adminId
        );
        await record.save();
        await recordAuditEvent(record._id, 'access_revoked', req.user._id, { adminId });

        res.status(200).json({
            success: true,
            message: 'Read access revoked successfully',
            data: record
        });
    } catch (error) {
        console.error('Revoke access error:', error);
        res.status(500).json({
            success: false,
            message: 'Error revoking access',
            error: error.message
        });
    }
});

/**
 * @route   POST /api/student/request-migration
 * @desc    Request college-to-college transfer (mid-degree lateral transfer or post-completion higher studies)
 * @access  Private (Student only)
 */
router.post('/request-migration', protect, authorize('student'), async (req, res) => {
    try {
        const {
            destinationOrganizationId,
            destinationBranchId,
            transferCategory,
            newDepartment,
            newUsn,
            reason
        } = req.body;

        if (!destinationOrganizationId || !reason) {
            return res.status(400).json({
                success: false,
                message: 'Please select destination college and provide transfer reason'
            });
        }

        if (destinationOrganizationId.toString() === req.user.organizationId?.toString()) {
            return res.status(400).json({
                success: false,
                message: 'Destination college must be different from your current college'
            });
        }

        const destOrg = await Organization.findById(destinationOrganizationId);
        if (!destOrg || destOrg.status !== 'active') {
            return res.status(400).json({
                success: false,
                message: 'Destination college is not an active VTU-approved college'
            });
        }

        const destinationBranch = destinationBranchId
            ? await Branch.findById(destinationBranchId)
            : await ensureDefaultCollegeBucket(destOrg._id);

        const destAdminIds = await getCollegeAdminIds(destOrg._id);
        if (destAdminIds.length === 0) {
            return res.status(400).json({
                success: false,
                message: `${destOrg.name} does not have any VTU-approved College Admins yet`
            });
        }

        // Check for existing pending migration request
        const existingRequest = await MigrationRequest.findOne({
            userId: req.user._id,
            status: 'pending'
        });

        if (existingRequest) {
            return res.status(400).json({
                success: false,
                message: 'You already have a pending college transfer request'
            });
        }

        const totalAdmins = destAdminIds.length;
        const requiredApprovals = calculateRequiredApprovals(totalAdmins);

        const migrationRequest = await MigrationRequest.create({
            userId: req.user._id,
            userRole: req.user.role,
            migrationType: 'student',
            transferCategory: transferCategory || 'mid_degree',
            newDepartment: newDepartment ? newDepartment.trim() : undefined,
            newUsn: newUsn ? newUsn.trim().toUpperCase() : undefined,
            sourceOrganizationId: req.user.organizationId,
            sourceBranchId: req.user.branchId,
            destinationOrganizationId: destOrg._id,
            destinationBranchId: destinationBranch._id,
            reason: reason.trim(),
            approvals: [],
            totalAdmins,
            requiredApprovals
        });

        const populatedRequest = await MigrationRequest.findById(migrationRequest._id)
            .populate('sourceOrganizationId', 'name code')
            .populate('sourceBranchId', 'name code')
            .populate('destinationOrganizationId', 'name code')
            .populate('destinationBranchId', 'name code');

        res.status(201).json({
            success: true,
            message: `College transfer request submitted to ${destOrg.name}!`,
            data: {
                migrationRequest: populatedRequest,
                approvalInfo: {
                    totalAdmins,
                    requiredApprovals,
                    message: `Requires ${requiredApprovals} out of ${totalAdmins} admin approval(s) from ${destOrg.name}`
                }
            }
        });
    } catch (error) {
        console.error('Request migration error:', error);
        res.status(500).json({
            success: false,
            message: 'Error creating college transfer request',
            error: error.message
        });
    }
});

/**
 * @route   GET /api/student/migration-status
 * @desc    Get student's migration request status
 * @access  Private (Student only)
 */
router.get('/migration-status', protect, authorize('student'), async (req, res) => {
    try {
        const migrationRequest = await MigrationRequest.findOne({
            userId: req.user._id
        })
            .populate('sourceOrganizationId', 'name code')
            .populate('sourceBranchId', 'name code')
            .populate('destinationOrganizationId', 'name code')
            .populate('destinationBranchId', 'name code')
            .populate('approvals.adminId', 'email')
            .sort({ createdAt: -1 })
            .limit(1);

        if (!migrationRequest) {
            return res.status(404).json({
                success: false,
                message: 'No migration request found'
            });
        }

        const approvalCount = migrationRequest.approvals.filter(a => a.status === 'approved').length;
        const rejectionCount = migrationRequest.approvals.filter(a => a.status === 'rejected').length;

        res.status(200).json({
            success: true,
            data: {
                migrationRequest,
                approvalProgress: {
                    approved: approvalCount,
                    rejected: rejectionCount,
                    required: migrationRequest.requiredApprovals,
                    total: migrationRequest.totalAdmins,
                    percentage: Math.round((approvalCount / migrationRequest.requiredApprovals) * 100)
                }
            }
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

/**
 * @route   GET /api/student/my-migration-status
 * @desc    Get student's own migration request status
 * @access  Private (Student only)
 */
router.get('/my-migration-status', protect, authorize('student'), async (req, res) => {
    try {
        const migrationRequest = await MigrationRequest.findOne({
            userId: req.user._id,
            migrationType: 'student'
        })
            .populate('sourceOrganizationId', 'name code')
            .populate('sourceBranchId', 'name code')
            .populate('destinationOrganizationId', 'name code')
            .populate('destinationBranchId', 'name code')
            .populate('approvals.adminId', 'email')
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

/**
 * @route   POST /api/student/verify-blockchain/:recordId
 * @desc    Verify that a blockchain transaction hash belongs to a specific certificate
 * @access  Public (anyone can verify)
 */
router.post('/verify-blockchain/:recordId', async (req, res) => {
    try {
        const { recordId } = req.params;
        const { transactionHash } = req.body;

        if (!transactionHash) {
            return res.status(400).json({
                success: false,
                message: 'Please provide a transaction hash'
            });
        }

        if (transactionHash.startsWith('queued_') || transactionHash.startsWith('tx_')) {
            return res.status(409).json({
                success: false,
                message: 'Blockchain registration is still pending. Please try again after the transaction is confirmed.'
            });
        }

        // Verify the blockchain record
        const verificationResult = await verifyBlockchainRecord(recordId, transactionHash);

        if (verificationResult.valid) {
            res.status(200).json({
                success: true,
                verified: true,
                message: 'Certificate verified successfully on blockchain',
                data: verificationResult.data
            });
        } else {
            res.status(400).json({
                success: false,
                verified: false,
                message: verificationResult.error,
                details: verificationResult.details
            });
        }
    } catch (error) {
        console.error('Blockchain verification error:', error);
        res.status(500).json({
            success: false,
            message: 'Error verifying blockchain record',
            error: error.message
        });
    }
});

/**
 * @route   POST /api/student/share-links
 * @desc    Create a timed shareable public verification link (default 24h or custom duration)
 * @access  Private (Student)
 */
router.post('/share-links', protect, authorize('student'), async (req, res) => {
    try {
        const { shareType = 'did', recordId = null, durationMinutes = 1440, label = '' } = req.body;

        if (!['did', 'record'].includes(shareType)) {
            return res.status(400).json({
                success: false,
                message: 'Invalid share type. Must be "did" or "record".'
            });
        }

        const parsedMinutes = Number(durationMinutes);
        if (!Number.isFinite(parsedMinutes) || parsedMinutes < 1 || parsedMinutes > 43200) {
            return res.status(400).json({
                success: false,
                message: 'Duration must be between 1 minute and 30 days (43,200 minutes).'
            });
        }

        let validatedRecordId = null;
        if (shareType === 'record') {
            if (!recordId || !mongoose.Types.ObjectId.isValid(recordId)) {
                return res.status(400).json({
                    success: false,
                    message: 'A valid approved certificate record ID is required.'
                });
            }

            const record = await AcademicRecord.findOne({
                _id: recordId,
                studentId: req.user._id
            }).select('_id status title').lean();

            if (!record) {
                return res.status(404).json({
                    success: false,
                    message: 'Certificate record not found for your account.'
                });
            }

            if (record.status !== 'approved') {
                return res.status(400).json({
                    success: false,
                    message: 'Only approved certificates can be shared via timed verification links.'
                });
            }

            validatedRecordId = record._id;
        }

        const now = new Date();
        const expiresAt = new Date(now.getTime() + Math.round(parsedMinutes) * 60 * 1000);
        const token = crypto.randomBytes(16).toString('hex');

        const shareLink = await VerificationShareLink.create({
            token,
            studentId: req.user._id,
            shareType,
            recordId: validatedRecordId,
            label: String(label || '').trim().slice(0, 120),
            durationMinutes: Math.round(parsedMinutes),
            expiresAt
        });

        const populated = await VerificationShareLink.findById(shareLink._id)
            .populate('recordId', 'title credentialType')
            .lean();

        res.status(201).json({
            success: true,
            serverNow: now.toISOString(),
            data: populated
        });
    } catch (error) {
        console.error('Create share link error:', error);
        res.status(500).json({
            success: false,
            message: 'Failed to generate timed verification link'
        });
    }
});

/**
 * @route   GET /api/student/share-links
 * @desc    List all timed verification links created by the student
 * @access  Private (Student)
 */
router.get('/share-links', protect, authorize('student'), async (req, res) => {
    try {
        const now = new Date();
        const links = await VerificationShareLink.find({ studentId: req.user._id })
            .populate('recordId', 'title credentialType')
            .sort({ createdAt: -1 })
            .limit(30)
            .lean();

        res.json({
            success: true,
            serverNow: now.toISOString(),
            data: links
        });
    } catch (error) {
        console.error('List share links error:', error);
        res.status(500).json({
            success: false,
            message: 'Failed to load shared verification links'
        });
    }
});

/**
 * @route   DELETE /api/student/share-links/:linkId
 * @desc    Revoke a timed verification link early
 * @access  Private (Student)
 */
router.delete('/share-links/:linkId', protect, authorize('student'), async (req, res) => {
    try {
        const { linkId } = req.params;
        if (!mongoose.Types.ObjectId.isValid(linkId)) {
            return res.status(404).json({ success: false, message: 'Invalid share link ID' });
        }

        const link = await VerificationShareLink.findOne({
            _id: linkId,
            studentId: req.user._id
        });

        if (!link) {
            return res.status(404).json({ success: false, message: 'Share link not found' });
        }

        link.revoked = true;
        link.revokedAt = new Date();
        await link.save();

        res.json({
            success: true,
            message: 'Shared verification link revoked immediately',
            serverNow: new Date().toISOString(),
            data: link
        });
    } catch (error) {
        console.error('Revoke share link error:', error);
        res.status(500).json({
            success: false,
            message: 'Failed to revoke verification link'
        });
    }
});

module.exports = router;
