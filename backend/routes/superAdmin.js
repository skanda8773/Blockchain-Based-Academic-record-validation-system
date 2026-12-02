const express = require('express');
const router = express.Router();
const User = require('../models/User');
const Organization = require('../models/Organization');
const Branch = require('../models/Branch');
const AcademicRecord = require('../models/AcademicRecord');
const MigrationRequest = require('../models/MigrationRequest');
const { protect } = require('../middleware/auth');
const { authorize } = require('../middleware/roleCheck');
const { sendApprovalEmail } = require('../utils/emailService');
const { ensureDefaultCollegeBucket, executeWholeCollegeMigration } = require('../utils/collegeHelper');

/**
 * @route   GET /api/super-admin/admin-requests
 * @desc    Get pending College / Org Admin approval requests (awaiting VTU authorization)
 * @access  Private (Super Admin only)
 */
router.get('/admin-requests', protect, authorize('super_admin'), async (req, res) => {
    try {
        const pendingAdmins = await User.find({
            role: 'org_admin',
            isApproved: false
        })
            .populate('organizationId', 'name code status description')
            .populate('branchId', 'name code')
            .select('-password')
            .sort({ createdAt: -1 });

        res.status(200).json({
            success: true,
            count: pendingAdmins.length,
            data: pendingAdmins
        });
    } catch (error) {
        console.error('Get admin requests error:', error);
        res.status(500).json({
            success: false,
            message: 'Error fetching college registration requests',
            error: error.message
        });
    }
});

/**
 * @route   POST /api/super-admin/approve-admin/:userId
 * @desc    Approve College Admin & activate their affiliated college under VTU
 * @access  Private (Super Admin only)
 */
router.post('/approve-admin/:userId', protect, authorize('super_admin'), async (req, res) => {
    try {
        const { userId } = req.params;

        const user = await User.findById(userId);
        if (!user) {
            return res.status(404).json({
                success: false,
                message: 'Admin user not found'
            });
        }

        if (user.role !== 'org_admin') {
            return res.status(400).json({
                success: false,
                message: 'User is not a College Admin'
            });
        }

        if (user.isApproved) {
            return res.status(400).json({
                success: false,
                message: 'College Admin is already approved'
            });
        }

        user.isApproved = true;
        user.isEmailVerified = true;
        user.approvedBy = req.user._id;
        await user.save();

        // Activate affiliated college if pending
        if (user.organizationId) {
            await Organization.findByIdAndUpdate(user.organizationId, {
                status: 'active',
                approvedBy: req.user._id,
                approvedAt: new Date()
            });

            const bucket = user.branchId
                ? await Branch.findById(user.branchId)
                : await ensureDefaultCollegeBucket(user.organizationId);

            if (bucket) {
                await Branch.findByIdAndUpdate(bucket._id, {
                    $addToSet: { admins: user._id }
                });
            }
        }

        // Send approval email safely (never fail VTU approval if SMTP is unavailable)
        try {
            await sendApprovalEmail(user.email, 'College Admin', true);
        } catch (emailErr) {
            console.warn('Approval email warning:', emailErr.message);
        }

        res.status(200).json({
            success: true,
            message: 'College & Admin approved under VTU!',
            data: user
        });
    } catch (error) {
        console.error('Approve admin error:', error);
        res.status(500).json({
            success: false,
            message: 'Error approving college admin',
            error: error.message
        });
    }
});

/**
 * @route   POST /api/super-admin/reject-admin/:userId
 * @desc    Reject pending College Admin registration
 * @access  Private (Super Admin only)
 */
