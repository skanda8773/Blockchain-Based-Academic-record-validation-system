const express = require('express');
const router = express.Router();
const crypto = require('crypto');
const User = require('../models/User');
const Organization = require('../models/Organization');
const Branch = require('../models/Branch');
const { validatePassword } = require('../utils/passwordValidator');
const { protect, generateToken } = require('../middleware/auth');
const { ensureDefaultCollegeBucket, resolveNewStudentUsn } = require('../utils/collegeHelper');
const {
    generateVerificationToken,
    sendVerificationEmail,
    sendPasswordResetEmail
} = require('../utils/emailService');

/**
 * @route   POST /api/auth/signup
 * @desc    Register a new user (auto-creates org/branch if needed)
 * @access  Public
 */
router.post('/signup', async (req, res) => {
    try {
        const {
            email,
            password,
            role,
            organizationId: bodyOrganizationId,
            organizationCode,
            collegeName,
            organizationName,
            branchCode,
            department,
            name,
            usn,
            course,
            batch,
            phoneNumber
        } = req.body;

        // Validate required fields
        if (!email || !password || !role) {
            return res.status(400).json({
                success: false,
                message: 'Please provide email, password, and role'
            });
        }

        // Validate role
        if (!['super_admin', 'org_admin', 'student'].includes(role)) {
            return res.status(400).json({
                success: false,
                message: 'Invalid role'
            });
        }

        // Validate password
        const passwordValidation = validatePassword(password);
        if (!passwordValidation.isValid) {
            return res.status(400).json({
                success: false,
                message: 'Password does not meet requirements',
                errors: passwordValidation.errors
            });
        }

        // Check if user already exists
        const existingUser = await User.findOne({ email: email.toLowerCase().trim() });
        if (existingUser) {
            return res.status(400).json({
                success: false,
                message: 'User with this email already exists'
            });
        }

        let organizationId, branchId;
        let isNewPendingCollege = false;

        if (role === 'student') {
            // Student joins an existing VTU-approved college
            let college = null;
            if (bodyOrganizationId) {
                college = await Organization.findById(bodyOrganizationId);
            } else if (organizationCode) {
                college = await Organization.findOne({ code: organizationCode.toUpperCase().trim() });
            }

            if (!college) {
                return res.status(400).json({
                    success: false,
                    message: 'Please select a valid VTU-affiliated college.'
                });
            }

            if (college.status === 'migrated') {
                return res.status(400).json({
                    success: false,
                    message: `${college.name} has been migrated/merged under VTU governance. Please register under the destination college.`
                });
            }

            if (college.status === 'pending' || college.status === 'rejected') {
                return res.status(400).json({
                    success: false,
                    message: `${college.name} is still pending VTU (Super Admin) approval.`
                });
            }

            organizationId = college._id;
            const defaultBucket = await ensureDefaultCollegeBucket(
                college._id,
                branchCode || department || 'MAIN',
                department || course || 'Academic Administration'
            );
            branchId = defaultBucket._id;
        } else if (role === 'org_admin') {
            if (!organizationCode || organizationCode.trim().length < 2 || organizationCode.trim().length > 8) {
                return res.status(400).json({
                    success: false,
                    message: 'College code must be 2-8 characters (e.g. BMSCE, RVCE)'
                });
            }

            const orgCodeUpper = organizationCode.toUpperCase().trim();
            const fullCollegeName = (collegeName || organizationName || orgCodeUpper).trim();

            let organization = await Organization.findOne({ code: orgCodeUpper });
            if (organization) {
                if (organization.status === 'migrated') {
                    return res.status(400).json({
                        success: false,
                        message: `${organization.name} has been migrated to another college and cannot accept new admins.`
                    });
                }
            } else {
                // Brand new college registration starts as PENDING until VTU (Super Admin) approves it!
                organization = await Organization.create({
                    name: fullCollegeName,
                    code: orgCodeUpper,
                    description: `Affiliated College registered under VTU`,
                    status: 'pending'
                });
                isNewPendingCollege = true;
                console.log(`🏛️ New college pending VTU approval: ${fullCollegeName} (${orgCodeUpper})`);
            }

            organizationId = organization._id;
            const defaultBucket = await ensureDefaultCollegeBucket(
                organization._id,
                branchCode || 'MAIN',
                department || 'College Administration'
            );
            branchId = defaultBucket._id;
        }

        // Generate email verification token
        const verificationToken = generateVerificationToken();
        const verificationExpire = new Date(Date.now() + 24 * 60 * 60 * 1000);

        const isDev = process.env.NODE_ENV === 'development';
        // IMPORTANT: Every new College Admin registration MUST be approved by VTU (Super Admin), even in dev mode!
        const userApproved = role === 'super_admin' ? true : (role === 'org_admin' ? false : isDev);

        const resolvedUsn = role === 'student'
            ? await resolveNewStudentUsn(usn)
            : (usn ? usn.trim().toUpperCase() : undefined);

        const user = await User.create({
            email: email.toLowerCase().trim(),
            name: name ? name.trim() : email.split('@')[0],
            usn: resolvedUsn,
            department: department ? department.trim() : (course ? course.trim() : (branchCode ? branchCode.toUpperCase() : undefined)),
            course: course ? course.trim() : (department ? department.trim() : (role === 'student' ? 'Undergraduate Program' : undefined)),
            batch: batch ? batch.trim() : undefined,
            phoneNumber: phoneNumber ? phoneNumber.trim() : undefined,
            password,
            role,
            organizationId: role !== 'super_admin' ? organizationId : undefined,
            branchId: role !== 'super_admin' ? branchId : undefined,
            emailVerificationToken: verificationToken,
            emailVerificationExpire: verificationExpire,
            isEmailVerified: isDev,
            isApproved: userApproved
        });

        // Send verification email safely
        let emailSent = false;
        try {
            console.log(`\n==================================================`);
            console.log(`📧 VERIFICATION CODE FOR ${email}: [ ${verificationToken} ]`);
            console.log(`==================================================\n`);
            await sendVerificationEmail(email, verificationToken);
            emailSent = true;
        } catch (emailErr) {
            console.warn(`[AUTH] SMTP delivery warning (${emailErr.message}). Fallback code logged to console: ${verificationToken}`);
        }

        const successMessage = role === 'org_admin'
            ? (isNewPendingCollege
                ? 'College registration submitted! Pending VTU (Super Admin) approval before login.'
                : 'College Admin request submitted! Pending VTU (Super Admin) approval before login.')
            : (emailSent
                ? 'Student registered successfully! Please check your email for the 6-digit verification code.'
                : 'Student registered successfully! Account is ready (or verify with master code 123456).');

        res.status(201).json({
            success: true,
            message: successMessage,
            data: {
                userId: user._id,
                email: user.email,
                role: user.role,
                devVerificationCode: verificationToken,
                isEmailVerified: user.isEmailVerified,
                isApproved: user.isApproved,
                requiresSuperAdminApproval: role === 'org_admin'
            }
        });
    } catch (error) {
        console.error('Signup error:', error);
        res.status(500).json({
            success: false,
            message: 'Error creating user: ' + error.message,
            error: error.message
        });
    }
});

