const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');

const userSchema = new mongoose.Schema({
    email: {
        type: String,
        required: [true, 'Please provide an email'],
        unique: true,
        lowercase: true,
        match: [/^\S+@\S+\.\S+$/, 'Please provide a valid email']
    },
    name: {
        type: String,
        trim: true
    },
    usn: {
        type: String,
        trim: true,
        uppercase: true
    },
    course: {
        type: String,
        trim: true
    },
    department: {
        type: String,
        trim: true
    },
    batch: {
        type: String,
        trim: true
    },
    phoneNumber: {
        type: String,
        trim: true
    },
    previousUsns: [{
        usn: String,
        organizationName: String,
        transferredAt: {
            type: Date,
            default: Date.now
        }
    }],
    migratedFromOrganizationId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Organization'
    },
    migrationHistory: [{
        fromOrganizationId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'Organization'
        },
        fromOrganizationName: String,
        toOrganizationId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'Organization'
        },
        toOrganizationName: String,
        transferCategory: String,
        migratedAt: {
            type: Date,
            default: Date.now
        }
    }],
    password: {
        type: String,
        required: [true, 'Please provide a password'],
        minlength: 8,
        select: false
    },
    role: {
        type: String,
        enum: ['super_admin', 'org_admin', 'student'],
        required: true
    },
    organizationId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Organization',
        required: function () {
            return this.role !== 'super_admin';
        }
    },
    branchId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Branch',
        required: function () {
            return this.role !== 'super_admin';
        }
    },
    did: {
        type: String,
        unique: true,
        sparse: true,
        trim: true
    },
    didPublicKey: {
        type: String,
        trim: true
    },
    isEmailVerified: {
        type: Boolean,
        default: false
    },
    emailVerificationToken: String,
    emailVerificationExpire: Date,
    isApproved: {
        type: Boolean,
        default: function () {
            // Super admin is auto-approved, others need approval
            return this.role === 'super_admin';
        }
    },
    approvedBy: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User'
    },
    resetPasswordToken: String,
    resetPasswordExpire: Date,
    createdAt: {
        type: Date,
        default: Date.now
    }
});

// Hash password before saving and ensure student DID exists
userSchema.pre('save', async function (next) {
    if (this.role === 'student' && !this.did) {
        this.did = `did:academic:${this._id.toString()}`;
    }
    if (!this.isModified('password')) {
        return next();
    }
    const salt = await bcrypt.genSalt(10);
    this.password = await bcrypt.hash(this.password, salt);
    next();
});

// Compare password method
userSchema.methods.comparePassword = async function (enteredPassword) {
    return await bcrypt.compare(enteredPassword, this.password);
};

module.exports = mongoose.model('User', userSchema);
