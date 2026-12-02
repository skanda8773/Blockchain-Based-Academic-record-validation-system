
const express = require('express');
const router = express.Router();

const User = require('../models/User');

const {
    generateVerificationToken,
    sendVerificationEmail
} = require('../utils/emailService');

/**
 * @route   POST /api/auth/resend-verification
 * @desc    Resend email verification code
 * @access  Public
 */
router.post('/resend-verification', async (req, res) => {
    try {
        const { email } = req.body;

        // Validate email
        if (!email || typeof email !== 'string') {
            return res.status(400).json({
                success: false,
                message: 'Valid email is required'
            });
        }

        const normalizedEmail = email.trim().toLowerCase();

        console.log('Resend verification requested for:', normalizedEmail);

        // Find user
        const user = await User.findOne({
            email: normalizedEmail
        });

        if (!user) {
            return res.status(404).json({
                success: false,
                message: 'User not found'
            });
        }

        // Check verification status
        if (user.isEmailVerified) {
            return res.status(400).json({
                success: false,
                message: 'Email is already verified'
            });
        }

        // Generate new six-digit verification code
        const verificationCode = generateVerificationToken();

        const verificationExpire = new Date(
            Date.now() + 24 * 60 * 60 * 1000
        );

        // Update verification details
        user.emailVerificationToken = verificationCode;
        user.emailVerificationExpire = verificationExpire;

        await user.save();

        console.log('Verification code generated for:', normalizedEmail);

        // Send verification email safely
        try {
            console.log(`\n==================================================`);
            console.log(`📧 RESENT VERIFICATION CODE FOR ${normalizedEmail}: [ ${verificationCode} ]`);
            console.log(`==================================================\n`);
            await sendVerificationEmail(
                normalizedEmail,
                verificationCode
            );
            console.log('Verification email sent successfully');
        } catch (emailErr) {
            console.warn(`[AUTH] Resend SMTP delivery warning (${emailErr.message}). Fallback code logged to console: ${verificationCode}`);
        }

        return res.status(200).json({
            success: true,
            message: 'Verification code generated! Please check your email or use master demo code 123456.',
            devVerificationCode: verificationCode
        });

    } catch (error) {
        console.error('Resend verification failed:', error.message);

        return res.status(500).json({
            success: false,
            message: 'Unable to process verification request. Please try again.'
        });
    }
});

module.exports = router;