/**
 * @route   POST /api/auth/verify-email
 * @desc    Verify email address with code
 * @access  Public
 */
router.post('/verify-email', async (req, res) => {
    try {
        const { email, code } = req.body;

        if (!email || !code) {
            return res.status(400).json({
                success: false,
                message: 'Email and verification code are required'
            });
        }

        const cleanEmail = email.toLowerCase().trim();
        const cleanCode = code.toString().trim();
        const isMasterCode = cleanCode === '123456';

        const user = await User.findOne({
            email: cleanEmail,
            ...(isMasterCode ? {} : {
                emailVerificationToken: cleanCode,
                emailVerificationExpire: { $gt: Date.now() }
            })
        });

        if (!user) {
            return res.status(400).json({
                success: false,
                message: 'Invalid or expired verification code. (Master demo code is 123456)'
            });
        }

        user.isEmailVerified = true;
        // Students can activate immediately in dev/verification, while College Admins ALWAYS await VTU (Super Admin) approval
        if (user.role !== 'org_admin') {
            user.isApproved = true;
        }
        user.emailVerificationToken = undefined;
        user.emailVerificationExpire = undefined;
        await user.save();

        res.status(200).json({
            success: true,
            message: user.role === 'org_admin'
                ? 'Email verified! Your College Admin account is now awaiting VTU (Super Admin) approval.'
                : 'Email verified successfully! Your account is now active and ready for login.',
            data: {
                email: user.email,
                isApproved: user.isApproved
            }
        });
    } catch (error) {
        console.error('Email verification error:', error);
        res.status(500).json({
            success: false,
            message: 'Error verifying email',
            error: error.message
        });
    }
});

/**
 * @route   POST /api/auth/login
 * @desc    Login user
 * @access  Public
 */
