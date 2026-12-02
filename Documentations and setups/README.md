# Student Academic Records Blockchain System

A comprehensive blockchain-based student academic records management system using **Hyperledger Fabric** with role-based access control, email verification, and multi-organization support.

## Features

### Authentication & Security
- Email-based signup with verification
- Password validation (min 8 chars, 1 uppercase, 1 number, 1 special character)
- JWT-based authentication
- Password reset via email
- Role-based access control

### User Roles

#### 1. Super Admin
- Approve/reject organization admin accounts
- View all organizations, branches, and students
- Create new organizations and branches
- Full system oversight

#### 2. Organization Branch Admin
- Approve/reject student accounts in their branch
- Validate academic records with **sloppy quorum** (majority vote)
- Handle migration requests to their branch
- View students in their branch

#### 3. Student
- Upload academic certificates to IPFS
- Track approval progress (e.g., "2/3 admins approved")
- Grant/revoke read-only access to admins
- Request migration to different org/branch
- View all their academic records

### Key Workflows

#### Sloppy Quorum Approval System
- Academic records require **majority approval** (>50%) from branch admins
- Example: 3 admins -> 2 must approve, 4 admins -> 3 must approve
- Applies to both academic records and migration requests
- Real-time progress tracking

#### File Upload & Validation
- Files stored on **IPFS** (Pinata) for decentralized storage
- SHA-256 hash for duplicate detection
- Prevents re-uploading:
  - Already approved files
  - Previously rejected files (unless modified)
  - Pending files
- Only commits to blockchain after majority approval

#### Migration System
- Students and admins can migrate between orgs/branches
- Requires majority approval from destination branch admins
- Academic records remain accessible after migration

## Architecture

```
├── backend/                 # Node.js/Express backend
│   ├── models/             # MongoDB models
│   ├── routes/             # API routes
│   ├── middleware/         # Auth & role check
│   ├── utils/              # Utilities (IPFS, email, quorum)
│   ├── fabric/             # Hyperledger Fabric integration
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
└── fabric-network/         # Hyperledger Fabric network
    ├── chaincode/         # Smart contracts
    ├── scripts/           # Network setup scripts
    └── connection-profiles/
```

## Getting Started

### Prerequisites

- **Node.js** (v16 or higher)
- **MongoDB** (v5 or higher)
- **Docker** & **Docker Compose** (for Hyperledger Fabric)
- **Hyperledger Fabric** binaries and Docker images
- **Pinata Account** (free IPFS service)
- **Gmail Account** (for email verification)

### 1. Clone Repository

```bash
cd Beta2.0
```

### 2. Backend Setup

```bash
cd backend
npm install
```

#### Configure Environment Variables

```bash
cp .env.example .env
```

Edit `.env` and configure:

```env
# MongoDB
MONGODB_URI=mongodb://localhost:27017/student_records_blockchain

# JWT
JWT_SECRET=your_secure_random_string_here

# Gmail (from Beta1.0)
EMAIL_USER=your_gmail@gmail.com
EMAIL_PASSWORD=your_gmail_app_password

# Pinata IPFS (Get from https://pinata.cloud)
PINATA_JWT=your_pinata_jwt_token

# Super Admin
SUPER_ADMIN_EMAIL=admin@example.com
SUPER_ADMIN_PASSWORD=Admin@123
```

#### Seed Database

```bash
node scripts/seed.js
```

This creates:
- Super admin account
- Sample organizations (University One, University Two)
- Sample branches (CSE, ECE)

#### Start Backend

```bash
npm start
# or for development
npm run dev
```

Backend runs on `http://localhost:5000`

### 3. Hyperledger Fabric Setup

```bash
cd ../fabric-network
```

#### Install Fabric Binaries

```bash
curl -sSL https://bit.ly/2ysbOFE | bash -s
```

#### Deploy Network

```bash
chmod +x scripts/setup-network.sh
./scripts/setup-network.sh
```

Follow the instructions to:
1. Start Fabric test network
2. Create channel
3. Deploy chaincode from `./chaincode` directory
4. Create admin identities in wallet

