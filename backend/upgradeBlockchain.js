require('dotenv').config();
const mongoose = require('mongoose');
const blockchainService = require('./utils/blockchainService');
const AcademicRecord = require('./models/AcademicRecord');

async function upgradeBlockchain() {
    try {
        await mongoose.connect(process.env.MONGODB_URI);
        if (!await blockchainService.initialize()) {
            throw new Error('Unable to connect to Ganache');
        }

        const currentConfig = require('./utils/contract-config.json');
        const currentContract = new blockchainService.web3.eth.Contract(
            currentConfig.abi,
            currentConfig.address
        );
        if (typeof currentContract.methods.revokeRecord === 'function') {
            console.log('Contract already supports revocation.');
            return;
        }

        await blockchainService.deployContract();
        const records = await AcademicRecord.find({
            status: { $in: ['approved', 'revoked'] }
        }).populate('studentId');

        for (const record of records) {
            const tx = await blockchainService.addRecord({
                recordId: record._id.toString(),
                studentId: record.studentId._id.toString(),
                organizationId: record.studentId.organizationId.toString(),
                branchId: record.studentId.branchId.toString(),
                fileHash: record.fileHash,
                approvedBy: record.approvals
                    .filter((approval) => approval.status === 'approved')
                    .map((approval) => approval.adminId.toString())
            });
            record.blockchainTxId = tx.transactionHash;
            record.blockchainTimestamp = new Date();

            if (record.status === 'revoked') {
                const revokeTx = await blockchainService.revokeRecord(
                    record._id.toString(),
                    record.revocationReason || 'Revoked by issuing institution'
                );
                record.blockchainTxId = revokeTx.transactionHash;
                record.blockchainTimestamp = new Date();
            }
            await record.save();
            console.log(`Migrated ${record._id}: ${record.blockchainTxId}`);
        }
    } finally {
        await mongoose.disconnect();
    }
}

upgradeBlockchain().catch((error) => {
    console.error('Blockchain upgrade failed:', error);
    process.exitCode = 1;
});