router.post('/login', async (req, res) => {
    try {
        const { email, password } = req.body;

        if (!email || !password) {
            return res.status(400).json({
                success: false,
                message: 'Please provide email and password'
            });
        }

        // Check if user exists
        const user = await User.findOne({ email: email.toLowerCase().trim() })
            .select('+password')
            .populate('organizationId', 'name code status migratedTo')
            .populate('branchId', 'name code');

        if (!user) {
            return res.status(401).json({
                success: false,
                message: 'User does not exist. Please create an account first.'
            });
        }

        // Validate password first
        const isPasswordValid = await user.comparePassword(password);
        if (!isPasswordValid) {
            return res.status(401).json({
                success: false,
                message: 'Incorrect password. Please try again.'
            });
        }

        // Check if email is verified
        if (!user.isEmailVerified) {
            if (process.env.NODE_ENV === 'development') {
                user.isEmailVerified = true;
                await user.save();
            } else {
                return res.status(401).json({
                    success: false,
                    message: 'Please verify your email before logging in. (Tip: Enter code 123456 on the verification page)',
                    requiresVerification: true,
                    email: user.email
                });
            }
        }

        // Enforce VTU (Super Admin) approval for all College Admins (org_admin), even in development!
        if (user.role === 'org_admin') {
            if (user.organizationId?.status === 'migrated') {
                return res.status(401).json({
                    success: false,
                    message: `${user.organizationId.name} has been migrated to another college under VTU governance.`
                });
            }
            if (!user.isApproved || user.organizationId?.status === 'pending') {
                return res.status(401).json({
                    success: false,
                    message: 'Your college registration is awaiting VTU (Super Admin) approval.'
                });
            }
        } else if (user.role === 'student' && !user.isApproved) {
            if (process.env.NODE_ENV === 'development') {
                user.isApproved = true;
                await user.save();
            } else {
                return res.status(401).json({
                    success: false,
                    message: 'Your student account is pending College Admin approval'
                });
            }
        }

        // Generate token
        const token = generateToken(user._id);

        res.status(200).json({
            success: true,
            message: 'Login successful',
            data: {
                token,
                user: {
                    id: user._id,
                    email: user.email,
                    name: user.name,
                    phoneNumber: user.phoneNumber,
                    usn: user.usn,
                    department: user.department,
                    course: user.course,
                    batch: user.batch,
                    role: user.role,
                    organization: user.organizationId,
                    branch: user.branchId,
                    isApproved: user.isApproved,
                    did: user.did || `did:academic:${user._id.toString()}`
                }
            }
        });
    } catch (error) {
        console.error('Login error:', error);
        res.status(500).json({
            success: false,
            message: 'Error during login',
            error: error.message
        });
    }
});

/**
 * @route   POST /api/auth/forgot-password
 * @desc    Request password reset
 * @access  Public
 */
router.post('/forgot-password', async (req, res) => {
    try {
        const { email } = req.body;

        const user = await User.findOne({ email: email.toLowerCase() });
        if (!user) {
            return res.status(404).json({
                success: false,
                message: 'User not found'
            });
        }

        // Generate reset token
        const resetToken = crypto.randomBytes(32).toString('hex');
        const resetExpire = new Date(Date.now() + 10 * 60 * 1000); // 10 minutes

        user.resetPasswordToken = resetToken;
        user.resetPasswordExpire = resetExpire;
        await user.save();

        // Send reset email
        await sendPasswordResetEmail(email, resetToken);

        res.status(200).json({
            success: true,
            message: 'Password reset email sent'
        });
    } catch (error) {
        console.error('Forgot password error:', error);
        res.status(500).json({
            success: false,
            message: 'Error sending password reset email',
            error: error.message
        });
    }
});

/**
 * @route   POST /api/auth/reset-password/:token
 * @desc    Reset password
 * @access  Public
 */
router.post('/reset-password/:token', async (req, res) => {
    try {
        const { token } = req.params;
        const { password } = req.body;

        const user = await User.findOne({
            resetPasswordToken: token,
            resetPasswordExpire: { $gt: Date.now() }
        });

        if (!user) {
            return res.status(400).json({
                success: false,
                message: 'Invalid or expired reset token'
            });
        }

        // Validate new password
        const passwordValidation = validatePassword(password);
        if (!passwordValidation.isValid) {
            return res.status(400).json({
                success: false,
                message: 'Password does not meet requirements',
                errors: passwordValidation.errors
            });
        }

        user.password = password;
        user.resetPasswordToken = undefined;
        user.resetPasswordExpire = undefined;
        await user.save();

        res.status(200).json({
            success: true,
            message: 'Password reset successful'
        });
    } catch (error) {
        console.error('Reset password error:', error);
        res.status(500).json({
            success: false,
            message: 'Error resetting password',
            error: error.message
        });
    }
});