router.post('/reject-admin/:userId', protect, authorize('super_admin'), async (req, res) => {
    try {
        const { userId } = req.params;

        const user = await User.findById(userId);
        if (!user) {
            return res.status(404).json({
                success: false,
                message: 'User not found'
            });
        }

        const orgId = user.organizationId;

        try {
            await sendApprovalEmail(user.email, 'College Admin', false);
        } catch (emailErr) {
            console.warn('Rejection email warning:', emailErr.message);
        }

        await User.findByIdAndDelete(userId);

        // If the college itself was pending and has no remaining users, clean up pending org & buckets
        if (orgId) {
            const org = await Organization.findById(orgId);
            if (org && org.status === 'pending') {
                const remainingUsers = await User.countDocuments({ organizationId: orgId });
                if (remainingUsers === 0) {
                    await Branch.deleteMany({ organizationId: orgId });
                    await Organization.findByIdAndDelete(orgId);
                }
            }
        }

        res.status(200).json({
            success: true,
            message: 'College registration rejected and removed'
        });
    } catch (error) {
        console.error('Reject admin error:', error);
        res.status(500).json({
            success: false,
            message: 'Error rejecting admin',
            error: error.message
        });
    }
});

/**
 * @route   GET /api/super-admin/dashboard
 * @desc    Get VTU network command center overview (colleges, admins, students, records)
 * @access  Private (Super Admin only)
 */
router.get('/dashboard', protect, authorize('super_admin'), async (req, res) => {
    try {
        const organizations = await Organization.find()
            .populate('migratedTo', 'name code')
            .sort({ name: 1 });

        const dashboardData = await Promise.all(
            organizations.map(async (org) => {
                const [admins, studentCount, branches] = await Promise.all([
                    User.find({
                        organizationId: org._id,
                        role: 'org_admin',
                        isApproved: true
                    }).select('name email department').lean(),
                    User.countDocuments({
                        organizationId: org._id,
                        role: 'student',
                        isApproved: true
                    }),
                    Branch.find({ organizationId: org._id })
                        .populate('admins', 'email name')
                        .sort({ name: 1 })
                        .lean()
                ]);

                const studentIds = await User.find({ organizationId: org._id, role: 'student' }).distinct('_id');
                const recordCount = await AcademicRecord.countDocuments({
                    $or: [
                        { organizationId: org._id },
                        { issuingOrganizationId: org._id },
                        { studentId: { $in: studentIds } }
                    ]
                });

                return {
                    _id: org._id,
                    name: org.name,
                    code: org.code,
                    description: org.description,
                    status: org.status || 'active',
                    migratedTo: org.migratedTo || null,
                    migratedAt: org.migratedAt || null,
                    migrationReason: org.migrationReason || null,
                    approvedAt: org.approvedAt || org.createdAt,
                    adminCount: admins.length,
                    admins,
                    studentCount,
                    recordCount,
                    branches
                };
            })
        );

        const activeColleges = organizations.filter(o => (o.status || 'active') === 'active').length;
        const pendingColleges = organizations.filter(o => o.status === 'pending').length;
        const migratedColleges = organizations.filter(o => o.status === 'migrated').length;
        const totalBranches = await Branch.countDocuments();
        const totalAdmins = await User.countDocuments({ role: 'org_admin', isApproved: true });
        const totalStudents = await User.countDocuments({ role: 'student', isApproved: true });
        const pendingAdmins = await User.countDocuments({ role: 'org_admin', isApproved: false });
        const pendingMigrations = await MigrationRequest.countDocuments({
            migrationType: { $in: ['college_merger', 'org_admin'] },
            status: 'pending'
        });

        res.status(200).json({
            success: true,
            data: {
                statistics: {
                    totalOrgs: activeColleges,
                    pendingColleges,
                    migratedColleges,
                    totalBranches,
                    totalAdmins,
                    totalStudents,
                    pendingAdmins,
                    pendingMigrations
                },
                organizations: dashboardData
            }
        });
    } catch (error) {
        console.error('Get dashboard error:', error);
        res.status(500).json({
            success: false,
            message: 'Error fetching VTU dashboard data',
            error: error.message
        });
    }
});

/**
 * @route   GET /api/super-admin/org-admin-migration-requests
 * @desc    Get pending whole-college merger & admin relocation requests awaiting VTU approval
 * @access  Private (Super Admin only)
 */
