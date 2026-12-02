const mongoose = require('mongoose');

const auditEventSchema = new mongoose.Schema({
    recordId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'AcademicRecord',
        required: true,
        index: true
    },
    actorId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User'
    },
    eventType: {
        type: String,
        enum: [
            'certificate_uploaded',
            'admin_approved',
            'admin_rejected',
            'certificate_registered',
            'access_granted',
            'access_revoked',
            'certificate_verified',
            'certificate_revoked',
            'student_transferred_college',
            'college_migrated'
        ],
        required: true
    },
    metadata: {
        type: mongoose.Schema.Types.Mixed,
        default: {}
    },
    createdAt: {
        type: Date,
        default: Date.now,
        index: true
    }
});

module.exports = mongoose.model('AuditEvent', auditEventSchema);
