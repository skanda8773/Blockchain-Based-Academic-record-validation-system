# Blockchain Migration & Offline Queue

## Migrate Existing Records

### What it does:
- Finds all approved certificates in MongoDB
- Adds them to the blockchain
- Updates their transaction IDs

### Run migration:
```bash
cd backend
node migrateToBlockchain.js
```

### Output:
```
╔════════════════════════════════════════════╗
║  Blockchain Migration Tool                 ║
║  Migrate existing approved records         ║
╚════════════════════════════════════════════╝

Starting blockchain migration...

Connected to MongoDB
Connected to blockchain

Found 5 approved records to migrate

[1/5] Migrating record 507f1f77bcf86cd799439011...
  Success! TX: 0x30eae450...
[2/5] Migrating record 507f1f77bcf86cd799439012...
  Success! TX: 0x41fbf561...
...

==================================================
Migration Summary:
  Successful: 5
  Failed: 0
  Total: 5
==================================================

Total records on blockchain: 5
```

---

## Offline Queue System

### How it works:

**When blockchain is online:**
- Records written immediately
- Transaction hash stored
- Queue processed automatically

**When blockchain is offline:**
- Record added to local queue file
- Temporary transaction ID assigned
- Record still marked as approved
- User experience not affected

**When blockchain comes back online:**
- Queue automatically processed
- Real transaction hashes updated
- Queue cleared

### Queue file location:
`/home/somedieyoung/Beta2.0/blockchain-queue.json`

### Manual queue processing:
```bash
cd backend
node -e "
const blockchainService = require('./utils/blockchainService');
const blockchainQueue = require('./utils/blockchainQueue');
(async () => {
  await blockchainService.initialize();
  await blockchainService.loadContract();
  const result = await blockchainQueue.processQueue(blockchainService);
  console.log('Processed:', result.processed, 'Failed:', result.failed);
  process.exit(0);
})();
"
```

---

## Benefits

### 1. **Resilience**
- App works even if blockchain is down
- No data loss

## Revocation and public verification

The contract now stores revocation state and emits a `RecordRevoked` event. After updating
the Solidity source, deploy the contract again so `backend/utils/contract-config.json`
contains the new ABI and address:

```bash
cd backend
node setupBlockchain.js
```

Approved records expose a public verification URL at:

```text
http://localhost:3000/verify/<record-id>
```

The URL is intended for QR codes and returns only certificate status, issuing institution,
transaction reference, and revocation information; student email and academic details stay
off the public page.
- Automatic recovery

### 2. **Migration**
- Existing data can be added to blockchain
- Batch processing
- Progress tracking

### 3. **Error Handling**
- Up to 5 retry attempts
- Failed records logged
- Graceful degradation

---

## Check Queue Status

```bash
cd backend
node -e "
const queue = require('./utils/blockchainQueue');
console.log('Queue size:', queue.getQueueSize());
console.log('Queue:', queue.queue);
"
```

---

## Usage Examples

### Migrate all existing records:
```bash
cd backend
node migrateToBlockchain.js
```

### Check blockchain status:
```bash
node queryBlockchain.js
```

### Verify specific record:
```bash
node verifyRecord.js <recordId>
```

---

## Your blockchain is now production-ready!

- Existing records can be migrated
- Offline queue for resilience
- Automatic recovery
- No data loss