router.get('/org-admin-migration-requests', protect, authorize('super_admin'), async (req, res) => {
    try {
        const migrationRequests = await MigrationRequest.find({
            migrationType: { $in: ['college_merger', 'org_admin'] },
            status: 'pending'
        })
            .populate('userId', 'email name')
            .populate('sourceOrganizationId', 'name code status')
            .populate('sourceBranchId', 'name code')
            .populate('destinationOrganizationId', 'name code status')
            .populate('destinationBranchId', 'name code')
            .sort({ createdAt: -1 })
            .lean();

        const enriched = await Promise.all(
            migrationRequests.map(async (reqItem) => {
                if (reqItem.migrationType === 'college_merger' && reqItem.sourceOrganizationId?._id) {
                    const srcId = reqItem.sourceOrganizationId._id;
                    const studentCount = await User.countDocuments({ organizationId: srcId, role: 'student' });
                    const studentIds = await User.find({ organizationId: srcId, role: 'student' }).distinct('_id');
                    const recordCount = await AcademicRecord.countDocuments({
                        $or: [{ organizationId: srcId }, { studentId: { $in: studentIds } }]
                    });
                    const adminCount = await User.countDocuments({ organizationId: srcId, role: 'org_admin' });
                    return {
                        ...reqItem,
                        impactPreview: { studentCount, recordCount, adminCount }
                    };
                }
                return reqItem;
            })
        );

        res.status(200).json({
            success: true,
            count: enriched.length,
            data: enriched
        });
    } catch (error) {
        console.error('Get college migration requests error:', error);
        res.status(500).json({
            success: false,
            message: 'Error fetching migration requests',
            error: error.message
        });
    }
});

/**
 * @route   POST /api/super-admin/approve-org-admin-migration/:requestId
 * @desc    Approve whole-college migration (shifts all students, records, & admins) or admin relocation
 * @access  Private (Super Admin only)
 */
router.post('/approve-org-admin-migration/:requestId', protect, authorize('super_admin'), async (req, res) => {
    try {
        const { requestId } = req.params;
        const migrationRequest = await MigrationRequest.findById(requestId).populate('userId');
        if (!migrationRequest) {
            return res.status(404).json({
                success: false,
                message: 'Migration request not found'
            });
        }

        if (migrationRequest.status !== 'pending') {
            return res.status(400).json({
                success: false,
                message: 'Migration request has already been processed'
            });
        }

        if (migrationRequest.migrationType === 'college_merger') {
            const migrateAdminsChoice = typeof req.body?.migrateAdmins === 'boolean'
                ? req.body.migrateAdmins
                : Boolean(migrationRequest.migrateAdmins);

            const summary = await executeWholeCollegeMigration({
                sourceOrgId: migrationRequest.sourceOrganizationId,
                destinationOrgId: migrationRequest.destinationOrganizationId,
                approvedByUserId: req.user._id,
                reason: migrationRequest.reason,
                migrateAdmins: migrateAdminsChoice
            });

            migrationRequest.status = 'approved';
            migrationRequest.processedAt = new Date();
            migrationRequest.migrateAdmins = migrateAdminsChoice;
            migrationRequest.migrationSummary = {
                studentsShifted: summary.studentsShifted,
                recordsShifted: summary.recordsShifted,
                adminsHandled: summary.adminsHandled,
                notes: `${summary.sourceOrgName} merged into ${summary.destOrgName} under VTU authorization`
            };
            await migrationRequest.save();

            return res.status(200).json({
                success: true,
                message: `Whole-college migration completed! Shifted ${summary.studentsShifted} student(s) and ${summary.recordsShifted} record(s) from ${summary.sourceOrgName} to ${summary.destOrgName}.`,
                data: migrationRequest
            });
        }

        // Individual College Admin relocation
        const user = migrationRequest.userId;
        if (user.role === 'org_admin') {
            const approvedAdmins = await User.countDocuments({
                organizationId: migrationRequest.sourceOrganizationId,
                role: 'org_admin',
                isApproved: true
            });

            if (approvedAdmins <= 1) {
                return res.status(400).json({
                    success: false,
                    message: 'Cannot move the last admin out of an active college. Use Whole-College Migration if closing/merging the college.'
                });
            }
        }

        const destBucket = migrationRequest.destinationBranchId
            ? await Branch.findById(migrationRequest.destinationBranchId)
            : await ensureDefaultCollegeBucket(migrationRequest.destinationOrganizationId);

        migrationRequest.status = 'approved';
        migrationRequest.processedAt = new Date();
        await migrationRequest.save();

        const oldBranchId = user.branchId;
        user.organizationId = migrationRequest.destinationOrganizationId;
        user.branchId = destBucket._id;
        await user.save();

        if (oldBranchId) {
            await Branch.findByIdAndUpdate(oldBranchId, { $pull: { admins: user._id } });
        }
        await Branch.findByIdAndUpdate(destBucket._id, { $addToSet: { admins: user._id } });

        res.status(200).json({
            success: true,
            message: 'Admin college transfer approved successfully',
            data: migrationRequest
        });
    } catch (error) {
        console.error('Approve college migration error:', error);
        res.status(500).json({
            success: false,
            message: error.message || 'Error approving migration',
            error: error.message
        });
    }
});

