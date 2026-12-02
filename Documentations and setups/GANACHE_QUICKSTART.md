# How to Use Ganache GUI

##  Ganache GUI is Ready!

**Location:** `/home/somedieyoung/Beta2.0/ganache.AppImage`

---

##  Launch Ganache GUI

### Option 1: Double-click (GUI)
1. Open file manager
2. Navigate to `/home/somedieyoung/Beta2.0/`
3. Double-click `ganache.AppImage`

### Option 2: Command line
```bash
cd /home/somedieyoung/Beta2.0
./ganache.AppImage
```

---

##  Configure Ganache GUI

### When Ganache Opens:

1. **Click "New Workspace (Ethereum)"**

2. **Server Tab:**
   - Hostname: `127.0.0.1`
   - Port Number: `8545`
   - Network ID: `1337`
   - Automine:  Checked

3. **Accounts & Keys Tab:**
   - Account Default Balance: `100` ETH
   - Total Accounts: `10`
   - Autogenerate HD Mnemonic:  Checked

4. **Click "Save Workspace"**
   - Name it: "Academic Records"

---

##  What You'll See

### Accounts Tab
- 10 accounts with 100 ETH each
- Account 0: `0x90F8bf6A479f320ead074411a4B0e7944Ea8c9C1` (your deployment account)
- Slightly less than 100 ETH (used for contract deployment)

### Transactions Tab
- **Transaction 1:** Contract deployment
  - To: Contract Creation
  - Value: 0 ETH
  - Gas Used: ~1,138,441
  - Status:  Success

### Blocks Tab
- Block 0: Genesis block
- Block 1: Your contract deployment

### Contracts Tab
- **AcademicRecords Contract**
  - Address: `0xe78A0F7E598Cc8b0Bb87894B0F60dD2a88d6a8Ab`
  - Balance: 0 ETH
  - Storage: Contract state

---

##  Reconnect Backend to Ganache GUI

After starting Ganache GUI, restart your blockchain connection:

```bash
cd backend
node setupBlockchain.js
```

**Expected output:**
```
 Initializing blockchain...
 Connected to Ganache blockchain
 Using account: 0x90F8bf6A479f320ead074411a4B0e7944Ea8c9C1
 Contract loaded from: 0xe78A0F7E598Cc8b0Bb87894B0F60dD2a88d6a8Ab
 Blockchain ready! Total records: 0
```

---

##  Test the Blockchain

### 1. Query blockchain:
```bash
cd backend
node queryBlockchain.js
```

### 2. Upload a certificate in your app

### 3. Approve with 2 admins

### 4. Watch Ganache GUI:
- New transaction appears in Transactions tab
- New block mined in Blocks tab
- Contract storage updated

### 5. Verify the record:
```bash
cd backend
node verifyRecord.js <recordId>
```

---

##  Quick Start Commands

```bash
# Start Ganache GUI
cd /home/somedieyoung/Beta2.0
./ganache.AppImage

# In another terminal - reconnect backend
cd /home/somedieyoung/Beta2.0/backend
node setupBlockchain.js

# Check blockchain status
node queryBlockchain.js
```

---

##  You're All Set!

Ganache GUI will show you:
- Real-time transactions
- Block explorer
- Account balances
- Contract interactions

**Much better than command line!** 
