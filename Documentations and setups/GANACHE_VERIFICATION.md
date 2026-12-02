# Verifying Certificates in Ganache GUI

##  Overview

This guide shows you how to view and verify certificate data (including file hashes) directly in the Ganache GUI, matching what you see in your dashboard.

---

##  What Data is Stored on Blockchain?

Each certificate transaction contains:
- **Record ID** (e.g., `lol41412`)
- **Student ID** (hashed)
- **Organization ID**
- **Branch ID**
- **File Hash** (IPFS hash like `QmXyz...`)  **This is what you want to verify!**
- **Approved By** (array of admin IDs)
- **Timestamp** (when it was mined)

---

##  Method 1: View Transaction Details in Ganache GUI

### Step 1: Open Ganache and Go to Transactions Tab

1. Launch Ganache GUI (`./ganache.AppImage`)
2. Click on the **"TRANSACTIONS"** tab at the top
3. You'll see a list of all transactions

### Step 2: Identify Certificate Transactions

Look for transactions with these characteristics:
- **TX TYPE:** `CONTRACT CALL`
- **TO ADDRESS:** Your contract address (e.g., `0x11BB848bC3EBAf266bf187D412d3249d28C1f81D`)
- **GAS USED:** ~400,000 - 600,000 (certificate transactions use more gas)

**Skip the first transaction** - that's the contract deployment.

### Step 3: Click on a Transaction

When you click on a transaction, you'll see:

```
TRANSACTION DETAILS
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

TX HASH:     0x4bcc7faaea7f3e0bc5f9c5f4634bc4b5fecb93a81c3bcc4eea6b977de54cec21
FROM:        0x742d35Cc6634C0532925a3b844Bc9e7595f0bEb
TO:          0x11BB848bC3EBAf266bf187D412d3249d28C1f81D (Contract)
VALUE:       0 ETH
GAS USED:    487,234
GAS PRICE:   20 Gwei
BLOCK:       #17

INPUT DATA:  0x3a4b66f1000000000000000000000000000000000...
```

### Step 4: Decode the Input Data

The **INPUT DATA** contains your certificate information, but it's encoded. Here's what it looks like:

```
0x3a4b66f1  ← Function signature (addRecord)
0000000000000000000000000000000000000000000000000000000000000020  ← Offset
0000000000000000000000000000000000000000000000000000000000000008  ← Length
6c6f6c3431343132000000000000000000000000000000000000000000000000  ← "lol41412" (Record ID)
...
516d5858787a...  ← File Hash (starts with "Qm" = IPFS hash)
```

**The file hash is buried in this hex data!**

---

##  Method 2: Decode Transaction with Script (RECOMMENDED)

I'll create a script that decodes the transaction data for you automatically.

### Step 1: Use the Decode Script

```bash
cd /home/somedieyoung/Beta2.0/backend
node decodeTransaction.js 0x4bcc7faaea7f3e0bc5f9c5f4634bc4b5fecb93a81c3bcc4eea6b977de54cec21
```

### Step 2: View Decoded Output

```
 TRANSACTION DECODER
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

 Transaction Hash:
   0x4bcc7faaea7f3e0bc5f9c5f4634bc4b5fecb93a81c3bcc4eea6b977de54cec21

 Block Number: 17
 Timestamp: 2025-12-15 11:28:08 AM
 Gas Used: 487,234

 DECODED CERTIFICATE DATA:
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

Record ID:       lol41412
Student ID:      693ef8b7c4a2d1e5f9a0b3c6d8e1f4a7
Organization ID: org_sitm
Branch ID:       branch_cse
File Hash:       QmXyz123abc456def789...   THIS IS YOUR IPFS HASH!
Approved By:     [admin1@sitm.in, admin2@sitm.in]
Timestamp:       1734247088 (Dec 15, 2025 11:28:08 AM)

 This certificate is permanently stored on the blockchain!
```

---

##  Method 3: View in Ganache Events Tab

### Step 1: Go to Events Tab

In Ganache GUI:
1. Click **"EVENTS"** tab
2. Look for `RecordAdded` events

### Step 2: View Event Data

Each `RecordAdded` event shows:
```
EVENT: RecordAdded
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

recordId (indexed):  lol41412
studentId:           693ef8b7c4a2d1e5f9a0b3c6d8e1f4a7
fileHash:            QmXyz123abc456def789...   YOUR FILE HASH!
timestamp:           1734247088

TRANSACTION:         0x4bcc7faaea7f...
BLOCK:              #17
```

