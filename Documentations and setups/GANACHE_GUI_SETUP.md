# Ganache GUI Setup Guide

## Installation

### Option 1: Download Binary (Easiest)
1. Go to: https://trufflesuite.com/ganache/
2. Download for Linux
3. Extract and run

### Option 2: Snap (Linux)
```bash
sudo snap install ganache
```

### Option 3: AppImage
```bash
# Download AppImage
wget https://github.com/trufflesuite/ganache-ui/releases/download/v2.7.1/ganache-2.7.1-linux-x86_64.AppImage

# Make executable
chmod +x ganache-2.7.1-linux-x86_64.AppImage

# Run
./ganache-2.7.1-linux-x86_64.AppImage
```

---

## Connecting to Your Blockchain

### Current Setup:
- **RPC Server:** http://127.0.0.1:8545
- **Network ID:** 1337 (default)
- **Contract Address:** 0xe78A0F7E598Cc8b0Bb87894B0F60dD2a88d6a8Ab

### In Ganache GUI:
1. Click "New Workspace"
2. Server Tab:
   - Hostname: 127.0.0.1
   - Port: 8545
   - Network ID: 1337
3. Click "Save Workspace"

---

## What You'll See

### Accounts Tab
- 10 test accounts with 100 ETH each
- Your contract deployment account: 0x90F8bf6A479f320ead074411a4B0e7944Ea8c9C1

### Blocks Tab
- All mined blocks
- Block #1: Your contract deployment
- Subsequent blocks: Record additions

### Transactions Tab
- Contract deployment transaction
- Each `addRecord()` call
- Gas used, status, timestamp

### Contracts Tab
- Your deployed contract
- Address: 0xe78A0F7E598Cc8b0Bb87894B0F60dD2a88d6a8Ab
- Storage, balance, code

---

## Alternative: Use Our Custom Dashboard

I can also create a simple web dashboard for you to view blockchain records!

**Features:**
- View all records on blockchain
- Search by student/org
- Verify file hashes
- See transaction details

**Would you like me to create this?**

---

## Quick Commands

### Check if Ganache is running:
```bash
curl http://localhost:8545 -X POST -H "Content-Type: application/json" \
  --data '{"jsonrpc":"2.0","method":"eth_blockNumber","params":[],"id":1}'
```

### View contract in Remix:
1. Copy contract ABI from: `backend/utils/contract-config.json`
2. Paste in Remix
3. Load at address: 0xe78A0F7E598Cc8b0Bb87894B0F60dD2a88d6a8Ab

---

## Recommended: Ganache GUI

**Why:**
-  Easy to use (like MongoDB Compass)
-  Real-time updates
-  Transaction history
-  No configuration needed

**Install it and you'll have a visual blockchain explorer!**
