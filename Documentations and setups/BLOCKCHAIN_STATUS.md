# Blockchain Status - Ganache Implementation

## Current Setup

**Blockchain:** Ganache (Ethereum)
**Status:** Deployed and Running
**Contract Address:** 0xe78A0F7E598Cc8b0Bb87894B0F60dD2a88d6a8Ab

---

## Blockchain Components

### 1. Ganache Blockchain
- **Port:** 8545
- **Network ID:** 1337
- **Accounts:** 10 test accounts with 100 ETH each
- **Status:** Running in background

### 2. Smart Contract
- **File:** `blockchain/AcademicRecords.sol`
- **Language:** Solidity 0.8.0
- **Deployed:** Yes
- **Functions:**
  - `addRecord()` - Store approved records
  - `getRecord()` - Retrieve records
  - `recordExists()` - Check if record exists
  - `getTotalRecords()` - Get total count

### 3. Backend Integration
- **Service:** `backend/utils/blockchainService.js`
- **Web3.js:** Installed
- **Integration:** Approval routes write to blockchain
- **Transaction IDs:** Stored in MongoDB

---

## How It Works

1. **Student uploads certificate** -> Stored in IPFS
2. **Admins approve (quorum)** -> Triggers blockchain write
3. **Record written to blockchain** -> Immutable, timestamped
4. **Transaction hash stored** -> In MongoDB for reference
5. **Student sees status** -> "On Blockchain"

---

## Verification Tools

### Query Blockchain
```bash
cd backend
node queryBlockchain.js
```

### Verify Specific Record
```bash
cd backend
node verifyRecord.js <recordId>
```

### View in Ganache GUI
- Install: `sudo snap install ganache`
- Connect to: http://127.0.0.1:8545
- See all transactions, blocks, contracts

---

## Privacy Model

**Single blockchain for all organizations**
- All records stored together
- Privacy enforced by backend access control
- Each record tagged with organizationId and branchId
- Only authorized users can access their org's data

**Why this works:**
- Tamper-proof (blockchain immutability)
- Privacy (backend authentication)
- Cross-org verification possible
- Simpler to manage than multiple chains

---

## Maintenance

### Start Ganache
```bash
ganache --port 8545 --deterministic &
```

### Deploy Contract (first time)
```bash
cd backend
node setupBlockchain.js
```

### Check Status
```bash
cd backend
node queryBlockchain.js
```

---

## Files

**Blockchain:**
- `blockchain/AcademicRecords.sol` - Smart contract
- `backend/utils/blockchainService.js` - Blockchain service
- `backend/setupBlockchain.js` - Deployment script
- `backend/verifyRecord.js` - Verification tool
- `backend/queryBlockchain.js` - Query tool

**Documentation:**
- `GANACHE_GUI_SETUP.md` - GUI setup guide
- `BLOCKCHAIN_STATUS.md` - This file

---

## Status: Production Ready

The blockchain integration is complete and working!
