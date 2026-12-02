# Email and IPFS Configuration Guide

## Email Configuration (Gmail)

### Step 1: Enable 2-Step Verification

1. Go to your Google Account: https://myaccount.google.com/
2. Click on **Security** in the left sidebar
3. Under "Signing in to Google", click on **2-Step Verification**
4. Follow the prompts to enable 2-Step Verification

### Step 2: Generate App Password

1. Go to https://myaccount.google.com/apppasswords
2. Select app: **Mail**
3. Select device: **Other (Custom name)**
4. Enter name: **Student Records System**
5. Click **Generate**
6. Copy the 16-character password (remove spaces)

### Step 3: Update Backend .env

```env
EMAIL_HOST=smtp.gmail.com
EMAIL_PORT=587
EMAIL_USER=your_gmail_address@gmail.com
EMAIL_PASSWORD=your_16_character_app_password_here
EMAIL_FROM=Student Records System <your_gmail_address@gmail.com>
```

### Testing Email

```bash
# Start backend
cd backend
npm start

# Test signup (will send verification email)
curl -X POST http://localhost:5000/api/auth/signup \
  -H "Content-Type: application/json" \
  -d '{
    "email": "test@example.com",
    "password": "Test@123",
    "role": "student",
    "organizationId": "your_org_id",
    "branchId": "your_branch_id"
  }'
```

Check your email for the verification link!

---

## IPFS Configuration (Pinata)

### Step 1: Create Pinata Account

