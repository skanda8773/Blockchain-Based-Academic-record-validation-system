const Organization = require('../models/Organization');
const Branch = require('../models/Branch');
const User = require('../models/User');
const AcademicRecord = require('../models/AcademicRecord');
const { calculateRequiredApprovals } = require('./quorum');
const { recordAuditEvent } = require('./audit');

/**
 * Ensures an affiliated college has at least one default internal department/bucket
 * so legacy branchId references always resolve cleanly without forcing manual branch codes.
 */
async function ensureDefaultCollegeBucket(organizationId, preferredCode = 'MAIN', preferredName = 'Main Academic Administration') {
    let bucket = await Branch.findOne({ organizationId }).sort({ createdAt: 1 });
    if (!bucket) {
        const cleanCode = (preferredCode || 'MAIN').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 5) || 'MAIN';
        bucket = await Branch.create({
            name: preferredName || cleanCode,
            code: cleanCode,
            organizationId,
            description: 'Default college administrative unit',
            admins: []
        });
    }
    return bucket;
}

/**
 * Get all approved College Admin IDs belonging to an organization (college-wide).
 */
async function getCollegeAdminIds(organizationId) {
    const admins = await User.find({
        organizationId,
        role: 'org_admin',
        isApproved: true
    }).select('_id').lean();
    return admins.map(a => a._id);
}

/**
 * Execute an approved Student College-to-College Transfer (mid-degree or higher studies).
 * Preserves original issuingOrganizationName on past AcademicRecords while shifting the student profile.
 */
async function executeStudentCollegeTransfer(migrationRequest, approvedByUserId = null) {
    const student = await User.findById(migrationRequest.userId);
    if (!student) {
        throw new Error('Student account not found');
    }

    const sourceOrg = await Organization.findById(migrationRequest.sourceOrganizationId);
    const destOrg = await Organization.findById(migrationRequest.destinationOrganizationId);
    if (!destOrg || destOrg.status !== 'active') {
        throw new Error('Destination college is not active or VTU-approved');
    }

    const destBucket = await ensureDefaultCollegeBucket(destOrg._id);

    // Preserve original issuing college on all previously issued/uploaded records
    const existingRecords = await AcademicRecord.find({ studentId: student._id });
    for (const rec of existingRecords) {
        if (!rec.issuingOrganizationId && sourceOrg) {
            rec.issuingOrganizationId = sourceOrg._id;
        }
        if (!rec.issuingOrganizationName && sourceOrg) {
            rec.issuingOrganizationName = sourceOrg.name;
        }
        if (!rec.issuingDepartment) {
            rec.issuingDepartment = student.department || student.course || 'General';
        }
        // Shift active management organization to new college only for pending uploads;
        // approved/revoked degrees keep their issuingOrganizationName intact and update managing organizationId
        rec.organizationId = destOrg._id;
        await rec.save();

        await recordAuditEvent(rec._id, 'student_transferred_college', approvedByUserId, {
            transferCategory: migrationRequest.transferCategory || 'mid_degree',
            fromCollege: sourceOrg?.name || 'Previous College',
            toCollege: destOrg.name,
            oldUsn: student.usn || null,
            newUsn: migrationRequest.newUsn || student.usn || null
        });
    }

    // Track USN history if USN changes at destination college
    if (migrationRequest.newUsn && migrationRequest.newUsn.trim() && student.usn && migrationRequest.newUsn.trim().toUpperCase() !== student.usn) {
        student.previousUsns = student.previousUsns || [];
        student.previousUsns.push({
            usn: student.usn,
            organizationName: sourceOrg?.name || 'Previous College',
            transferredAt: new Date()
        });
        student.usn = migrationRequest.newUsn.trim().toUpperCase();
    } else if (migrationRequest.newUsn && migrationRequest.newUsn.trim() && !student.usn) {
        student.usn = migrationRequest.newUsn.trim().toUpperCase();
    }

    if (migrationRequest.newDepartment && migrationRequest.newDepartment.trim()) {
        student.department = migrationRequest.newDepartment.trim();
        student.course = migrationRequest.newDepartment.trim();
    }

    student.migratedFromOrganizationId = sourceOrg?._id || student.organizationId;
    student.migrationHistory = student.migrationHistory || [];
    student.migrationHistory.push({
        fromOrganizationId: sourceOrg?._id,
        fromOrganizationName: sourceOrg?.name || 'Previous College',
        toOrganizationId: destOrg._id,
        toOrganizationName: destOrg.name,
        transferCategory: migrationRequest.transferCategory || 'mid_degree',
        migratedAt: new Date()
    });

    student.organizationId = destOrg._id;
    student.branchId = destBucket._id;
    await student.save();

    return {
        student,
        recordsUpdated: existingRecords.length,
        sourceOrgName: sourceOrg?.name,
        destOrgName: destOrg.name
    };
}

/**
 * Execute a VTU-approved Whole-College Migration (College Closure or Merger).
 * Shifts all students, records, and optionally admins from sourceOrg to destinationOrg,
 * while archiving sourceOrg as 'migrated' for immutable provenance.
 */
