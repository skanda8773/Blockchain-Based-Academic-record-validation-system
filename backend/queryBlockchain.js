const blockchainService = require('./utils/blockchainService');

async function queryBlockchain() {
    try {
        // Initialize blockchain
        await blockchainService.initialize();
        await blockchainService.loadContract();

        console.log('🔗 Blockchain Statistics\n');

        // Get total records
        const total = await blockchainService.getTotalRecords();
        console.log(`📊 Total Records on Blockchain: ${total}`);
        console.log('');

        if (total > 0) {
            console.log('✅ Blockchain is working and contains records!');
            console.log('');
            console.log('To verify a specific record:');
            console.log('  node verifyRecord.js <recordId>');
        } else {
            console.log('ℹ️  No records on blockchain yet.');
            console.log('   Upload and approve a certificate to test!');
        }

    } catch (error) {
        console.error('Error:', error.message);
    }

    process.exit(0);
}

queryBlockchain();