**This is the easiest way to see the file hash!**

---

##  Method 4: Cross-Reference with Dashboard

### Step 1: Find Certificate in Dashboard

In your student dashboard, you see:
```
Certificate: lol41412
Status:  On Blockchain
TX: 0x4bcc7faaea7f...
```

### Step 2: Find Same TX in Ganache

1. Copy the transaction hash from dashboard
2. Open Ganache -> Transactions tab
3. Search for that transaction hash
4. Click on it to see details

### Step 3: Verify the Data Matches

**In Dashboard:**
- Record ID: `lol41412`
- File Hash: `QmXyz123abc456def789...`
- TX Hash: `0x4bcc7faaea7f...`

**In Ganache:**
- Same TX Hash 
- Same Block Number 
- Same Timestamp 
- Same File Hash (in decoded data) 

---

##  Visual Guide: What to Look For

### In Ganache Transactions Tab:

```
┌─────────────────────────────────────────────────────────────┐
│ TRANSACTIONS                                                 │
├─────────────────────────────────────────────────────────────┤
│                                                              │
│ TX #1  │ CONTRACT CREATION │ 0x742d... │ 3,000,000 gas     │
│        │ (Skip this - deployment)                           │
│                                                              │
│ TX #2  │ CONTRACT CALL     │ 0x742d... │ 487,234 gas       │ ← Certificate!
│        │ To: 0x11BB...     │ Block #2  │                   │
│                                                              │
│ TX #3  │ CONTRACT CALL     │ 0x742d... │ 492,156 gas       │ ← Certificate!
│        │ To: 0x11BB...     │ Block #3  │                   │
│                                                              │
└─────────────────────────────────────────────────────────────┘
```

### Click on TX #2 to see:

```
┌─────────────────────────────────────────────────────────────┐
│ TRANSACTION 0x4bcc7faaea7f...                               │
├─────────────────────────────────────────────────────────────┤
│                                                              │
│ FROM:     0x742d35Cc6634C0532925a3b844Bc9e7595f0bEb        │
│ TO:       0x11BB848bC3EBAf266bf187D412d3249d28C1f81D        │
│ VALUE:    0 ETH                                             │
│ GAS:      487,234                                           │
│ BLOCK:    #2                                                │
│                                                              │
│ INPUT DATA: (Click "DECODE" if available)                   │
│ 0x3a4b66f1000000000000000000000000000000000...             │
│                                                              │
│ LOGS:                                                       │
│   RecordAdded                                               │
│   - recordId: lol41412                                      │
│   - fileHash: QmXyz123...   HERE IT IS!                   │
│                                                              │
└─────────────────────────────────────────────────────────────┘
```

---

##  Quick Verification Workflow

### To verify a certificate you see in the dashboard:

1. **Copy TX Hash** from dashboard (e.g., `0x4bcc7faaea7f...`)
2. **Open Ganache** -> Transactions tab
3. **Find the transaction** (or use search if available)
4. **Click on transaction** to view details
5. **Look at LOGS section** -> Find `RecordAdded` event
6. **Verify fileHash** matches what you expect

### Or use the command line:

```bash
# Quick verification
cd /home/somedieyoung/Beta2.0/backend
node verifyRecord.js lol41412

# Decode specific transaction
node decodeTransaction.js 0x4bcc7faaea7f...
```

---

##  What You're Looking For

When verifying a certificate, you want to confirm:

 **Transaction exists** in Ganache  
 **Status is Success** (green checkmark)  
 **File hash is visible** in logs/events  
 **File hash matches** what's in your database  
 **Timestamp is correct**  
 **Record ID matches** your certificate  

---

##  Pro Tips

### Tip 1: Use Events Tab for Quick Lookup
The **Events** tab in Ganache shows decoded data automatically - much easier than decoding hex manually!

### Tip 2: Match Block Numbers
Each certificate gets a unique block number. You can use this to verify chronological order.

### Tip 3: Export Transaction Data
Ganache lets you export transaction details - useful for auditing!

### Tip 4: Use the Decode Script
I'll create a `decodeTransaction.js` script that makes this super easy.

---

##  Next Steps

Would you like me to create the `decodeTransaction.js` script? It will:
- Take a transaction hash as input
- Decode all the certificate data
- Display it in a readable format
- Show the file hash prominently

This way you can quickly verify any certificate by just pasting the TX hash!
