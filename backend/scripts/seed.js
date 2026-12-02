require('dotenv').config();
const mongoose = require('mongoose');
const User = require('../models/User');
const Organization = require('../models/Organization');
const Branch = require('../models/Branch');

const connectDB = async () => {
    try {
        await mongoose.connect(process.env.MONGODB_URI, {
            useNewUrlParser: true,
            useUnifiedTopology: true,
        });
        console.log('MongoDB Connected');
    } catch (error) {
        console.error('Error:', error.message);
        process.exit(1);
    }
};

const seedDatabase = async () => {
    try {
        await connectDB();

        console.log('Starting database seed...\n');

        // Clear existing data (optional - comment out if you want to preserve data)
        // await User.deleteMany({});
        // await Organization.deleteMany({});
        // await Branch.deleteMany({});
        // console.log('Cleared existing data\n');

        // Create Super Admin
        const existingSuperAdmin = await User.findOne({ role: 'super_admin' });
        if (!existingSuperAdmin) {
            const superAdmin = await User.create({
                email: process.env.SUPER_ADMIN_EMAIL || 'admin@example.com',
                password: process.env.SUPER_ADMIN_PASSWORD || 'Admin@123',
                role: 'super_admin',
                isEmailVerified: true,
                isApproved: true
            });
            console.log('✓ Super Admin created:', superAdmin.email);
        } else {
            console.log('✓ Super Admin already exists:', existingSuperAdmin.email);
        }

        // Create sample organizations
        const org1 = await Organization.findOneAndUpdate(
            { code: 'UNIV1' },
            {
                name: 'University One',
                code: 'UNIV1',
                description: 'First sample university'
            },
            { upsert: true, new: true }
        );
        console.log('✓ Organization created:', org1.name);

        const org2 = await Organization.findOneAndUpdate(
            { code: 'UNIV2' },
            {
                name: 'University Two',
                code: 'UNIV2',
                description: 'Second sample university'
            },
            { upsert: true, new: true }
        );
        console.log('✓ Organization created:', org2.name);

        // Create sample branches for org1
        const cseBranch = await Branch.findOneAndUpdate(
            { organizationId: org1._id, code: 'CSE' },
            {
                name: 'Computer Science Engineering',
                code: 'CSE',
                organizationId: org1._id,
                description: 'Computer Science and Engineering Department',
                admins: []
            },
            { upsert: true, new: true }
        );
        console.log('✓ Branch created:', cseBranch.name, 'in', org1.name);

        const eceBranch = await Branch.findOneAndUpdate(
            { organizationId: org1._id, code: 'ECE' },
            {
                name: 'Electronics and Communication Engineering',
                code: 'ECE',
                organizationId: org1._id,
                description: 'Electronics and Communication Engineering Department',
                admins: []
            },
            { upsert: true, new: true }
        );
        console.log('✓ Branch created:', eceBranch.name, 'in', org1.name);

        // Create sample branches for org2
        const cseBranch2 = await Branch.findOneAndUpdate(
            { organizationId: org2._id, code: 'CSE' },
            {
                name: 'Computer Science Engineering',
                code: 'CSE',
                organizationId: org2._id,
                description: 'Computer Science and Engineering Department',
                admins: []
            },
            { upsert: true, new: true }
        );
        console.log('✓ Branch created:', cseBranch2.name, 'in', org2.name);

        console.log('\n✓ Database seeding completed successfully!\n');
        console.log('Super Admin Credentials:');
        console.log('Email:', process.env.SUPER_ADMIN_EMAIL || 'admin@example.com');
        console.log('Password:', process.env.SUPER_ADMIN_PASSWORD || 'Admin@123');
        console.log('\nYou can now start the server and login as super admin.\n');

        process.exit(0);
    } catch (error) {
        console.error('Seed error:', error);
        process.exit(1);
    }
};

seedDatabase();
