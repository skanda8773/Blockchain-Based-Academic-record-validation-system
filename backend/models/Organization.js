const mongoose = require('mongoose');

const organizationSchema = new mongoose.Schema({
    name: {
        type: String,
        required: [true, 'Please provide college/organization name'],
        unique: true,
        trim: true
    },
    code: {
        type: String,
        required: [true, 'Please provide college/organization code'],
        unique: true,
        uppercase: true,
        trim: true
    },
    description: {
        type: String,
        trim: true
    },
    status: {
        type: String,
        enum: ['pending', 'active', 'migrated', 'rejected'],
        default: 'active'
    },
    migratedTo: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Organization'
    },
    migratedAt: {
        type: Date
    },
    migrationReason: {
        type: String,
        trim: true
    },
    approvedBy: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User'
    },
    approvedAt: {
        type: Date
    },
    createdAt: {
        type: Date,
        default: Date.now
    }
});

module.exports = mongoose.model('Organization', organizationSchema);
