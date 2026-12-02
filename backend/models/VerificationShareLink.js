const mongoose = require('mongoose');

const verificationShareLinkSchema = new mongoose.Schema({
    token: {
        type: String,
        required: true,
        unique: true,
        index: true
    },
    studentId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
        required: true,
        index: true
    },
    shareType: {
        type: String,
        enum: ['did', 'record'],
        default: 'did'
    },
    recordId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'AcademicRecord',
        default: null
    },
    label: {
        type: String,
        trim: true,
        maxlength: 120,
        default: ''
    },
    durationMinutes: {
        type: Number,
        required: true,
        min: 1,
        max: 43200, // up to 30 days
        default: 1440 // 24 hours default
    },
    expiresAt: {
        type: Date,
        required: true,
        index: true
    },
    firstOpenedAt: {
        type: Date,
        default: null
    },
    lastOpenedAt: {
        type: Date,
        default: null
    },
    openCount: {
        type: Number,
        default: 0
    },
    revoked: {
        type: Boolean,
        default: false
    },
    revokedAt: {
        type: Date,
        default: null
    }
}, {
    timestamps: true
});

module.exports = mongoose.model('VerificationShareLink', verificationShareLinkSchema);
