const mongoose = require('mongoose');

const branchSchema = new mongoose.Schema({
    name: {
        type: String,
        required: [true, 'Please provide branch name'],
        trim: true
    },
    code: {
        type: String,
        required: [true, 'Please provide branch code'],
        uppercase: true,
        trim: true
    },
    organizationId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Organization',
        required: true
    },
    // Array of admin user IDs assigned to this branch
    admins: [{
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User'
    }],
    description: {
        type: String,
        trim: true
    },
    createdAt: {
        type: Date,
        default: Date.now
    }
});

// Compound index to ensure unique branch code within an organization
branchSchema.index({ organizationId: 1, code: 1 }, { unique: true });

module.exports = mongoose.model('Branch', branchSchema);
