# MongoDB Setup Guide for Student Records Blockchain System

## Quick Setup (Choose Your OS)

### Option 1: Ubuntu/Debian Linux

#### Step 1: Install MongoDB

```bash
# Import MongoDB public GPG key
curl -fsSL https://www.mongodb.org/static/pgp/server-7.0.asc | \
   sudo gpg -o /usr/share/keyrings/mongodb-server-7.0.gpg --dearmor

# Add MongoDB repository
echo "deb [ arch=amd64,arm64 signed-by=/usr/share/keyrings/mongodb-server-7.0.gpg ] https://repo.mongodb.org/apt/ubuntu jammy/mongodb-org/7.0 multiverse" | \
   sudo tee /etc/apt/sources.list.d/mongodb-org-7.0.list

# Update package list
sudo apt-get update

# Install MongoDB
sudo apt-get install -y mongodb-org

# Start MongoDB
sudo systemctl start mongod

# Enable MongoDB to start on boot
sudo systemctl enable mongod

# Check status
sudo systemctl status mongod
```

#### Step 2: Verify Installation

```bash
# Connect to MongoDB
mongosh

# You should see MongoDB shell
# Type 'exit' to quit
```

---

### Option 2: macOS

#### Step 1: Install MongoDB using Homebrew

```bash
# Install Homebrew if not already installed
# /bin/bash -c "$(curl -fsSL https://raw.githubusercontent.com/Homebrew/install/HEAD/install.sh)"

# Tap MongoDB formula
brew tap mongodb/brew

# Install MongoDB
brew install mongodb-community@7.0

# Start MongoDB
brew services start mongodb-community@7.0

# Verify it's running
brew services list | grep mongodb
```

#### Step 2: Verify Installation

```bash
# Connect to MongoDB
mongosh

# You should see MongoDB shell
# Type 'exit' to quit
```

---

### Option 3: Windows

#### Step 1: Download and Install

1. Download MongoDB Community Server from:
   https://www.mongodb.com/try/download/community

2. Run the installer (.msi file)

3. Choose "Complete" installation

4. Install MongoDB as a Service (check the box)

5. Install MongoDB Compass (optional GUI tool)

#### Step 2: Verify Installation

```powershell
# Open Command Prompt or PowerShell
mongosh

# You should see MongoDB shell
# Type 'exit' to quit
```

---

### Option 4: Docker (All Platforms)

#### Step 1: Run MongoDB in Docker

```bash
# Pull MongoDB image
docker pull mongo:7.0

# Run MongoDB container
docker run -d \
  --name mongodb \
  -p 27017:27017 \
  -v mongodb_data:/data/db \
  -e MONGO_INITDB_ROOT_USERNAME=admin \
  -e MONGO_INITDB_ROOT_PASSWORD=password123 \
  mongo:7.0

# Check if running
docker ps | grep mongodb
```

#### Step 2: Connect to MongoDB

```bash
# Using mongosh
mongosh "mongodb://admin:password123@localhost:27017"

# Or connect from another container
docker exec -it mongodb mongosh
```

---

## Configure for This Project

### Step 1: Create Database and User (Optional but Recommended)

```bash
# Connect to MongoDB
mongosh

# Switch to admin database
use admin

# Create a user for our application (optional for local dev)
db.createUser({
  user: "studentrecords",
  pwd: "securepassword123",
  roles: [
    { role: "readWrite", db: "student_records_blockchain" }
  ]
})

# Exit
exit
```

### Step 2: Update Backend .env

**For local MongoDB (no authentication):**
```env
MONGODB_URI=mongodb://localhost:27017/student_records_blockchain
```

**For MongoDB with authentication:**
```env
MONGODB_URI=mongodb://studentrecords:securepassword123@localhost:27017/student_records_blockchain
```

**For Docker MongoDB:**
```env
MONGODB_URI=mongodb://admin:password123@localhost:27017/student_records_blockchain?authSource=admin
```

### Step 3: Test Connection

```bash
cd backend

# Test MongoDB connection
node -e "
const mongoose = require('mongoose');
mongoose.connect('mongodb://localhost:27017/student_records_blockchain')
  .then(() => {
    console.log('MongoDB Connected Successfully!');
    process.exit(0);
  })
  .catch(err => {
    console.error('MongoDB Connection Failed:', err.message);
    process.exit(1);
  });
"
```

### Step 4: Seed the Database

```bash
# Make sure MongoDB is running
# Then run the seed script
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
```

---

## Verify Everything is Working

### 1. Check MongoDB is Running

