const blockchainService = require('./utils/blockchainService');
const AcademicRecord = require('./models/AcademicRecord');
const mongoose = require('mongoose');
require('dotenv').config();

async function verifyRecord(recordId) {
    try {
        // Connect to MongoDB
        await mongoose.connect(process.env.MONGODB_URI);
        console.log('✓ Connected to MongoDB');

        // Initialize blockchain
        await blockchainService.initialize();
        await blockchainService.loadContract();
        console.log('✓ Connected to blockchain\n');

        // Get record from MongoDB
        const dbRecord = await AcademicRecord.findById(recordId)
            .populate('userId', 'email')
            .populate('organizationId', 'name code')
            .populate('branchId', 'name code');

        if (!dbRecord) {
            console.log('❌ Record not found in database');
            return;
        }

        console.log('📄 Database Record:');
        console.log('  Student:', dbRecord.userId.email);
        console.log('  Organization:', dbRecord.organizationId.name);
        console.log('  Branch:', dbRecord.branchId.name);
        console.log('  File Hash:', dbRecord.ipfsHash);
        console.log('  Status:', dbRecord.status);
        console.log('  Blockchain TX:', dbRecord.blockchainTxId);
        console.log('');

        // Check if record exists on blockchain
        const exists = await blockchainService.recordExists(recordId);

        if (!exists) {
            console.log('❌ Record NOT found on blockchain');
            console.log('   This record may not have been approved yet.');
            return;
        }

        // Get record from blockchain
        const blockchainRecord = await blockchainService.getRecord(recordId);

        console.log('⛓️  Blockchain Record:');
        console.log('  Record ID:', blockchainRecord.recordId);
        console.log('  Student ID:', blockchainRecord.studentId);
        console.log('  Organization:', blockchainRecord.organizationId);
        console.log('  Branch:', blockchainRecord.branchId);
        console.log('  File Hash:', blockchainRecord.fileHash);
        console.log('  Approved By:', blockchainRecord.approvedBy.length, 'admins');
        console.log('  Timestamp:', new Date(blockchainRecord.timestamp * 1000).toLocaleString());
        console.log('');

        // Verify file hash matches
        if (dbRecord.ipfsHash === blockchainRecord.fileHash) {
            console.log('✅ VERIFICATION SUCCESSFUL!');
            console.log('   File hash matches blockchain record');
            console.log('   This certificate is authentic and tamper-proof');
        } else {
            console.log('⚠️  WARNING: File hash mismatch!');
            console.log('   Database:', dbRecord.ipfsHash);
            console.log('   Blockchain:', blockchainRecord.fileHash);
            console.log('   This record may have been tampered with!');
        }

    } catch (error) {
        console.error('Error:', error.message);
    } finally {
        await mongoose.disconnect();
        process.exit(0);
    }
}

// Get record ID from command line
const recordId = process.argv[2];

if (!recordId) {
    console.log('Usage: node verifyRecord.js <recordId>');
    console.log('Example: node verifyRecord.js 507f1f77bcf86cd799439011');
    process.exit(1);
}

verifyRecord(recordId);