**Note**: For detailed Fabric setup, refer to [Hyperledger Fabric Documentation](https://hyperledger-fabric.readthedocs.io/en/latest/test_network.html)

### 4. Frontend Setup

```bash
cd ../frontend
npm install
```

#### Configure Frontend

Create `.env` file:

```env
REACT_APP_API_URL=http://localhost:5000/api
```

#### Start Frontend

```bash
npm start
```

Frontend runs on `http://localhost:3000`

## Usage

### Initial Login

1. Navigate to `http://localhost:3000`
2. Login as Super Admin:
   - Email: `admin@example.com`
   - Password: `Admin@123`

### Creating Organization Admins

1. As Super Admin, create organizations and branches
2. Users sign up as org_admin with org/branch selection
3. Super Admin approves org_admin accounts
4. Approved admins are added to branch admins array

### Student Workflow

1. Student signs up (requires branch to have at least one admin)
2. Branch admin approves student account
3. Student uploads academic certificate
4. File uploaded to IPFS, enters "pending" state
5. Branch admins vote (approve/reject)
6. When majority approves -> committed to blockchain
7. Student can grant read-only access to admins
8. Student can request migration to different org/branch

### Migration Workflow

1. Student/Admin requests migration
2. Destination branch admins receive request
3. Majority must approve
4. User's org/branch updated
5. Academic records remain accessible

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
- `POST /api/super-admin/reject-admin/:userId` - Reject admin
- `GET /api/super-admin/dashboard` - Dashboard data

### Org Admin
- `GET /api/org-admin/student-requests` - Pending student approvals
- `POST /api/org-admin/approve-student/:userId` - Approve student
- `GET /api/org-admin/pending-records` - Records pending approval
- `POST /api/org-admin/approve-record/:recordId` - Approve record
- `POST /api/org-admin/reject-record/:recordId` - Reject record
- `GET /api/org-admin/migration-requests` - Migration requests
- `POST /api/org-admin/approve-migration/:requestId` - Approve migration

### Student
- `POST /api/student/upload-record` - Upload academic record
- `GET /api/student/records` - Get all records
- `POST /api/student/grant-access/:recordId/:adminId` - Grant access
- `POST /api/student/request-migration` - Request migration
- `GET /api/student/migration-status` - Migration status

### Organizations
- `GET /api/organizations` - List all organizations
- `GET /api/organizations/:orgId/branches` - Get branches
- `POST /api/organizations` - Create organization (super admin)
- `POST /api/organizations/:orgId/branches` - Create branch (super admin)

## Security Features

- Password hashing with bcrypt
- JWT token authentication
- Email verification required before login
- Account approval required (except super admin)
- Role-based route protection
- File hash verification
- Branch-specific access control

## Technology Stack

**Backend:**
- Node.js & Express.js
- MongoDB & Mongoose
- Hyperledger Fabric SDK
- Nodemailer (Gmail)
- Pinata (IPFS)
- JWT & bcrypt

**Frontend:**
- React 18
- React Router v6
- Axios
- Modern CSS (Dark mode, Glassmorphism)

**Blockchain:**
- Hyperledger Fabric 2.2
- Custom chaincode (JavaScript)

## Notes

- Frontend pages (Login, Signup, Dashboards) are placeholder components
- Complete implementation requires additional UI components
- Hyperledger Fabric network setup requires manual configuration
- For production, update all environment variables and secrets
- Consider implementing additional features:
  - File preview
  - Notification system
  - Audit logs
  - Advanced search/filtering
  - Analytics dashboard

## Contributing

This is a comprehensive blockchain application. Future enhancements:
- Complete frontend UI implementation
- Mobile responsive design
- Real-time notifications
- Advanced analytics
- Multi-language support

## License

**Copyright © 2025 Pradyumna Mohan, Pooja Karnam, Prajwal Athreyas S. All Rights Reserved.**

This is proprietary software. Unauthorized copying, modification, distribution, or use of this software is strictly prohibited without explicit written permission from the copyright holders.

---

**Built using Hyperledger Fabric, React, and Node.js**
