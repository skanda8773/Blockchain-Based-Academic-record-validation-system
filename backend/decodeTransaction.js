const { Web3 } = require('web3');
const fs = require('fs');
const path = require('path');

async function decodeTransaction(txHash) {
    try {
        // Connect to Ganache
        const web3 = new Web3('http://localhost:8545');

        console.log('\n🔍 TRANSACTION DECODER');
        console.log('━'.repeat(60));

        // Get transaction
        const tx = await web3.eth.getTransaction(txHash);

        if (!tx) {
            console.log('❌ Transaction not found!');
            return;
        }

        // Get transaction receipt for logs
        const receipt = await web3.eth.getTransactionReceipt(txHash);

        // Get block details
        const block = await web3.eth.getBlock(tx.blockNumber);

        console.log('\n📋 Transaction Hash:');
        console.log('   ' + txHash);
        console.log('\n📦 Block Number:', tx.blockNumber);
        console.log('⏰ Timestamp:', new Date(Number(block.timestamp) * 1000).toLocaleString());
        console.log('⛽ Gas Used:', receipt.gasUsed.toString());
        console.log('✅ Status:', receipt.status ? 'Success' : 'Failed');

        // Load contract ABI
        const configPath = path.join(__dirname, 'utils/contract-config.json');
        const config = JSON.parse(fs.readFileSync(configPath, 'utf8'));

        // Decode input data
        const contract = new web3.eth.Contract(config.abi, config.address);

        // Check if this is an addRecord transaction
        const methodSignature = tx.input.slice(0, 10);

        if (methodSignature === '0x38136c3f') { // addRecord function signature
            console.log('\n📄 DECODED CERTIFICATE DATA:');
            console.log('━'.repeat(60));

            // Decode the input parameters
            const decoded = web3.eth.abi.decodeParameters(
                ['string', 'string', 'string', 'string', 'string', 'string[]'],
                '0x' + tx.input.slice(10)
            );

            console.log('\n🆔 Record ID:      ', decoded[0]);
            console.log('👤 Student ID:     ', decoded[1]);
            console.log('🏢 Organization ID:', decoded[2]);
            console.log('🌿 Branch ID:      ', decoded[3]);
            console.log('📎 File Hash:      ', decoded[4], '⭐');
            console.log('✍️  Approved By:    ', decoded[5].join(', '));

            // Get timestamp from logs
            if (receipt.logs && receipt.logs.length > 0) {
                const log = receipt.logs[0];
                const decodedLog = web3.eth.abi.decodeLog(
                    [
                        { type: 'string', name: 'recordId', indexed: true },
                        { type: 'string', name: 'studentId' },
                        { type: 'string', name: 'fileHash' },
                        { type: 'uint256', name: 'timestamp' }
                    ],
                    log.data,
                    log.topics.slice(1)
                );

                const timestamp = Number(decodedLog.timestamp);
                console.log('🕐 Blockchain Time:', timestamp, '(' + new Date(timestamp * 1000).toLocaleString() + ')');
            }

            console.log('\n✅ This certificate is permanently stored on the blockchain!');
            console.log('━'.repeat(60));

        } else if (methodSignature === '0x60fe47b1') {
            console.log('\n📝 This is a contract deployment transaction');
        } else {
            console.log('\n❓ Unknown transaction type');
            console.log('Method signature:', methodSignature);
        }

        // Show logs/events
        if (receipt.logs && receipt.logs.length > 0) {
            console.log('\n📊 EVENTS EMITTED:');
            console.log('━'.repeat(60));

            receipt.logs.forEach((log, index) => {
                console.log(`\nEvent #${index + 1}:`);
                console.log('  Address:', log.address);
                console.log('  Topics:', log.topics.length);

                // Try to decode as RecordAdded event
                try {
                    const eventSignature = '0x' + web3.utils.sha3('RecordAdded(string,string,string,uint256)').slice(2, 10);
                    if (log.topics[0].startsWith(eventSignature)) {
                        console.log('  Event Type: RecordAdded ✅');
                    }
                } catch (e) {
                    // Ignore decode errors
                }
            });
        }

        console.log('\n');

    } catch (error) {
        console.error('❌ Error decoding transaction:', error.message);
    }
}

// Get transaction hash from command line
const txHash = process.argv[2];

if (!txHash) {
    console.log('\n❌ Usage: node decodeTransaction.js <transaction-hash>');
    console.log('\nExample:');
    console.log('  node decodeTransaction.js 0x4bcc7faaea7f3e0bc5f9c5f4634bc4b5fecb93a81c3bcc4eea6b977de54cec21');
    console.log('\n💡 Tip: Copy the transaction hash from your dashboard or Ganache GUI\n');
    process.exit(1);
}

decodeTransaction(txHash);
