const { Web3 } = require('web3');
const fs = require('fs');
const path = require('path');
const blockchainService = require('./utils/blockchainService');

/**
 * Verify that a blockchain transaction hash actually belongs to a specific record
 * This prevents users from faking validity by using someone else's transaction hash
 */
async function verifyBlockchainRecord(recordId, txHash) {
    try {
        let web3 = blockchainService.web3;
        if (!web3) {
            const candidateUrls = [
                process.env.GANACHE_URL,
                process.env.BLOCKCHAIN_URL,
                'http://127.0.0.1:8545',
                'http://localhost:8545',
                'http://127.0.0.1:7545',
                'http://localhost:7545'
            ].filter(Boolean);

            for (const url of candidateUrls) {
                try {
                    const testClient = new Web3(url);
                    await testClient.eth.getBlockNumber();
                    web3 = testClient;
                    break;
                } catch (e) {}
            }
        }
        if (!web3) {
            web3 = new Web3('http://localhost:8545');
        }

        // Get transaction
        const tx = await web3.eth.getTransaction(txHash);

        if (!tx) {
            return {
                valid: false,
                error: 'Transaction not found on blockchain'
            };
        }

        // Get transaction receipt
        const receipt = await web3.eth.getTransactionReceipt(txHash);

        if (!receipt || !receipt.status) {
            return {
                valid: false,
                error: 'Transaction failed or not confirmed'
            };
        }

        // Load contract ABI
        const configPath = path.join(__dirname, 'utils/contract-config.json');

        if (!fs.existsSync(configPath)) {
            return {
                valid: false,
                error: 'Contract configuration not found'
            };
        }

        const config = JSON.parse(fs.readFileSync(configPath, 'utf8'));

        // Verify transaction is to our contract
        if (tx.to.toLowerCase() !== config.address.toLowerCase()) {
            return {
                valid: false,
                error: 'Transaction is not to the Academic Records contract'
            };
        }

        // Decode the input data
        const methodSignature = tx.input.slice(0, 10);

        // Check if this is an addRecord transaction (function signature: 0x38136c3f)
        if (methodSignature !== '0x38136c3f') {
            return {
                valid: false,
                error: 'Transaction is not an addRecord call'
            };
        }

        // Decode the parameters
        const decoded = web3.eth.abi.decodeParameters(
            ['string', 'string', 'string', 'string', 'string', 'string[]'],
            '0x' + tx.input.slice(10)
        );

        const txRecordId = decoded[0];
        const studentId = decoded[1];
        const fileHash = decoded[4];

        // CRITICAL: Verify that the recordId in the transaction matches the claimed recordId
        if (txRecordId !== recordId) {
            return {
                valid: false,
                error: 'Transaction hash does not belong to this certificate',
                details: {
                    claimedRecordId: recordId,
                    actualRecordId: txRecordId
                }
            };
        }

        // Get block details for timestamp
        const block = await web3.eth.getBlock(tx.blockNumber);

        // All checks passed - this is a valid, verified certificate!
        return {
            valid: true,
            verified: true,
            data: {
                recordId: txRecordId,
                studentId: studentId,
                fileHash: fileHash,
                transactionHash: txHash,
                blockNumber: tx.blockNumber.toString(),
                timestamp: Number(block.timestamp),
                timestampFormatted: new Date(Number(block.timestamp) * 1000).toLocaleString(),
                gasUsed: receipt.gasUsed.toString(),
                contractAddress: config.address
            }
        };

    } catch (error) {
        console.error('Verification error:', error);
        return {
            valid: false,
            error: error.message || 'Verification failed'
        };
    }
}

module.exports = { verifyBlockchainRecord };

// CLI usage
if (require.main === module) {
    const recordId = process.argv[2];
    const txHash = process.argv[3];

    if (!recordId || !txHash) {
        console.log('\n❌ Usage: node verifyBlockchainRecord.js <recordId> <txHash>');
        console.log('\nExample:');
        console.log('  node verifyBlockchainRecord.js lol41412 0x4bcc7faaea7f3e0bc5f9c5f4634bc4b5fecb93a81c3bcc4eea6b977de54cec21');
        console.log('\n');
        process.exit(1);
    }

    verifyBlockchainRecord(recordId, txHash).then(result => {
        console.log('\n🔐 BLOCKCHAIN VERIFICATION RESULT');
        console.log('━'.repeat(60));

        if (result.valid) {
            console.log('\n✅ VERIFICATION SUCCESSFUL!');
            console.log('\nThis certificate is authentic and belongs to the claimed record.');
            console.log('\n📋 Verified Data:');
            console.log('   Record ID:', result.data.recordId);
            console.log('   File Hash:', result.data.fileHash);
            console.log('   Block Number:', result.data.blockNumber);
            console.log('   Timestamp:', result.data.timestampFormatted);
            console.log('   Transaction:', result.data.transactionHash);
            console.log('   Gas Used:', result.data.gasUsed);
            console.log('\n🔒 This certificate cannot be faked or tampered with!');
        } else {
            console.log('\n❌ VERIFICATION FAILED!');
            console.log('\n⚠️  Error:', result.error);
            if (result.details) {
                console.log('\n📋 Details:');
                console.log('   Claimed Record ID:', result.details.claimedRecordId);
                console.log('   Actual Record ID:', result.details.actualRecordId);
                console.log('\n🚨 WARNING: This transaction hash does not belong to this certificate!');
                console.log('   Someone may be trying to use a fake transaction hash.');
            }
        }

        console.log('\n' + '━'.repeat(60) + '\n');
    });
}
