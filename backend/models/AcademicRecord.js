const mongoose = require('mongoose');

const academicRecordSchema = new mongoose.Schema({
    studentId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
        required: true
    },
    organizationId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Organization'
    },
    issuingOrganizationId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Organization'
    },
    issuingOrganizationName: {
        type: String,
        trim: true
    },
    issuingDepartment: {
        type: String,
        trim: true
    },
    title: {
        type: String,
        required: [true, 'Please provide record title'],
        trim: true
    },
    credentialType: {
        type: String,
        enum: ['degree', 'transcript', 'provisional', 'extracurricular'],
        default: 'degree'
    },
    usn: {
        type: String,
        trim: true,
        uppercase: true
    },
    cgpa: {
        type: String,
        trim: true
    },
    gradeClass: {
        type: String,
        trim: true
    },
    convocationBatch: {
        type: String,
        trim: true
    },
    semester: {
        type: String,
        trim: true
    },
    isSoulbound: {
        type: Boolean,
        default: true
    },
    expiryDate: {
        type: Date
    },
    description: {
        type: String,
        trim: true
    },
    fileHash: {
        type: String,
        required: true
    },
    ipfsCid: {
        type: String,
        required: false // Will be null until approved
    },
    tempFilePath: {
        type: String,
        required: false // Stores local file path until approved
    },
    fileName: {
        type: String,
        required: true
    },
    fileType: {
        type: String,
        required: true
    },
    status: {
        type: String,
        enum: ['pending', 'approved', 'rejected', 'revoked'],
        default: 'pending'
    },
    revocationReason: {
        type: String,
        trim: true
    },
    revokedAt: Date,
    revokedBy: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User'
    },
    did: {
        type: String,
        trim: true
    },
    // Approval tracking for sloppy quorum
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
    // Blockchain transaction details
    blockchainTxId: {
        type: String
    },
    blockchainTimestamp: {
        type: Date
    },
    // Read-only access permissions
    readAccess: [{
        adminId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'User'
        },
        grantedAt: {
            type: Date,
            default: Date.now
        }
    }],
    createdAt: {
        type: Date,
        default: Date.now
    },
    updatedAt: {
        type: Date,
        default: Date.now
    }
});

// Update timestamp on save
academicRecordSchema.pre('save', function (next) {
    this.updatedAt = Date.now();
    next();
});

module.exports = mongoose.model('AcademicRecord', academicRecordSchema);
