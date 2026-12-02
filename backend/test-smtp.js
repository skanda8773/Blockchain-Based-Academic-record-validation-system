require('dotenv').config();
const nodemailer = require('nodemailer');

const transporter = nodemailer.createTransport({
    host: process.env.EMAIL_HOST,
    port: Number(process.env.EMAIL_PORT),
    secure: false,
    auth: {
        user: process.env.EMAIL_USER,
        pass: process.env.EMAIL_PASSWORD
    },
    connectionTimeout: 15000,
    greetingTimeout: 15000,
    socketTimeout: 20000
});

async function testSMTP() {
    try {
        console.log("Testing SMTP connection...");

        await transporter.verify();

        console.log("SMTP connection successful!");

        const info = await transporter.sendMail({
            from: process.env.EMAIL_FROM,
            to: process.env.EMAIL_USER,
            subject: "Student Records System - SMTP Test",
            text: "Your Gmail SMTP configuration is working successfully."
        });

        console.log("Test email accepted by SMTP.");
        console.log("Message ID:", info.messageId);
        console.log("Accepted:", info.accepted);
        console.log("Rejected:", info.rejected);
        console.log("Response:", info.response);

    } catch (error) {
        console.error("SMTP TEST FAILED");
        console.error("Error code:", error.code);
        console.error("Error message:", error.message);
        console.error("Response:", error.response);
    } finally {
        transporter.close();
    }
}

testSMTP();