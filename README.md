# Student Academic Records Blockchain System

A comprehensive blockchain-based student academic records management system with role-based access control, email verification, and multi-organization support.

## Overview

This system provides a secure, decentralized platform for managing student academic records using blockchain technology (Ganache/Ethereum). It features a complete workflow from certificate upload to blockchain verification, with support for multiple organizations and branches.

## Key Features

### Authentication & Security
- Email-based signup with verification
- Password validation (min 8 chars, 1 uppercase, 1 number, 1 special character)
- JWT-based authentication
- Password reset via email
- Role-based access control

### User Roles

**Super Admin**
- Approve/reject organization admin accounts
- View all organizations, branches, and students
- Create new organizations and branches
- Full system oversight

**Organization Branch Admin**
- Approve/reject student accounts in their branch
- Validate academic records with sloppy quorum (majority vote)
- Handle migration requests to their branch
- View students in their branch

**Student**
- Upload academic certificates to IPFS
- Track approval progress (e.g., "2/3 admins approved")
- Grant/revoke read-only access to admins
- Request migration to different org/branch
- View all their academic records
- Verify certificates on blockchain

### Core Workflows

**Sloppy Quorum Approval System**
- Academic records require majority approval (>50%) from branch admins
- Example: 3 admins -> 2 must approve, 4 admins -> 3 must approve
- Real-time progress tracking

**File Upload & Validation**
- Files stored on IPFS (Pinata) for decentralized storage
- SHA-256 hash for duplicate detection
- Prevents re-uploading already approved, rejected, or pending files
- Only commits to blockchain after majority approval

**Blockchain Verification**
- Cryptographic verification of certificates
- Prevents fake transaction hashes
- Immutable proof of authenticity
- Public verification without login

## Technology Stack

**Backend:**
- Node.js & Express.js
- MongoDB & Mongoose
- Ganache (Ethereum blockchain)
- Web3.js
- Nodemailer (Gmail)
- Pinata (IPFS)
- JWT & bcrypt

**Frontend:**
- React 18
- React Router v6
- Axios
- Modern CSS (Dark mode, Glassmorphism)

**Blockchain:**
- Ganache (Ethereum)
- Solidity 0.8.0
- Custom smart contracts

## Quick Start

### Prerequisites
- Node.js (v16 or higher)
- MongoDB (v5 or higher)
- Ganache
- Gmail account (for email verification)
- Pinata account (for IPFS storage)

### Installation

1. **Clone the repository**
   ```bash
   git clone https://github.com/pradyumnamohan/Beta2.0.git
   cd Beta2.0
   ```

2. **Backend Setup**
   ```bash
   cd backend
   npm install
   cp .env.example .env
   # Edit .env with your configuration
   node scripts/seed.js
   npm start
   ```

3. **Frontend Setup**
   ```bash
   cd frontend
   npm install
   echo "REACT_APP_API_URL=http://localhost:5000/api" > .env
   npm start
   ```

4. **Blockchain Setup**
   ```bash
   # Start Ganache
   ganache --port 8545 --deterministic &
   
   # Deploy smart contract
   cd backend
   node setupBlockchain.js
   ```

### Default Login
- **Email:** admin@example.com
- **Password:** Admin@123

## Documentation

Detailed documentation is available in the `Documentations and setups` folder:

- **[QUICKSTART.md](Documentations%20and%20setups/QUICKSTART.md)** - Get started in 5 minutes
- **[BACKEND_SETUP.md](Documentations%20and%20setups/BACKEND_SETUP.md)** - Complete backend setup guide
- **[FRONTEND_SETUP.md](Documentations%20and%20setups/FRONTEND_SETUP.md)** - Frontend configuration
- **[BLOCKCHAIN_STATUS.md](Documentations%20and%20setups/BLOCKCHAIN_STATUS.md)** - Blockchain integration status
- **[BLOCKCHAIN_SECURITY.md](Documentations%20and%20setups/BLOCKCHAIN_SECURITY.md)** - Security features
- **[EMAIL_IPFS_CONFIG.md](Documentations%20and%20setups/EMAIL_IPFS_CONFIG.md)** - Email and IPFS setup
- **[MONGODB_SETUP.md](Documentations%20and%20setups/MONGODB_SETUP.md)** - MongoDB installation guide
- **[VERIFY_CERTIFICATES.md](Documentations%20and%20setups/VERIFY_CERTIFICATES.md)** - Certificate verification guide

## Project Structure

```
Beta2.0/
├── backend/                 # Node.js/Express backend
│   ├── models/             # MongoDB models
│   ├── routes/             # API routes
│   ├── middleware/         # Auth & role check
│   ├── utils/              # Utilities (IPFS, email, blockchain)
│   └── scripts/            # Database seed scripts
│
├── frontend/               # React frontend
│   ├── src/
│   │   ├── pages/         # Dashboard pages
│   │   ├── components/    # Reusable components
│   │   ├── context/       # Auth context
│   │   └── utils/         # API utilities
│   └── public/
│
├── blockchain/             # Smart contracts
│   └── AcademicRecords.sol
│
└── Documentations and setups/  # Detailed documentation
```

## API Endpoints

### Authentication
- `POST /api/auth/signup` - Register user
- `POST /api/auth/login` - Login
- `GET /api/auth/verify-email/:token` - Verify email
- `POST /api/auth/forgot-password` - Request password reset
- `POST /api/auth/reset-password/:token` - Reset password

### Super Admin
- `GET /api/super-admin/admin-requests` - Pending admin approvals
- `POST /api/super-admin/approve-admin/:userId` - Approve admin
- `GET /api/super-admin/dashboard` - Dashboard data

### Org Admin
- `GET /api/org-admin/student-requests` - Pending student approvals
- `POST /api/org-admin/approve-student/:userId` - Approve student
- `GET /api/org-admin/pending-records` - Records pending approval
- `POST /api/org-admin/approve-record/:recordId` - Approve record
- `POST /api/org-admin/reject-record/:recordId` - Reject record

### Student
- `POST /api/student/upload-record` - Upload academic record
- `GET /api/student/records` - Get all records
- `POST /api/student/grant-access/:recordId/:adminId` - Grant access
- `POST /api/student/verify-blockchain/:recordId` - Verify certificate

## Security Features

- Password hashing with bcrypt
- JWT token authentication
- Email verification required before login
- Account approval required (except super admin)
- Role-based route protection
- File hash verification
- Branch-specific access control
- Cryptographic blockchain verification
- Prevention of fake transaction hashes

## Team

This project is developed and maintained by:
- **Pradyumna Mohan**
- **Pooja Karnam**
- **Prajwal Athreyas S**

## License

**Copyright © 2025 Pradyumna Mohan, Pooja Karnam, Prajwal Athreyas S. All Rights Reserved.**

This is proprietary software. Unauthorized copying, modification, distribution, or use of this software, via any medium, is strictly prohibited without explicit written permission from the copyright holders.

For licensing inquiries or permissions, please contact the project team.

## Support

For issues and questions, please refer to the documentation in the `Documentations and setups` folder or create an issue on GitHub.

---

**Built using Ganache, React, and Node.js**