```bash
# Linux/macOS
sudo systemctl status mongod  # Linux
brew services list | grep mongodb  # macOS

# Or check if port 27017 is listening
netstat -an | grep 27017
# Or
lsof -i :27017
```

### 2. View Database Contents

```bash
# Connect to MongoDB
mongosh

# Switch to our database
use student_records_blockchain

# Show all collections
show collections

# View users
db.users.find().pretty()

# View organizations
db.organizations.find().pretty()

# View branches
db.branches.find().pretty()

# Exit
exit
```

### 3. Start Backend Server

```bash
cd backend
npm start
```

**You should see:**
```
╔═══════════════════════════════════════════════════════════╗
║   Student Academic Records Blockchain System - Backend   ║
║                                                           ║
║   Server running on port 5000                            ║
║   Environment: development                               ║
║   Database: Connected                                    ║
╚═══════════════════════════════════════════════════════════╝

MongoDB Connected: localhost
```

---

## Troubleshooting

### Issue: MongoDB not starting

**Linux:**
```bash
# Check logs
sudo journalctl -u mongod -n 50

# Check if port is already in use
sudo lsof -i :27017

# Restart MongoDB
sudo systemctl restart mongod
```

**macOS:**
```bash
# Check logs
tail -f /usr/local/var/log/mongodb/mongo.log

# Restart
brew services restart mongodb-community
```

**Windows:**
```powershell
# Check Windows Services
services.msc
# Find "MongoDB Server" and restart it
```

### Issue: Connection refused

```bash
# Make sure MongoDB is running
mongosh

# If this fails, MongoDB is not running
# Start it using the commands above for your OS
```

### Issue: Authentication failed

```bash
# If using authentication, verify credentials
mongosh "mongodb://username:password@localhost:27017/database"

# Or disable authentication for local development
# Edit /etc/mongod.conf (Linux) or /usr/local/etc/mongod.conf (macOS)
# Comment out security section
```

### Issue: Port 27017 already in use

```bash
# Find what's using the port
sudo lsof -i :27017

# Kill the process
sudo kill -9 <PID>

# Or change MongoDB port in mongod.conf
```

---

## MongoDB Compass (GUI Tool)

### Install MongoDB Compass

Download from: https://www.mongodb.com/try/download/compass

### Connect to Database

1. Open MongoDB Compass
2. Connection string: `mongodb://localhost:27017`
3. Click "Connect"
4. Browse your `student_records_blockchain` database

---

## Quick Commands Reference

```bash
# Start MongoDB
sudo systemctl start mongod        # Linux
brew services start mongodb-community  # macOS
net start MongoDB                  # Windows

# Stop MongoDB
sudo systemctl stop mongod         # Linux
brew services stop mongodb-community   # macOS
net stop MongoDB                   # Windows

# Restart MongoDB
sudo systemctl restart mongod      # Linux
brew services restart mongodb-community  # macOS
net restart MongoDB                # Windows

# Check status
sudo systemctl status mongod       # Linux
brew services list                 # macOS
sc query MongoDB                   # Windows

# Connect to MongoDB shell
mongosh

# View databases
show dbs

# Use database
use student_records_blockchain

# View collections
show collections

# View documents
db.users.find()
db.organizations.find()
db.branches.find()
```

---

## Production Considerations

### 1. Enable Authentication

```bash
# Create admin user
mongosh
use admin
db.createUser({
  user: "admin",
  pwd: "strongpassword",
  roles: ["root"]
})
```

### 2. Configure mongod.conf

```yaml
# /etc/mongod.conf
security:
  authorization: enabled

net:
  bindIp: 127.0.0.1
  port: 27017
```

### 3. Backup Database

```bash
# Backup
mongodump --db student_records_blockchain --out /backup/

# Restore
mongorestore --db student_records_blockchain /backup/student_records_blockchain/
```

### 4. Use MongoDB Atlas (Cloud)

For production, consider MongoDB Atlas (free tier available):
1. Sign up at https://www.mongodb.com/cloud/atlas
2. Create free cluster
3. Get connection string
4. Update MONGODB_URI in .env

---

## Next Steps

1. MongoDB installed and running
2. Database seeded with initial data
3. Backend connected successfully
4. Configure Email (see EMAIL_IPFS_CONFIG.md)
5. Configure IPFS (see EMAIL_IPFS_CONFIG.md)
6. Start frontend and test!

---

## Support

If you encounter issues:
1. Check MongoDB logs
2. Verify port 27017 is not blocked
3. Ensure MongoDB service is running
4. Check .env MONGODB_URI is correct
5. Try connecting with mongosh first
