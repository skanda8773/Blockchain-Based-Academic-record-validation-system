
const nodemailer = require('nodemailer');
const crypto = require('crypto');

// Create reusable Gmail SMTP transporter
const transporter = nodemailer.createTransport({
  host: process.env.EMAIL_HOST || 'smtp.gmail.com',
  port: Number(process.env.EMAIL_PORT) || 587,
  secure: Number(process.env.EMAIL_PORT) === 465,
  auth: {
    user: process.env.EMAIL_USER,
    pass: process.env.EMAIL_PASSWORD
  },
  connectionTimeout: 15000,
  greetingTimeout: 15000,
  socketTimeout: 20000
});

/**
 * Generate email verification code (6 digits)
 */
const generateVerificationToken = () => {
  return crypto.randomInt(100000, 1000000).toString();
};

/**
 * Send email verification
 */
const sendVerificationEmail = async (email, code) => {
  if (!process.env.EMAIL_USER || !process.env.EMAIL_PASSWORD) {
    throw new Error('Email credentials are not configured in .env');
  }

  const mailOptions = {
    from: process.env.EMAIL_FROM,
    to: email,
    subject: 'Email Verification Code - Student Records System',
    html: `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px;">
        <h2 style="color: #333; text-align: center;">Verify Your Email Address</h2>

        <p>Thank you for registering with the Student Records System.</p>

        <p>Please use the verification code below to verify your email address:</p>

        <div style="text-align: center; margin: 30px 0;">
          <div style="background-color: #f5f5f5; border: 2px dashed #6366f1;
                      padding: 20px; border-radius: 10px; display: inline-block;">

            <p style="margin: 0; color: #666; font-size: 14px;">
              Your Verification Code
            </p>

            <h1 style="margin: 10px 0; color: #6366f1; font-size: 48px;
                       letter-spacing: 8px; font-family: 'Courier New', monospace;">
              ${code}
            </h1>
          </div>
        </div>

        <p style="text-align: center; color: #666;">
          Enter this code on the verification page to complete your registration.
        </p>

        <p style="color: #999; font-size: 12px; margin-top: 30px; text-align: center;">
          This code will expire in 24 hours. If you didn't create an account,
          please ignore this email.
        </p>
      </div>
    `
  };

  try {
    console.log('Sending verification email to:', email);

    const info = await transporter.sendMail(mailOptions);

    console.log('Verification email accepted by SMTP');
    console.log('Message ID:', info.messageId);
    console.log('Accepted:', info.accepted);
    console.log('Rejected:', info.rejected);
    console.log('SMTP Response:', info.response);

    if (!info.accepted || !info.accepted.includes(email)) {
      throw new Error('SMTP did not accept the recipient email address');
    }

    return info;

  } catch (error) {
    console.error('Verification email failed');
    console.error('Error code:', error.code);
    console.error('Error message:', error.message);
    console.error('SMTP response:', error.response);

    throw error;
  }
};

/**
 * Send password reset email
 */
const sendPasswordResetEmail = async (email, token) => {
  if (!process.env.EMAIL_USER || !process.env.EMAIL_PASSWORD) {
    throw new Error('Email credentials are not configured in .env');
  }

  const resetUrl = `${process.env.FRONTEND_URL}/reset-password/${token}`;

  const mailOptions = {
    from: process.env.EMAIL_FROM,
    to: email,
    subject: 'Password Reset Request - Student Records System',
    html: `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
        <h2 style="color: #333;">Reset Your Password</h2>

        <p>You requested to reset your password for the Student Records System.</p>

        <p>Please click the button below to reset your password:</p>

        <div style="text-align: center; margin: 30px 0;">
          <a href="${resetUrl}"
             style="background-color: #2196F3; color: white; padding: 12px 30px;
                    text-decoration: none; border-radius: 5px; display: inline-block;">
            Reset Password
          </a>
        </div>

        <p>Or copy and paste this link in your browser:</p>

        <p style="color: #666; word-break: break-all;">${resetUrl}</p>

        <p style="color: #999; font-size: 12px; margin-top: 30px;">
          This link will expire in 10 minutes. If you didn't request a password reset,
          please ignore this email.
        </p>
      </div>
    `
  };

  try {
    const info = await transporter.sendMail(mailOptions);

    console.log('Password reset email accepted by SMTP');
    console.log('Message ID:', info.messageId);
    console.log('Accepted:', info.accepted);
    console.log('Rejected:', info.rejected);

    return info;

  } catch (error) {
    console.error('Password reset email failed:', error.message);
    throw error;
  }
};

/**
 * Send approval or rejection notification email
 */
const sendApprovalEmail = async (email, role, approved) => {
  const status = approved ? 'Approved' : 'Rejected';
  const color = approved ? '#4CAF50' : '#f44336';

  const mailOptions = {
    from: process.env.EMAIL_FROM,
    to: email,
    subject: `Account ${status} - Student Records System`,
    html: `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">

        <h2 style="color: ${color};">Account ${status}</h2>

        <p>
          Your ${role} account has been ${approved ? 'approved' : 'rejected'}.
        </p>

        ${approved ? `
          <p>You can now log in to the system:</p>

          <div style="text-align: center; margin: 30px 0;">
            <a href="${process.env.FRONTEND_URL}/login"
               style="background-color: ${color}; color: white; padding: 12px 30px;
                      text-decoration: none; border-radius: 5px; display: inline-block;">
              Login Now
            </a>
          </div>
        ` : `
          <p>Please contact the administrator for more information.</p>
        `}

      </div>
    `
  };

  try {
    const info = await transporter.sendMail(mailOptions);

    console.log(`Account ${status} email accepted by SMTP`);
    console.log('Recipient:', email);
    console.log('Message ID:', info.messageId);

    return info;

  } catch (error) {
    console.error(`Account ${status} email failed:`, error.message);
    throw error;
  }
};

module.exports = {
  generateVerificationToken,
  sendVerificationEmail,
  sendPasswordResetEmail,
  sendApprovalEmail
};
