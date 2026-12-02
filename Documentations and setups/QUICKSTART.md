# Quick Start Guide

## Complete Setup in 5 Minutes

### 1. Backend Setup (2 minutes)

```bash
# Navigate to backend
cd backend

# Install dependencies
npm install

# Create .env file
cp .env.example .env

# Edit .env - REQUIRED: Set these values
# - MONGODB_URI (if not using default)
# - EMAIL_USER (your Gmail)
# - EMAIL_PASSWORD (Gmail app password)
# - PINATA_JWT (from pinata.cloud)
# - JWT_SECRET (any random string, min 32 chars)

# Seed database
node scripts/seed.js

# Start backend
npm start
```

**Backend should now be running on http://localhost:5000**

### 2. Frontend Setup (1 minute)

```bash
# Navigate to frontend (open new terminal)
cd frontend

# Install dependencies
npm install

# Create .env file
echo "REACT_APP_API_URL=http://localhost:5000/api" > .env

# Start frontend
npm start
```

**Frontend should now be running on http://localhost:3000**

### 3. Test It! (1 minute)

1. Open browser: http://localhost:3000
2. You'll see the login page (placeholder)
3. Test backend API:
   ```bash
   curl http://localhost:5000/health
   ```

### 4. Login as Super Admin (1 minute)

**Default Credentials:**
- Email: `admin@example.com`
- Password: `Admin@123`

Test login via API:
```bash
curl -X POST http://localhost:5000/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"admin@example.com","password":"Admin@123"}'
```

## What's Working

**Backend API** - All 18 endpoints functional
**Database** - MongoDB with seeded data
**Authentication** - JWT tokens, email verification
**File Upload** - IPFS integration ready
**Blockchain** - Chaincode ready for deployment
**Frontend** - React app with routing

## What Needs Configuration

**Gmail** - For email verification (get app password)
**Pinata** - For IPFS storage (free account at pinata.cloud)
**Hyperledger Fabric** - Network deployment (optional for testing)

## Minimal .env for Testing

**Backend `.env`:**
```env
MONGODB_URI=mongodb://localhost:27017/student_records_blockchain
JWT_SECRET=change_this_to_a_random_32_character_string_for_production
EMAIL_USER=your_email@gmail.com
EMAIL_PASSWORD=your_gmail_app_password
PINATA_JWT=your_pinata_jwt_token
SUPER_ADMIN_EMAIL=admin@example.com
SUPER_ADMIN_PASSWORD=Admin@123
```

**Frontend `.env`:**
```env
REACT_APP_API_URL=http://localhost:5000/api
```

## Common Issues

**MongoDB not running:**
```bash
sudo systemctl start mongod  # Linux
brew services start mongodb-community  # macOS
```

**Port 5000 in use:**
Change `PORT=5001` in backend `.env`

**Port 3000 in use:**
Press `Y` when prompted to use different port

## Next Steps

1. **Configure Email & IPFS** - See BACKEND_SETUP.md
2. **Implement UI Pages** - See FRONTEND_SETUP.md
3. **Deploy Fabric Network** - See fabric-network/scripts/setup-network.sh
4. **Build Features** - Start with Login page

## File Structure

```
Beta2.0/
├── backend/              ← Start here
│   ├── .env             ← Configure this
│   └── server.js        ← Entry point
├── frontend/            ← Then here
│   ├── .env             ← Configure this
│   └── src/App.jsx      ← Entry point
├── BACKEND_SETUP.md     ← Detailed backend guide
├── FRONTEND_SETUP.md    ← Detailed frontend guide
└── README.md            ← Full documentation
```

## Support

- **Backend Issues:** See BACKEND_SETUP.md
- **Frontend Issues:** See FRONTEND_SETUP.md
- **Full Documentation:** See README.md
- **Implementation Guide:** See walkthrough.md (in .gemini folder)