1. Go to https://pinata.cloud
2. Click **Sign Up** (it's free!)
3. Verify your email

### Step 2: Get API Keys

1. Log in to Pinata
2. Click on **API Keys** in the left sidebar
3. Click **+ New Key** button
4. Configure permissions:
   - Enable **pinFileToIPFS**
   - Enable **pinJSONToIPFS** (optional)
   - Enable **unpin** (optional, for cleanup)
5. Give it a name: **Student Records System**
6. Click **Create Key**
7. **IMPORTANT**: Copy the following immediately (you won't see them again):
   - API Key
   - API Secret
   - JWT (this is what we need!)

### Step 3: Update Backend .env

```env
PINATA_API_KEY=44a284c1d0e798374977
PINATA_SECRET_API_KEY=ec1ecbc280c4e297c9078c17ea43a6cbf91cfe10b12e685aeb37c3b3f0d4891e
PINATA_JWT=eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJ1c2VySW5mb3JtYXRpb24iOnsiaWQiOiI5Njg3MDU5MS0yNDAwLTQ1MTUtOTQzYy01NTg5MWY3MjBiMjMiLCJlbWFpbCI6ImVjaGFpbmF1dGhAZ21haWwuY29tIiwiZW1haWxfdmVyaWZpZWQiOnRydWUsInBpbl9wb2xpY3kiOnsicmVnaW9ucyI6W3siZGVzaXJlZFJlcGxpY2F0aW9uQ291bnQiOjEsImlkIjoiRlJBMSJ9LHsiZGVzaXJlZFJlcGxpY2F0aW9uQ291bnQiOjEsImlkIjoiTllDMSJ9XSwidmVyc2lvbiI6MX0sIm1mYV9lbmFibGVkIjpmYWxzZSwic3RhdHVzIjoiQUNUSVZFIn0sImF1dGhlbnRpY2F0aW9uVHlwZSI6InNjb3BlZEtleSIsInNjb3BlZEtleUtleSI6IjQ0YTI4NGMxZDBlNzk4Mzc0OTc3Iiwic2NvcGVkS2V5U2VjcmV0IjoiZWMxZWNiYzI4MGM0ZTI5N2M5MDc4YzE3ZWE0M2E2Y2JmOTFjZmUxMGIxMmU2ODVhZWIzN2MzYjNmMGQ0ODkxZSIsImV4cCI6MTc5NzI0NzE0NX0.78uLK7EUca-Pvt2QLqJKpPT_H3cOADh8hUvRM4TzgkU
```

**Note**: You only need the JWT for the app to work. The API Key and Secret are optional.

### Testing IPFS Upload

```bash
# Make sure backend is running
cd backend
npm start

# Login as student and upload a file via the frontend
# Or test via API:

# 1. Login first
TOKEN=$(curl -s -X POST http://localhost:5000/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"student@example.com","password":"Student@123"}' \
  | jq -r '.data.token')

# 2. Upload file
curl -X POST http://localhost:5000/api/student/upload-record \
  -H "Authorization: Bearer $TOKEN" \
  -F "file=@/path/to/your/file.pdf" \
  -F "title=Test Certificate" \
  -F "description=Testing IPFS upload"
```

### Viewing Uploaded Files

Files uploaded to IPFS can be accessed via:
- Pinata Gateway: `https://gateway.pinata.cloud/ipfs/{CID}`
- Public IPFS Gateway: `https://ipfs.io/ipfs/{CID}`

---

## Complete .env Configuration

Here's a complete example of your backend `.env` file:

```env
# Environment
NODE_ENV=development
PORT=5000

# MongoDB
MONGODB_URI=mongodb://localhost:27017/student_records_blockchain

# JWT
JWT_SECRET=your_super_secret_jwt_key_min_32_characters_change_in_production
JWT_EXPIRE=7d
JWT_RESET_EXPIRE=10m

# Email (Gmail)
EMAIL_HOST=smtp.gmail.com
EMAIL_PORT=587
EMAIL_USER=youremail@gmail.com
EMAIL_PASSWORD=abcd efgh ijkl mnop
EMAIL_FROM=Student Records System <youremail@gmail.com>

# Frontend URL
FRONTEND_URL=http://localhost:3000

# Pinata IPFS
PINATA_API_KEY=your_pinata_api_key
PINATA_SECRET_API_KEY=your_pinata_secret_key
PINATA_JWT=eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...

# Hyperledger Fabric
FABRIC_NETWORK_NAME=student-records-network
FABRIC_CHANNEL_NAME=recordschannel
FABRIC_CHAINCODE_NAME=academicrecords
FABRIC_WALLET_PATH=./fabric/wallet
FABRIC_CONNECTION_PROFILE=./fabric/connection-profiles/connection.json

# Super Admin
SUPER_ADMIN_EMAIL=admin@example.com
SUPER_ADMIN_PASSWORD=Admin@123
```

---

## Troubleshooting

### Email Issues

**Error: Invalid login**
- Make sure you're using an App Password, not your regular Gmail password
- Verify 2-Step Verification is enabled
- Check that EMAIL_USER matches the Gmail account that generated the App Password

**Error: Connection timeout**
- Check your firewall settings
- Verify EMAIL_PORT is 587 (not 465 or 25)
- Try using a different network (some networks block SMTP)

**Emails not being received**
- Check spam folder
- Verify EMAIL_FROM is a valid email format
- Check Pinata account limits (free tier has limits)

### IPFS Issues

**Error: Unauthorized**
- Verify PINATA_JWT is correct
- Check if API key has expired
- Make sure you copied the entire JWT token

**Error: File too large**
- Free Pinata accounts have file size limits
- Check file is under 10MB (our app limit)
- Consider upgrading Pinata plan for larger files

**Files not accessible**
- Wait a few seconds after upload (IPFS propagation)
- Try different gateway: https://ipfs.io/ipfs/{CID}
- Check Pinata dashboard to verify file was pinned

---

## Verification Checklist

**Email Configuration**
- [ ] 2-Step Verification enabled on Gmail
- [ ] App Password generated
- [ ] EMAIL_USER and EMAIL_PASSWORD set in .env
- [ ] Test signup sends verification email
- [ ] Verification link works
- [ ] Password reset email works

**IPFS Configuration**
- [ ] Pinata account created
- [ ] API keys generated
- [ ] PINATA_JWT set in .env
- [ ] Test file upload succeeds
- [ ] File accessible via IPFS gateway
- [ ] CID stored in database

**Integration Test**
- [ ] Student can sign up
- [ ] Email verification received
- [ ] Student can login after verification
- [ ] Student can upload certificate
- [ ] File uploaded to IPFS successfully
- [ ] Admins can view file via IPFS link
- [ ] Approval workflow works

---

## Quick Test Script

Save this as `test-config.sh`:

```bash
#!/bin/bash

echo "Testing Email and IPFS Configuration..."
echo ""

# Test email by triggering signup
echo "1. Testing Email (Signup)..."
curl -s -X POST http://localhost:5000/api/auth/signup \
  -H "Content-Type: application/json" \
  -d '{
    "email": "test@example.com",
    "password": "Test@123",
    "role": "student",
    "organizationId": "your_org_id",
    "branchId": "your_branch_id"
  }' | jq

echo ""
echo "Check your email for verification link!"
echo ""

# Note: IPFS test requires authentication, so do it manually via frontend
echo "2. Test IPFS by:"
echo "   - Login to frontend as student"
echo "   - Upload a certificate"
echo "   - Check if file is accessible via IPFS link"
echo ""
```

Run with: `chmod +x test-config.sh && ./test-config.sh`

---

## Production Considerations

### Email
- Use a dedicated email account for the system
- Consider using SendGrid, AWS SES, or Mailgun for production
- Implement email rate limiting
- Add email templates for better branding

### IPFS
- Upgrade to Pinata paid plan for:
  - Higher storage limits
  - Faster pinning
  - Dedicated gateway
  - Better support
- Consider running your own IPFS node for full control
- Implement file encryption before uploading
- Add file virus scanning

---

## Support

If you encounter issues:
1. Check the backend logs: `npm start` output
2. Verify .env file has no syntax errors
3. Restart backend after changing .env
4. Check Pinata dashboard for usage/errors
5. Review Gmail account security settings
