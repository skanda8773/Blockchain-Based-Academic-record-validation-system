const mongoose = require('mongoose');

const migrationRequestSchema = new mongoose.Schema({
    userId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
        required: true
    },
    userRole: {
        type: String,
        enum: ['org_admin', 'student'],
        required: true
    },
    migrationType: {
        type: String,
        enum: ['student', 'org_admin', 'college_merger'],
        default: 'student'
    },
    transferCategory: {
        type: String,
        enum: ['mid_degree', 'higher_studies', 'admin_relocation', 'college_merger'],
        default: 'mid_degree'
    },
    // Optional new USN / department if student moves to another college
    newUsn: {
        type: String,
        trim: true,
        uppercase: true
    },
    newDepartment: {
        type: String,
        trim: true
    },
    // For college merger: whether source college admins should be transferred into target college
    migrateAdmins: {
        type: Boolean,
        default: false
    },
    // Source (current) college and optional department bucket
    sourceOrganizationId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Organization',
        required: true
    },
    sourceBranchId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Branch'
    },
    // Destination (new) college and optional department bucket
    destinationOrganizationId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Organization',
        required: true
    },
    destinationBranchId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Branch'
    },
    reason: {
        type: String,
        required: [true, 'Please provide reason for migration'],
        trim: true
    },
    status: {
        type: String,
        enum: ['pending', 'approved', 'rejected'],
        default: 'pending'
    },
    rejectionReason: {
        type: String,
        trim: true
    },
    migrationSummary: {
        studentsShifted: Number,
        recordsShifted: Number,
        adminsHandled: Number,
        notes: String
    },
    // Approval tracking for destination college quorum or VTU review
    approvals: [{
        adminId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'User',
            required: true
        },
        status: {
            type: String,
            enum: ['approved', 'rejected'],
            required: true
        },
        timestamp: {
            type: Date,
            default: Date.now
        },
        comments: String
    }],
    totalAdmins: {
        type: Number,
        required: true
    },
    requiredApprovals: {
        type: Number,
        required: true
    },
    processedAt: {
        type: Date
    },
    createdAt: {
        type: Date,
        default: Date.now
    }
});

module.exports = mongoose.model('MigrationRequest', migrationRequestSchema);