async function executeWholeCollegeMigration({
    sourceOrgId,
    destinationOrgId,
    approvedByUserId,
    reason = 'VTU Approved College Merger / Consolidation',
    migrateAdmins = false
}) {
    if (sourceOrgId.toString() === destinationOrgId.toString()) {
        throw new Error('Source college and destination college cannot be the same');
    }

    const sourceOrg = await Organization.findById(sourceOrgId);
    const destOrg = await Organization.findById(destinationOrgId);

    if (!sourceOrg) {
        throw new Error('Source college not found');
    }
    if (sourceOrg.status === 'migrated') {
        throw new Error(`${sourceOrg.name} has already been migrated`);
    }
    if (!destOrg || destOrg.status !== 'active') {
        throw new Error('Destination college must be an active VTU-approved college');
    }

    const destBucket = await ensureDefaultCollegeBucket(destOrg._id);

    // 1. Shift all students under sourceOrg to destOrg
    const students = await User.find({ organizationId: sourceOrg._id, role: 'student' });
    const studentIds = students.map(s => s._id);

    for (const student of students) {
        student.migratedFromOrganizationId = sourceOrg._id;
        student.migrationHistory = student.migrationHistory || [];
        student.migrationHistory.push({
            fromOrganizationId: sourceOrg._id,
            fromOrganizationName: sourceOrg.name,
            toOrganizationId: destOrg._id,
            toOrganizationName: destOrg.name,
            transferCategory: 'college_merger',
            migratedAt: new Date()
        });
        student.organizationId = destOrg._id;
        student.branchId = destBucket._id;
        await student.save();
    }

    // 2. Handle sourceOrg admins (transfer to destOrg or archive)
    const sourceAdmins = await User.find({ organizationId: sourceOrg._id, role: 'org_admin' });
    let adminsHandled = 0;

    if (migrateAdmins) {
        for (const admin of sourceAdmins) {
            admin.migratedFromOrganizationId = sourceOrg._id;
            admin.organizationId = destOrg._id;
            admin.branchId = destBucket._id;
            await admin.save();
            if (admin.isApproved) {
                await Branch.findByIdAndUpdate(destBucket._id, {
                    $addToSet: { admins: admin._id }
                });
            }
            adminsHandled += 1;
        }
    } else {
        for (const admin of sourceAdmins) {
            admin.isApproved = false;
            await admin.save();
            adminsHandled += 1;
        }
    }

    // Clear admins arrays on sourceOrg branches
    await Branch.updateMany({ organizationId: sourceOrg._id }, { $set: { admins: [] } });

    // Recompute destination college admin quorum count after admin handling
    const destAdminIds = await getCollegeAdminIds(destOrg._id);
    const destAdminCount = Math.max(destAdminIds.length, 1);
    const destRequiredApprovals = calculateRequiredApprovals(destAdminCount);
    const destAdminIdStrings = new Set(destAdminIds.map(id => id.toString()));

    // 3. Shift all AcademicRecords belonging to sourceOrg or its students
    const records = await AcademicRecord.find({
        $or: [
            { studentId: { $in: studentIds } },
            { organizationId: sourceOrg._id }
        ]
    });

    for (const record of records) {
        if (!record.issuingOrganizationId) {
            record.issuingOrganizationId = sourceOrg._id;
        }
        if (!record.issuingOrganizationName) {
            record.issuingOrganizationName = sourceOrg.name;
        }
        record.organizationId = destOrg._id;

        if (record.status === 'pending') {
            record.approvals = (record.approvals || []).filter(
                a => destAdminIdStrings.has(a.adminId?.toString())
            );
            record.totalAdmins = destAdminCount;
            record.requiredApprovals = destRequiredApprovals;
        }

        await record.save();

        await recordAuditEvent(record._id, 'college_migrated', approvedByUserId, {
            fromCollege: sourceOrg.name,
            fromCollegeCode: sourceOrg.code,
            toCollege: destOrg.name,
            toCollegeCode: destOrg.code,
            reason,
            migrateAdmins
        });
    }

    // 4. Archive source college with permanent pointer to destination college
    sourceOrg.status = 'migrated';
    sourceOrg.migratedTo = destOrg._id;
    sourceOrg.migratedAt = new Date();
    sourceOrg.migrationReason = reason;
    await sourceOrg.save();

    return {
        studentsShifted: students.length,
        recordsShifted: records.length,
        adminsHandled,
        sourceOrgName: sourceOrg.name,
        destOrgName: destOrg.name
    };
}

const DEFAULT_USN_SERIES_PREFIX = '1BM25CS';

/**
 * Generates the next available sequential USN in the 1BM25CS series (e.g. 1BM25CS001, 1BM25CS002).
 */
async function generateNextSeriesUsn(prefix = DEFAULT_USN_SERIES_PREFIX) {
    const escapedPrefix = prefix.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const existing = await User.find({
        usn: { $regex: `^${escapedPrefix}\\d+$`, $options: 'i' }
    }).select('usn').lean();

    const usedNumbers = new Set();
    const pattern = new RegExp(`^${escapedPrefix}(\\d+)$`, 'i');
    for (const u of existing) {
        const match = u.usn && u.usn.match(pattern);
        if (match) {
            const num = parseInt(match[1], 10);
            if (!Number.isNaN(num) && num > 0) {
                usedNumbers.add(num);
            }
        }
    }

    let nextNum = 1;
    while (usedNumbers.has(nextNum)) {
        nextNum += 1;
    }

    return `${prefix}${String(nextNum).padStart(3, '0')}`;
}

/**
 * Resolves a student's USN on creation: keeps an explicit full USN or auto-assigns the next 1BM25CS series USN.
 */
async function resolveNewStudentUsn(rawUsn) {
    const trimmed = rawUsn ? rawUsn.trim().toUpperCase() : '';
    if (!trimmed || trimmed === DEFAULT_USN_SERIES_PREFIX) {
        return generateNextSeriesUsn(DEFAULT_USN_SERIES_PREFIX);
    }
    return trimmed;
}

module.exports = {
    DEFAULT_USN_SERIES_PREFIX,
    generateNextSeriesUsn,
    resolveNewStudentUsn,
    ensureDefaultCollegeBucket,
    getCollegeAdminIds,
    executeStudentCollegeTransfer,
    executeWholeCollegeMigration
};
