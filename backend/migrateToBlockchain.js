const mongoose = require('mongoose');
const blockchainService = require('./utils/blockchainService');
const AcademicRecord = require('./models/AcademicRecord');
const User = require('./models/User');
const Organization = require('./models/Organization');
const Branch = require('./models/Branch');
require('dotenv').config();

async function migrateExistingRecords() {
    try {
        console.log('🔄 Starting blockchain migration...\n');

        // Connect to MongoDB
        await mongoose.connect(process.env.MONGODB_URI);
        console.log('✓ Connected to MongoDB');

        // Initialize blockchain
        await blockchainService.initialize();
        await blockchainService.loadContract();
        console.log('✓ Connected to blockchain\n');

        // Find all approved records without blockchain transaction
        const approvedRecords = await AcademicRecord.find({
            status: 'approved',
            $or: [
                { blockchainTxId: { $exists: false } },
                { blockchainTxId: null },
                { blockchainTxId: /^tx_/ }, // Fake transaction IDs
                { blockchainTxId: /^queued_/ } // Queued transaction IDs
            ]
        }).populate('studentId');

        console.log(`📊 Found ${approvedRecords.length} approved records to migrate\n`);

        if (approvedRecords.length === 0) {
            console.log('✅ No records to migrate. All approved records are already on blockchain!');
            return;
        }

        let successCount = 0;
        let failCount = 0;

        // Migrate each record
        for (let i = 0; i < approvedRecords.length; i++) {
            const record = approvedRecords[i];

            try {
                console.log(`[${i + 1}/${approvedRecords.length}] Migrating record ${record._id}...`);

                // Prepare blockchain data
                const blockchainData = {
                    recordId: record._id.toString(),
                    studentId: record.studentId._id.toString(),
                    organizationId: 'org_' + record._id.toString().substring(0, 8),
                    branchId: 'branch_' + record._id.toString().substring(0, 8),
                    fileHash: record.ipfsHash || record.fileHash,
                    approvedBy: record.approvals.map(a => a.adminId.toString())
                };

                // Add to blockchain
                const txReceipt = await blockchainService.addRecord(blockchainData);

                // Update record in MongoDB
                record.blockchainTxId = txReceipt.transactionHash;
                record.blockchainTimestamp = new Date();
                await record.save();

                console.log(`  ✓ Success! TX: ${txReceipt.transactionHash.substring(0, 10)}...`);
                successCount++;

                // Small delay to avoid overwhelming the blockchain
                await new Promise(resolve => setTimeout(resolve, 100));

            } catch (error) {
                console.error(`  ✗ Failed: ${error.message}`);
                failCount++;
            }
        }

        console.log('\n' + '='.repeat(50));
        console.log('📊 Migration Summary:');
        console.log(`  ✅ Successful: ${successCount}`);
        console.log(`  ❌ Failed: ${failCount}`);
        console.log(`  📈 Total: ${approvedRecords.length}`);
        console.log('='.repeat(50) + '\n');

        // Verify total records on blockchain
        const totalOnChain = await blockchainService.getTotalRecords();
        console.log(`🔗 Total records on blockchain: ${totalOnChain}`);

    } catch (error) {
        console.error('❌ Migration failed:', error);
    } finally {
        await mongoose.disconnect();
        process.exit(0);
    }
}

// Run migration
console.log('╔════════════════════════════════════════════╗');
console.log('║  Blockchain Migration Tool                 ║');
console.log('║  Migrate existing approved records         ║');
console.log('╚════════════════════════════════════════════╝\n');

migrateExistingRecords();
