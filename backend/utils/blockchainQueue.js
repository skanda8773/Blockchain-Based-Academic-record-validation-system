const fs = require('fs');
const path = require('path');

class BlockchainQueue {
    constructor() {
        this.queueFile = path.join(__dirname, '../blockchain-queue.json');
        this.queue = this.loadQueue();
    }

    loadQueue() {
        try {
            if (fs.existsSync(this.queueFile)) {
                const data = fs.readFileSync(this.queueFile, 'utf8');
                return JSON.parse(data);
            }
        } catch (error) {
            console.error('Failed to load queue:', error);
        }
        return [];
    }

    saveQueue() {
        try {
            fs.writeFileSync(this.queueFile, JSON.stringify(this.queue, null, 2));
        } catch (error) {
            console.error('Failed to save queue:', error);
        }
    }

    addToQueue(recordData) {
        const queueItem = {
            ...recordData,
            queuedAt: new Date().toISOString(),
            attempts: 0
        };
        this.queue.push(queueItem);
        this.saveQueue();
        console.log(`📝 Record ${recordData.recordId} added to offline queue`);
    }

    async processQueue(blockchainService) {
        if (this.queue.length === 0) {
            return { processed: 0, failed: 0 };
        }

        console.log(`🔄 Processing ${this.queue.length} queued records...`);

        let processed = 0;
        let failed = 0;
        const remainingQueue = [];

        for (const item of this.queue) {
            try {
                const txReceipt = await blockchainService.addRecord(item);
                console.log(`✓ Processed queued record ${item.recordId}: ${txReceipt.transactionHash}`);
                processed++;

                // Update MongoDB record
                const AcademicRecord = require('../models/AcademicRecord');
                await AcademicRecord.findByIdAndUpdate(item.recordId, {
                    blockchainTxId: txReceipt.transactionHash,
                    blockchainTimestamp: new Date()
                });

            } catch (error) {
                console.error(`✗ Failed to process ${item.recordId}:`, error.message);
                item.attempts++;

                // Keep in queue if less than 5 attempts
                if (item.attempts < 5) {
                    remainingQueue.push(item);
                } else {
                    console.error(`⚠️  Dropping ${item.recordId} after 5 failed attempts`);
                    failed++;
                }
            }
        }

        this.queue = remainingQueue;
        this.saveQueue();

        return { processed, failed };
    }

    getQueueSize() {
        return this.queue.length;
    }
}

module.exports = new BlockchainQueue();
