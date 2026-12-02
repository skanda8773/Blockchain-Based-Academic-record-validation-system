# Pinata IPFS Setup Guide

## Quick Setup (5 minutes)

### Step 1: Create Pinata Account

1. Go to https://pinata.cloud
2. Click **"Sign Up"** (it's FREE!)
3. Verify your email

### Step 2: Get JWT Token

1. Login to Pinata
2. Click on **"API Keys"** in the left sidebar
3. Click **"+ New Key"** button
4. Configure permissions:
   - **pinFileToIPFS**
   - **pinJSONToIPFS** (optional)
   - **unpin** (optional)
5. Give it a name: **Student Records System**
6. Click **"Create Key"**
7. **IMPORTANT**: Copy the **JWT** token immediately (you won't see it again!)

### Step 3: Update Backend .env

Open `/home/somedieyoung/Beta2.0/backend/.env` and update:

```env
PINATA_JWT=eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJ1c2VySW5mb3JtYXRpb24iOnsiaWQiOiI...
```

**Replace the entire line with your actual JWT token from Pinata!**

### Step 4: Restart Backend

```bash
# Stop backend (Ctrl+C)
# Then restart:
cd backend
npm run dev
```

### Step 5: Test Upload

1. Login as student
2. Upload a certificate
3. Should work now!

---

## Current Status

**Without Pinata configured:**
- File uploads still work
- Files stored locally (not on IPFS)
- Mock CID generated
- Files not decentralized

**With Pinata configured:**
- Files uploaded to IPFS
- Decentralized storage
- Real CID generated
- Accessible via gateway

---

## How to Get Your JWT Token

**The JWT token looks like this:**
```
eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJ1c2VySW5mb3JtYXRpb24iOnsiaWQiOiI2MzQ1Njc4OS0xMjM0LTU2NzgtOTAxMi0zNDU2Nzg5MDEyMzQiLCJlbWFpbCI6InlvdXJlbWFpbEBleGFtcGxlLmNvbSIsImVtYWlsX3ZlcmlmaWVkIjp0cnVlLCJwaW5fcG9saWN5Ijp7InJlZ2lvbnMiOlt7ImlkIjoiRlJBMSIsImRlc2lyZWRSZXBsaWNhdGlvbkNvdW50IjoxfSx7ImlkIjoiTllDMSIsImRlc2lyZWRSZXBsaWNhdGlvbkNvdW50IjoxfV0sInZlcnNpb24iOjF9LCJtZmFfZW5hYmxlZCI6ZmFsc2UsInN0YXR1cyI6IkFDVElWRSJ9LCJhdXRoZW50aWNhdGlvblR5cGUiOiJzY29wZWRLZXkiLCJzY29wZWRLZXlLZXkiOiI5ODc2NTQzMjEwOTg3NjU0IiwiZXhwIjoxNzY1NzEyMzQ1fQ.abcdefghijklmnopqrstuvwxyz1234567890
```

**It's very long (500+ characters)!**

---

## Pinata Free Tier

- **1 GB** storage
- **100 GB** bandwidth/month
- **Unlimited** pins
- **Perfect for testing!**

---

## Troubleshooting

**"Invalid credentials" error:**
- Make sure you copied the entire JWT token
- No spaces before/after the token
- Token should start with `eyJ`

**"Token is malformed" error:**
- JWT token is incomplete
- Copy the full token from Pinata

**Files not uploading:**
- Check backend logs
- Verify PINATA_JWT in .env
- Restart backend after changing .env

---

## Verification

**To verify it's working:**

1. Check backend logs when uploading:
   ```
   File uploaded to IPFS: QmXa7b8c9d...
   ```

2. File should be accessible at:
   ```
   https://gateway.pinata.cloud/ipfs/QmXa7b8c9d...
   ```

---

**Need help? The system works without Pinata - it just uses local storage instead!**