/**
 * @route   POST /api/super-admin/migrate-college
 * @desc    VTU Super Admin directly executes a Whole-College Migration (Closure/Merger)
 * @access  Private (Super Admin only)
 */
router.post('/migrate-college', protect, authorize('super_admin'), async (req, res) => {
    try {
        const { sourceOrganizationId, destinationOrganizationId, reason, migrateAdmins } = req.body;

        if (!sourceOrganizationId || !destinationOrganizationId || !reason) {
            return res.status(400).json({
                success: false,
                message: 'Source college, destination college, and reason are required'
            });
        }

        const summary = await executeWholeCollegeMigration({
            sourceOrgId: sourceOrganizationId,
            destinationOrgId: destinationOrganizationId,
            approvedByUserId: req.user._id,
            reason: reason.trim(),
            migrateAdmins: Boolean(migrateAdmins)
        });

        await MigrationRequest.create({
            userId: req.user._id,
            userRole: 'org_admin',
            migrationType: 'college_merger',
            transferCategory: 'college_merger',
            migrateAdmins: Boolean(migrateAdmins),
            sourceOrganizationId,
            destinationOrganizationId,
            reason: reason.trim(),
            status: 'approved',
            processedAt: new Date(),
            totalAdmins: 1,
            requiredApprovals: 1,
            migrationSummary: {
                studentsShifted: summary.studentsShifted,
                recordsShifted: summary.recordsShifted,
                adminsHandled: summary.adminsHandled,
                notes: `Direct VTU consolidation: ${summary.sourceOrgName} → ${summary.destOrgName}`
            }
        });

        res.status(200).json({
            success: true,
            message: `College migration completed! Shifted ${summary.studentsShifted} student(s) and ${summary.recordsShifted} academic record(s) to ${summary.destOrgName}.`,
            data: summary
        });
    } catch (error) {
        console.error('Direct VTU college migration error:', error);
        res.status(400).json({
            success: false,
            message: error.message || 'Failed to migrate college'
        });
    }
});

/**
 * @route   POST /api/super-admin/reject-org-admin-migration/:requestId
 * @desc    Reject college merger or admin migration request
 * @access  Private (Super Admin only)
 */
router.post('/reject-org-admin-migration/:requestId', protect, authorize('super_admin'), async (req, res) => {
    try {
        const { requestId } = req.params;
        const { reason } = req.body;

        const migrationRequest = await MigrationRequest.findById(requestId);
        if (!migrationRequest) {
            return res.status(404).json({
                success: false,
                message: 'Migration request not found'
            });
        }

        if (migrationRequest.status !== 'pending') {
            return res.status(400).json({
                success: false,
                message: 'Migration request has already been processed'
            });
        }

        migrationRequest.status = 'rejected';
        migrationRequest.processedAt = new Date();
        if (reason) {
            migrationRequest.rejectionReason = reason;
        }
        await migrationRequest.save();

        res.status(200).json({
            success: true,
            message: 'Migration request rejected',
            data: migrationRequest
        });
    } catch (error) {
        console.error('Reject migration error:', error);
        res.status(500).json({
            success: false,
            message: 'Error rejecting migration',
            error: error.message
        });
    }
});

module.exports = router;