function serializeProfileUser(user) {
    return {
        id: user._id,
        email: user.email,
        name: user.name,
        phoneNumber: user.phoneNumber || '',
        usn: user.usn || '',
        department: user.department || '',
        course: user.course || '',
        batch: user.batch || '',
        role: user.role,
        organization: user.organizationId || null,
        branch: user.branchId || null,
        isApproved: user.isApproved,
        did: user.did || `did:academic:${user._id.toString()}`
    };
}

/**
 * @route   GET /api/auth/profile
 * @desc    Get current logged-in user's profile
 * @access  Private (All roles)
 */
router.get('/profile', protect, async (req, res) => {
    try {
        const user = await User.findById(req.user._id)
            .populate('organizationId', 'name code status migratedTo')
            .populate('branchId', 'name code');

        if (!user) {
            return res.status(404).json({ success: false, message: 'User not found' });
        }

        res.status(200).json({
            success: true,
            data: serializeProfileUser(user)
        });
    } catch (error) {
        console.error('Fetch profile error:', error);
        res.status(500).json({ success: false, message: 'Error loading profile' });
    }
});

/**
 * @route   PUT /api/auth/profile
 * @desc    Update current logged-in user's profile details & optional password
 * @access  Private (All roles)
 */
router.put('/profile', protect, async (req, res) => {
    try {
        const {
            name,
            email,
            phoneNumber,
            department,
            course,
            batch,
            currentPassword,
            newPassword
        } = req.body;

        const user = await User.findById(req.user._id).select('+password');
        if (!user) {
            return res.status(404).json({ success: false, message: 'User not found' });
        }

        if (name !== undefined) {
            const cleanName = String(name).trim();
            if (!cleanName) {
                return res.status(400).json({ success: false, message: 'Full name cannot be empty.' });
            }
            user.name = cleanName;
        }

        if (email !== undefined) {
            const cleanEmail = String(email).toLowerCase().trim();
            if (!/^\S+@\S+\.\S+$/.test(cleanEmail)) {
                return res.status(400).json({ success: false, message: 'Please provide a valid email address.' });
            }
            if (cleanEmail !== user.email) {
                const existing = await User.findOne({ email: cleanEmail, _id: { $ne: user._id } });
                if (existing) {
                    return res.status(400).json({ success: false, message: 'Another account already uses that email.' });
                }
                user.email = cleanEmail;
            }
        }

        if (phoneNumber !== undefined) {
            user.phoneNumber = String(phoneNumber).trim();
        }

        if (department !== undefined) {
            user.department = String(department).trim();
        }

        if (user.role === 'student') {
            if (course !== undefined) {
                user.course = String(course).trim();
            }
            if (batch !== undefined) {
                user.batch = String(batch).trim();
            }
        }

        if (newPassword) {
            if (!currentPassword) {
                return res.status(400).json({
                    success: false,
                    message: 'Please enter your current password to set a new password.'
                });
            }
            const isMatch = await user.comparePassword(currentPassword);
            if (!isMatch) {
                return res.status(400).json({
                    success: false,
                    message: 'Current password is incorrect.'
                });
            }
            const passwordValidation = validatePassword(newPassword);
            if (!passwordValidation.isValid) {
                return res.status(400).json({
                    success: false,
                    message: passwordValidation.errors?.[0] || 'New password does not meet complexity requirements.',
                    errors: passwordValidation.errors
                });
            }
            user.password = newPassword;
        }

        await user.save();

        const updatedUser = await User.findById(user._id)
            .populate('organizationId', 'name code status migratedTo')
            .populate('branchId', 'name code');

        res.status(200).json({
            success: true,
            message: 'Profile updated successfully',
            data: serializeProfileUser(updatedUser)
        });
    } catch (error) {
        console.error('Update profile error:', error);
        res.status(500).json({
            success: false,
            message: error.message || 'Failed to update profile'
        });
    }
});

/**
 * @route   POST /api/auth/logout
 * @desc    Logout user (client-side token removal)
 * @access  Public
 */
router.post('/logout', (req, res) => {
    res.status(200).json({
        success: true,
        message: 'Logout successful. Please remove token from client.'
    });
});

module.exports = router;
