# Backend Setup Guide

## Prerequisites
- Node.js (v16 or higher)
- MongoDB (v5 or higher)
- Gmail account (for email verification)
- Pinata account (free IPFS service - https://pinata.cloud)

## Step 1: Install Dependencies

```bash
cd backend
npm install
```

## Step 2: Configure Environment Variables

Create a `.env` file in the `backend` directory:

```bash
cp .env.example .env
```

Edit `.env` with your configuration:

```env
# Environment
NODE_ENV=development
PORT=5000

# MongoDB Configuration
MONGODB_URI=mongodb://localhost:27017/student_records_blockchain

# JWT Configuration
JWT_SECRET=your_super_secret_jwt_key_change_this_in_production_min_32_chars
JWT_EXPIRE=7d
JWT_RESET_EXPIRE=10m

# Email Configuration (Gmail from Beta1.0)
EMAIL_HOST=smtp.gmail.com
EMAIL_PORT=587
EMAIL_USER=your_gmail_address@gmail.com
EMAIL_PASSWORD=your_gmail_app_password_here
EMAIL_FROM=Student Records System <your_gmail_address@gmail.com>

# Frontend URL (for email verification links)
FRONTEND_URL=http://localhost:3000

# Pinata IPFS Configuration (Get from https://pinata.cloud)
PINATA_API_KEY=your_pinata_api_key_here
PINATA_SECRET_API_KEY=your_pinata_secret_api_key_here
PINATA_JWT=your_pinata_jwt_token_here

# Hyperledger Fabric Configuration
FABRIC_NETWORK_NAME=student-records-network
FABRIC_CHANNEL_NAME=recordschannel
FABRIC_CHAINCODE_NAME=academicrecords
FABRIC_WALLET_PATH=./fabric/wallet
FABRIC_CONNECTION_PROFILE=./fabric/connection-profiles/connection.json

# Super Admin Initial Setup
SUPER_ADMIN_EMAIL=admin@example.com
SUPER_ADMIN_PASSWORD=Admin@123
```

### How to Get Gmail App Password:
1. Go to Google Account settings
2. Security -> 2-Step Verification (enable if not already)
3. App passwords -> Generate new app password
4. Select "Mail" and "Other (Custom name)"
5. Copy the 16-character password

### How to Get Pinata JWT:
1. Sign up at https://pinata.cloud (free account)
2. Go to API Keys
3. Click "New Key"
4. Enable "pinFileToIPFS" permission
5. Copy the JWT token

## Step 3: Start MongoDB

Make sure MongoDB is running:

```bash
# Check if MongoDB is running
mongosh

# If not running, start it:
# On Ubuntu/Linux:
sudo systemctl start mongod

# On macOS with Homebrew:
brew services start mongodb-community

# On Windows:
# Start MongoDB service from Services panel
```

## Step 4: Seed the Database

This creates the super admin account and sample organizations:

```bash
node scripts/seed.js
```

**Expected Output:**
```
MongoDB Connected
Starting database seed...

Super Admin created: admin@example.com
Organization created: University One
Organization created: University Two
Branch created: Computer Science Engineering in University One
Branch created: Electronics and Communication Engineering in University One
Branch created: Computer Science Engineering in University Two

Database seeding completed successfully!

Super Admin Credentials:
Email: admin@example.com
Password: Admin@123

You can now start the server and login as super admin.
```

## Step 5: Start the Backend Server

```bash
npm start
```

**For development with auto-reload:**
```bash
npm run dev
```

**Expected Output:**
```
╔═══════════════════════════════════════════════════════════╗
║   Student Academic Records Blockchain System - Backend   ║
║                                                           ║
║   Server running on port 5000                            ║
║   Environment: development                               ║
║   Database: Connected                                    ║
║                                                           ║
║   API Documentation: http://localhost:5000/health        ║
╚═══════════════════════════════════════════════════════════╝

MongoDB Connected: localhost
```

## Step 6: Test the Backend

Open a new terminal and test:

```bash
# Health check
curl http://localhost:5000/health

# Get organizations
curl http://localhost:5000/api/organizations

# Login as super admin
curl -X POST http://localhost:5000/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{
    "email": "admin@example.com",
    "password": "Admin@123"
  }'
```

## Troubleshooting

### MongoDB Connection Error
```
Error: connect ECONNREFUSED 127.0.0.1:27017
```
**Solution:** Make sure MongoDB is running

### Email Sending Error
```
Error: Invalid login
```
**Solution:** 
- Check Gmail credentials
- Make sure you're using an App Password, not your regular password
- Enable 2-Step Verification in Google Account

### Port Already in Use
```
Error: listen EADDRINUSE: address already in use :::5000
```
**Solution:** 
- Change PORT in `.env` to a different port (e.g., 5001)
- Or kill the process using port 5000:
  ```bash
  # Find process
  lsof -i :5000
  # Kill it
  kill -9 <PID>
  ```

## API Endpoints

Once running, you can access:

- **Health Check:** `GET http://localhost:5000/health`
- **Auth:** `POST http://localhost:5000/api/auth/*`
- **Organizations:** `GET http://localhost:5000/api/organizations`
- **Super Admin:** `http://localhost:5000/api/super-admin/*`
- **Org Admin:** `http://localhost:5000/api/org-admin/*`
- **Student:** `http://localhost:5000/api/student/*`

## Next Steps

1. Backend is running
2. Set up Frontend (see FRONTEND_SETUP.md)
3. Configure Hyperledger Fabric network
4. Start building UI pages
