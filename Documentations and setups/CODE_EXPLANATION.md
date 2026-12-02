# Beta2.0 Code Explanation

This document provides a comprehensive explanation of every code file in the Beta2.0 academic records blockchain application.

---

## Table of Contents

1. [Backend Files](#backend-files)
   - [Server & Configuration](#server--configuration)
   - [Models](#models)
   - [Routes](#routes)
   - [Middleware](#middleware)
   - [Utils](#utils)
   - [Blockchain Scripts](#blockchain-scripts)
2. [Frontend Files](#frontend-files)
   - [Components](#components)
   - [Pages](#pages)
   - [Services](#services)
3. [Blockchain](#blockchain)
4. [Configuration Files](#configuration-files)

---

## Backend Files

### Server & Configuration

#### `backend/server.js`

**Purpose**: Main Express server entry point

**Key Functionality**:
- Initializes Express application with middleware (CORS, JSON parsing, cookie parser)
- Connects to MongoDB database
- Sets up API routes for authentication, organizations, students, admins
- Configures file upload handling with multer (10MB limit)
- Serves uploaded files statically from `/uploads` endpoint
- Starts server on port 5000 (or PORT from environment)
- Handles graceful shutdown on SIGINT/SIGTERM

**Important Details**:
- CORS enabled for `http://localhost:3000` (frontend)
- Cookie parsing enabled for JWT authentication
- File uploads stored in `./uploads` directory
- Error handling for database connection failures

---

#### `backend/config/db.js`

**Purpose**: MongoDB connection configuration

**Key Functionality**:
- Exports `connectDB()` function using Mongoose
- Connects to MongoDB using `MONGO_URI` from environment variables
- Uses modern connection options (no deprecated warnings)
- Logs success/failure messages
- Exits process on connection failure

**Important Details**:
- Connection string should be in `.env` file
- Uses `useNewUrlParser` and `useUnifiedTopology` options

---

### Models

#### `backend/models/User.js`

**Purpose**: User schema for authentication and authorization

**Schema Fields**:
- `name`: String, required - User's full name
- `email`: String, required, unique, lowercase - User email
- `password`: String, required - Hashed password
- `role`: Enum ['student', 'orgAdmin', 'superAdmin'] - User role
- `organization`: ObjectId reference to Organization - User's org
- `branch`: ObjectId reference to Branch - User's branch (for students)
- `isVerified`: Boolean, default false - Email verification status
- `verificationToken`: String - Token for email verification
- `verificationExpires`: Date - Expiration time for verification token
- `createdAt`: Date, auto-generated

**Methods**:
- `matchPassword(enteredPassword)`: Compares entered password with hashed password using bcrypt

**Hooks**:
- Pre-save hook: Hashes password with bcrypt (salt rounds: 10) if password is modified

**Important Details**:
- Passwords are never stored in plain text
- Email verification required for account activation
- Role-based access control (RBAC) implemented

---

#### `backend/models/Organization.js`

**Purpose**: Organization/University schema

**Schema Fields**:
- `name`: String, required, unique - Organization name
- `email`: String, required, unique - Organization contact email
- `address`: String, required - Physical address
- `contactNumber`: String, required - Contact phone number
- `website`: String - Organization website URL
- `registrationNumber`: String, unique - Official registration number
- `isApproved`: Boolean, default false - Super admin approval status
- `createdAt`: Date, auto-generated

**Important Details**:
- Organizations must be approved by super admin before use
- Unique registration number ensures no duplicate organizations
- Used for multi-tenancy in the application

---

#### `backend/models/Branch.js`

**Purpose**: Academic branch/department schema

**Schema Fields**:
- `name`: String, required - Branch name (e.g., "Computer Science")
- `code`: String, required - Branch code (e.g., "CS")
- `organization`: ObjectId reference to Organization - Parent organization
- `createdAt`: Date, auto-generated

**Indexes**:
- Compound unique index on `[organization, code]` - Ensures unique branch codes per organization

**Important Details**:
- Branches are organization-specific
- Students are assigned to specific branches
- Branch codes must be unique within an organization

---

#### `backend/models/AcademicRecord.js`

**Purpose**: Academic certificate/record schema

**Schema Fields**:
- `student`: ObjectId reference to User - Student who owns the record
- `organization`: ObjectId reference to Organization - Issuing organization
- `branch`: ObjectId reference to Branch - Student's branch
- `certificateType`: String, required - Type of certificate (e.g., "Degree", "Transcript")
- `issueDate`: Date, required - When certificate was issued
- `fileHash`: String, required, unique - SHA-256 hash of the uploaded file
- `ipfsHash`: String - IPFS hash where file is stored
- `blockchainTxHash`: String - Ethereum transaction hash
- `blockchainRecordId`: Number - ID in smart contract
- `status`: Enum ['pending', 'approved', 'rejected'] - Approval status
- `isOnBlockchain`: Boolean, default false - Whether migrated to blockchain
- `metadata`: Object - Additional certificate data (grades, CGPA, etc.)
- `createdAt`: Date, auto-generated
- `updatedAt`: Date, auto-updated

**Important Details**:
- File hash ensures document integrity (tamper detection)
- IPFS provides decentralized storage
- Blockchain provides immutable verification
- Three-stage lifecycle: pending -> approved -> blockchain migration

---

#### `backend/models/MigrationRequest.js`

**Purpose**: Tracks blockchain migration requests for offline resilience

**Schema Fields**:
- `recordId`: ObjectId reference to AcademicRecord - Record to migrate
- `status`: Enum ['pending', 'processing', 'completed', 'failed'] - Migration status
- `attempts`: Number, default 0 - Number of migration attempts
- `lastAttempt`: Date - Timestamp of last attempt
- `error`: String - Error message if migration failed
- `createdAt`: Date, auto-generated
- `updatedAt`: Date, auto-updated

**Important Details**:
- Implements offline queue system for blockchain operations
- Retries failed migrations automatically
- Tracks migration history for debugging

---

### Routes

#### `backend/routes/auth.js`

**Purpose**: Authentication endpoints

**Endpoints**:

1. **POST `/register`** - User registration
   - Body: `{ name, email, password, role, organization, branch? }`
   - Validates password strength (uppercase, number, special char)
   - Creates user with verification token
   - Sends verification email
   - Returns: `{ message, userId }`

2. **POST `/login`** - User login
   - Body: `{ email, password }`
   - Checks if user exists and email is verified
   - Validates password
   - Generates JWT token (30 days expiry)
   - Sets HTTP-only cookie
   - Returns: `{ _id, name, email, role, organization, branch, token }`

3. **POST `/logout`** - User logout
   - Clears JWT cookie
   - Returns: `{ message: 'Logged out successfully' }`

4. **GET `/verify-email/:token`** - Email verification
   - Verifies token and expiration
   - Marks user as verified
   - Returns: `{ message: 'Email verified successfully' }`

**Security Features**:
- Password hashing with bcrypt
- JWT tokens stored in HTTP-only cookies
- Email verification required
- Password strength validation

---

#### `backend/routes/student.js`

**Purpose**: Student-specific endpoints

**Middleware**: `protect` (authentication required)

**Endpoints**:

1. **POST `/upload`** - Upload academic record
   - Requires file upload (multer middleware)
   - Body: `{ certificateType, issueDate, metadata }`
   - Calculates SHA-256 file hash
   - Uploads file to IPFS (Pinata)
   - Creates academic record with status 'pending'
   - Returns: `{ message, record }`

2. **GET `/records`** - Get student's records
   - Returns all academic records for logged-in student
   - Populates organization and branch details
   - Returns: `{ records: [...] }`

**Important Details**:
- File hash ensures document integrity
- IPFS provides decentralized storage
- Records start as 'pending' until org admin approves

---

#### `backend/routes/orgAdmin.js`

**Purpose**: Organization admin endpoints

**Middleware**: `protect`, `roleCheck(['orgAdmin'])`

**Endpoints**:

1. **GET `/pending-records`** - Get pending records
   - Returns records with status 'pending' for admin's organization
   - Populates student, organization, branch details
   - Returns: `{ records: [...] }`

2. **POST `/approve-record/:id`** - Approve a record
   - Validates record belongs to admin's organization
   - Updates status to 'approved'
   - Queues for blockchain migration
   - Returns: `{ message, record }`

3. **POST `/reject-record/:id`** - Reject a record
   - Body: `{ reason }` (optional)
   - Updates status to 'rejected'
   - Returns: `{ message, record }`

4. **POST `/create-branch`** - Create new branch
   - Body: `{ name, code }`
   - Creates branch for admin's organization
   - Returns: `{ message, branch }`

5. **GET `/branches`** - Get organization's branches
   - Returns all branches for admin's organization
   - Returns: `{ branches: [...] }`

**Important Details**:
- Only org admins can approve/reject records
- Approval triggers blockchain migration queue
- Branch creation restricted to org admins

---

#### `backend/routes/superAdmin.js`

**Purpose**: Super admin endpoints

**Middleware**: `protect`, `roleCheck(['superAdmin'])`

**Endpoints**:

1. **GET `/pending-organizations`** - Get pending organizations
   - Returns organizations with `isApproved: false`
   - Returns: `{ organizations: [...] }`

2. **POST `/approve-organization/:id`** - Approve organization
   - Updates `isApproved: true`
   - Returns: `{ message, organization }`

3. **POST `/reject-organization/:id`** - Reject organization
   - Deletes organization from database
   - Returns: `{ message }`

4. **GET `/all-records`** - Get all records (system-wide)
   - Returns all academic records across all organizations
   - Populates student, organization, branch details
   - Returns: `{ records: [...] }`

**Important Details**:
- Super admin has system-wide access
- Can approve/reject organizations
- Can view all records across all organizations

---

#### `backend/routes/organization.js`

**Purpose**: Organization management endpoints

**Endpoints**:

1. **POST `/register`** - Register new organization
   - Body: `{ name, email, address, contactNumber, website?, registrationNumber }`
   - Creates organization with `isApproved: false`
   - Returns: `{ message, organization }`

2. **GET `/`** - Get all approved organizations
   - Returns organizations with `isApproved: true`
   - Returns: `{ organizations: [...] }`

**Important Details**:
- Organizations require super admin approval
- Public endpoint for listing approved organizations

---

#### `backend/routes/resendVerification.js`

**Purpose**: Resend email verification

**Endpoints**:

1. **POST `/resend-verification`** - Resend verification email
   - Body: `{ email }`
   - Generates new verification token
   - Sends new verification email
   - Returns: `{ message }`

**Important Details**:
- Allows users to request new verification email
- Updates verification token and expiration

---

### Middleware

#### `backend/middleware/auth.js`

**Purpose**: JWT authentication middleware

**Function**: `protect(req, res, next)`

**Functionality**:
- Extracts JWT token from cookies or Authorization header
- Verifies token using `JWT_SECRET`
- Decodes user ID from token
- Fetches user from database (excludes password)
- Attaches user to `req.user`
- Calls `next()` if authenticated

**Error Handling**:
- Returns 401 if no token provided
- Returns 401 if token is invalid/expired
- Returns 401 if user not found

**Important Details**:
- Supports both cookie and header-based authentication
- User object available in `req.user` for protected routes

---

#### `backend/middleware/roleCheck.js`

**Purpose**: Role-based authorization middleware

**Function**: `roleCheck(roles)` - Returns middleware function

**Parameters**:
- `roles`: Array of allowed roles (e.g., `['orgAdmin', 'superAdmin']`)

**Functionality**:
- Checks if `req.user.role` is in allowed roles
- Returns 403 if user doesn't have required role
- Calls `next()` if authorized

**Usage Example**:
```javascript
router.get('/admin-only', protect, roleCheck(['orgAdmin', 'superAdmin']), handler);
```

**Important Details**:
- Must be used after `protect` middleware
- Implements role-based access control (RBAC)

---

### Utils

#### `backend/utils/blockchainService.js`

**Purpose**: Blockchain interaction service using ethers.js

**Key Functions**:

1. **`getProvider()`** - Get Ethereum provider
   - Connects to Ganache at `http://127.0.0.1:7545`
   - Returns JsonRpcProvider instance

2. **`getContract()`** - Get smart contract instance
   - Reads contract ABI and address from `contract-config.json`
   - Creates contract instance with signer
   - Returns contract object

3. **`storeRecord(studentAddress, ipfsHash, issueDate, certificateType, metadata)`**
   - Stores academic record on blockchain
   - Calls `storeRecord()` function in smart contract
   - Waits for transaction confirmation
   - Returns transaction hash and record ID

4. **`getRecord(recordId)`** - Retrieve record from blockchain
   - Calls `getRecord()` function in smart contract
   - Returns record details (student, IPFS hash, timestamp, etc.)

5. **`verifyRecord(recordId, ipfsHash)`** - Verify record authenticity
   - Calls `verifyRecord()` function in smart contract
   - Returns boolean indicating if record is valid

6. **`getRecordsByStudent(studentAddress)`** - Get all records for a student
   - Calls `getRecordsByStudent()` function in smart contract
   - Returns array of record IDs

**Important Details**:
- Uses Ganache local blockchain (port 7545)
- Private key from environment variable `PRIVATE_KEY`
- Contract address and ABI from `contract-config.json`

---

#### `backend/utils/blockchainQueue.js`

**Purpose**: Offline queue system for blockchain operations

**Key Functions**:

1. **`addToQueue(recordId)`** - Add record to migration queue
   - Creates `MigrationRequest` with status 'pending'
   - Returns migration request object

2. **`processQueue()`** - Process pending migrations
   - Finds all pending migration requests
   - For each request:
     - Fetches academic record
     - Calls blockchain service to store record
     - Updates record with blockchain details
     - Marks migration as 'completed'
   - Handles errors and retries (max 3 attempts)
   - Runs every 5 minutes via cron job

3. **`startQueueProcessor()`** - Start background queue processor
   - Uses `node-cron` to run `processQueue()` every 5 minutes
   - Logs queue processing activity

**Important Details**:
- Provides resilience for offline blockchain operations
- Automatic retry mechanism (max 3 attempts)
- Background processing via cron job
- Error tracking for debugging

---

#### `backend/utils/emailService.js`

**Purpose**: Email sending service using Nodemailer

**Configuration**:
- Uses Gmail SMTP (smtp.gmail.com:587)
- Credentials from environment variables (`EMAIL_USER`, `EMAIL_PASS`)

**Key Functions**:

1. **`sendVerificationEmail(email, token)`** - Send email verification
   - Generates verification link
   - Sends HTML email with verification button
   - Returns info object

2. **`sendApprovalNotification(email, studentName, certificateType)`** - Notify student of approval
   - Sends email when record is approved
   - Includes certificate type and next steps

**Email Templates**:
- Professional HTML templates with styling
- Verification link expires in 24 hours
- Clear call-to-action buttons

**Important Details**:
- Requires Gmail app password (not regular password)
- TLS encryption enabled
- HTML email templates for better UX

---

#### `backend/utils/ipfs.js`

**Purpose**: IPFS file upload using Pinata

**Configuration**:
- Pinata API endpoint: `https://api.pinata.cloud/pinning/pinFileToIPFS`
- API credentials from environment variables (`PINATA_API_KEY`, `PINATA_SECRET_KEY`)

**Key Functions**:

1. **`uploadToIPFS(filePath)`** - Upload file to IPFS
   - Reads file from local path
   - Creates FormData with file
   - Sends to Pinata API
   - Returns IPFS hash (CID)

**Important Details**:
- Uses Pinata as IPFS pinning service
- Files are permanently stored on IPFS
- Returns content identifier (CID) for retrieval

---

#### `backend/utils/fileHash.js`

**Purpose**: Calculate SHA-256 hash of files

**Key Functions**:

1. **`calculateFileHash(filePath)`** - Calculate file hash
   - Creates read stream from file
   - Pipes through SHA-256 hash algorithm
   - Returns hexadecimal hash string

**Important Details**:
- Uses Node.js crypto module
- SHA-256 ensures collision resistance
- Used for tamper detection

---

#### `backend/utils/passwordValidator.js`

**Purpose**: Validate password strength

**Key Functions**:

1. **`validatePassword(password)`** - Validate password
   - Checks minimum length (8 characters)
   - Requires at least one uppercase letter
   - Requires at least one number
   - Requires at least one special character
   - Returns object: `{ isValid: boolean, message: string }`

**Validation Rules**:
- Minimum 8 characters
- At least 1 uppercase letter (A-Z)
- At least 1 number (0-9)
- At least 1 special character (!@#$%^&*(),.?":{}|<>)

**Important Details**:
- Used during user registration
- Enhances account security

---

#### `backend/utils/quorum.js`

**Purpose**: Quorum-based approval system (placeholder)

**Note**: This file appears to be a placeholder for future quorum-based approval functionality. Currently not actively used in the application.

---

#### `backend/utils/contract-config.json`

**Purpose**: Smart contract configuration

**Contents**:
```json
{
  "address": "0x...",
  "abi": [...]
}
```

- `address`: Deployed contract address on Ganache
- `abi`: Contract Application Binary Interface (function signatures)

**Important Details**:
- Generated during contract deployment
- Required for blockchain interactions
- Must be updated when contract is redeployed

---

### Blockchain Scripts

#### `backend/setupBlockchain.js`

**Purpose**: Deploy smart contract to Ganache

**Functionality**:
- Compiles Solidity contract using `solc`
- Deploys contract to Ganache blockchain
- Saves contract address and ABI to `contract-config.json`
- Logs deployment details

**Usage**:
```bash
node setupBlockchain.js
```

**Important Details**:
- Run once during initial setup
- Re-run if contract code changes
- Updates `contract-config.json` automatically

---

#### `backend/migrateToBlockchain.js`

**Purpose**: Manual migration script for approved records

**Functionality**:
- Finds all approved records not yet on blockchain
- For each record:
  - Stores on blockchain via `blockchainService`
  - Updates record with blockchain details
  - Marks as `isOnBlockchain: true`
- Logs migration results

**Usage**:
```bash
node migrateToBlockchain.js
```

**Important Details**:
- Manual migration tool
- Useful for bulk migrations
- Complements automatic queue system

---

#### `backend/queryBlockchain.js`

**Purpose**: Query blockchain records

**Functionality**:
- Retrieves record from blockchain by ID
- Displays record details
- Verifies record authenticity

**Usage**:
```bash
node queryBlockchain.js <recordId>
```

**Important Details**:
- Debugging and verification tool
- Directly queries smart contract
- Useful for testing blockchain integration

---

#### `backend/verifyRecord.js`

**Purpose**: Verify record authenticity

**Functionality**:
- Takes record ID and IPFS hash as input
- Calls blockchain verification function
- Returns verification result

**Usage**:
```bash
node verifyRecord.js <recordId> <ipfsHash>
```

**Important Details**:
- Public verification tool
- Can be used by third parties
- Proves record hasn't been tampered with

---

#### `backend/verifyBlockchainRecord.js`

**Purpose**: Cryptographically verify that a blockchain transaction hash belongs to a specific certificate

**Functionality**:
- Takes record ID and transaction hash as input
- Connects to Ganache blockchain
- Retrieves transaction details
- Decodes transaction input data
- Extracts embedded record ID from transaction
- **Cryptographically verifies** that the transaction's record ID matches the claimed record ID
- Prevents users from faking validity by using someone else's transaction hash

**Key Security Features**:
1. **Transaction Validation**:
   - Verifies transaction exists on blockchain
   - Checks transaction was successful (not failed)
   - Validates transaction is to the Academic Records contract
   - Confirms transaction is an `addRecord` call (function signature: `0x38136c3f`)

2. **Record ID Matching**:
   - Decodes transaction parameters using Web3.js ABI decoder
   - Extracts the actual record ID embedded in the transaction
   - Compares claimed record ID with actual record ID
   - Returns error if they don't match (prevents fake TX hashes)

3. **Data Extraction**:
   - Record ID
   - Student ID (hashed)
   - File Hash (IPFS CID) - **This is the key verification data**
   - Organization ID
   - Branch ID
   - Approvers list
   - Block number
   - Timestamp
   - Gas used

**Return Value**:
```javascript
{
  valid: true,
  verified: true,
  data: {
    recordId: "693ef78dad4947810e2e605e",
    studentId: "693eee444208041b690dd7b7",
    fileHash: "4a6da7a8e7d42cf42f8d6e02c08c7801a02d4f30770baea460e9a90bac860880",
    transactionHash: "0xf3aba81bf81932f06d35c5a0d07348b6f73df124f05f04035ef9bf844d41e7de",
    blockNumber: "2",
    timestamp: 1765780855,
    timestampFormatted: "12/15/2025, 12:10:55 PM",
    gasUsed: "329593",
    contractAddress: "0x11BB848bC3EBAf266bf187D412d3249d28C1f81D"
  }
}
```

**CLI Usage**:
```bash
node verifyBlockchainRecord.js <recordId> <txHash>

# Example:
node verifyBlockchainRecord.js 693ef78dad4947810e2e605e 0xf3aba81bf81932f06d35c5a0d07348b6f73df124f05f04035ef9bf844d41e7de
```

**API Endpoint**:
- **Route**: `POST /api/student/verify-blockchain/:recordId`
- **Body**: `{ transactionHash: "0x..." }`
- **Access**: Public (no authentication required)
- **Purpose**: Allows anyone to verify certificate authenticity

**Important Details**:
- **Prevents fake certificates**: Users cannot use someone else's transaction hash
- **Cryptographic proof**: Verification is based on blockchain data, not database
- **Public verification**: Anyone can verify without needing access to the system
- **BigInt handling**: Converts BigInt values to strings for JSON serialization
- **File hash visibility**: Shows the IPFS file hash for cross-referencing

**Security Benefits**:
-  Prevents using wrong transaction hash
-  Detects fake/invalid transactions  
-  Cryptographic proof of authenticity
-  Shows detailed blockchain data
-  Immutable verification (blockchain is source of truth)

---

#### `backend/decodeTransaction.js`

**Purpose**: Decode and display blockchain transaction data in human-readable format

**Functionality**:
- Takes transaction hash as input
- Retrieves transaction from Ganache
- Decodes transaction input data
- Displays certificate information in formatted output
- Shows transaction metadata (block number, gas used, timestamp)
- Displays emitted events

**Decoded Information**:
1. **Transaction Metadata**:
   - Transaction hash
   - Block number
   - Timestamp (formatted)
   - Gas used
   - Status (success/failed)

2. **Certificate Data**:
   - Record ID (MongoDB ObjectId)
   - Student ID (hashed)
   - Organization ID
   - Branch ID
   - **File Hash (IPFS CID)** 
   - Approved by (admin IDs)
   - Blockchain timestamp

3. **Events**:
   - RecordAdded event details
   - Event topics and data

**CLI Usage**:
```bash
node decodeTransaction.js <transactionHash>

# Example:
node decodeTransaction.js 0xf3aba81bf81932f06d35c5a0d07348b6f73df124f05f04035ef9bf844d41e7de
```

**Output Example**:
```
 TRANSACTION DECODER
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

 Transaction Hash:
   0xf3aba81bf81932f06d35c5a0d07348b6f73df124f05f04035ef9bf844d41e7de

 Block Number: 2
 Timestamp: 12/15/2025, 12:10:55 PM
 Gas Used: 329593
 Status: Success

 DECODED CERTIFICATE DATA:
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

 Record ID:       693ef78dad4947810e2e605e
 Student ID:      693eee444208041b690dd7b7
 Organization ID: org_693ef78d
 Branch ID:       branch_693ef78d
 File Hash:       4a6da7a8e7d42cf42f8d6e02c08c7801a02d4f30770baea460e9a90bac860880 
  Approved By:     693eec714208041b690dd66d
 Blockchain Time: 1765780855 (12/15/2025, 12:10:55 PM)

 This certificate is permanently stored on the blockchain!
```

**Important Details**:
- **User-friendly output**: Formatted with emojis and clear labels
- **File hash visibility**: Shows the IPFS CID for verification
- **Function signature detection**: Identifies `addRecord` calls (0x38136c3f)
- **Event decoding**: Shows RecordAdded events
- **Debugging tool**: Useful for verifying blockchain data

**Use Cases**:
1. **Manual verification**: Verify certificate data from command line
2. **Debugging**: Check what data was actually stored on blockchain
3. **Auditing**: Review blockchain transactions
4. **Cross-reference**: Compare blockchain data with database

---

#### `backend/scripts/seed.js`

**Purpose**: Database seeding script

**Functionality**:
- Creates sample data for testing:
  - Super admin user
  - Sample organization
  - Organization admin
  - Sample branch
  - Sample student
  - Sample academic records
- Useful for development and testing

**Usage**:
```bash
node scripts/seed.js
```

**Important Details**:
- Creates test data
- Passwords are hashed properly
- Includes all user roles

---

## Blockchain

#### `blockchain/AcademicRecords.sol`

**Purpose**: Solidity smart contract for academic records

**Contract**: `AcademicRecords`

**Structs**:

1. **`Record`**
   - `student`: address - Student's Ethereum address
   - `ipfsHash`: string - IPFS content identifier
   - `timestamp`: uint256 - Block timestamp
   - `certificateType`: string - Type of certificate
   - `metadata`: string - JSON metadata
   - `isValid`: bool - Validity flag

**State Variables**:
- `records`: mapping(uint256 => Record) - Record storage
- `recordCount`: uint256 - Total number of records
- `studentRecords`: mapping(address => uint256[]) - Student's record IDs

**Events**:
- `RecordStored`: Emitted when record is stored
- `RecordRevoked`: Emitted when record is revoked

**Functions**:

1. **`storeRecord(address _student, string memory _ipfsHash, uint256 _issueDate, string memory _certificateType, string memory _metadata)`**
   - Stores new academic record
   - Increments record count
   - Emits `RecordStored` event
   - Returns record ID

2. **`getRecord(uint256 _recordId)`** - View function
   - Returns record details
   - Public read access

3. **`verifyRecord(uint256 _recordId, string memory _ipfsHash)`** - View function
   - Verifies record authenticity
   - Checks if IPFS hash matches
   - Returns boolean

4. **`getRecordsByStudent(address _student)`** - View function
   - Returns array of record IDs for student
   - Useful for querying student's history

5. **`revokeRecord(uint256 _recordId)`**
   - Marks record as invalid
   - Emits `RecordRevoked` event
   - Only callable by contract owner (future enhancement)

**Important Details**:
- Immutable record storage
- Tamper-proof verification
- Event logging for transparency
- Gas-optimized storage patterns

---

## Frontend Files

### Main Application Files

#### `frontend/src/App.js`

**Purpose**: Main React application component with routing

**Key Features**:
- React Router for navigation
- Protected routes for authenticated users
- Role-based route access
- Context providers for global state

**Routes**:
- `/` - Home/Landing page
- `/login` - Login page
- `/register` - Registration page
- `/student-dashboard` - Student dashboard (protected)
- `/orgadmin-dashboard` - Org admin dashboard (protected)
- `/superadmin-dashboard` - Super admin dashboard (protected)
- `/verify-email/:token` - Email verification

**Important Details**:
- Uses `AuthContext` for authentication state
- Implements route guards based on user role
- Responsive navigation bar

---

#### `frontend/src/index.js`

**Purpose**: React application entry point

**Functionality**:
- Renders root React component
- Wraps app with providers
- Mounts to DOM element with id 'root'

---

#### `frontend/src/index.css`

**Purpose**: Global styles and CSS variables

**Features**:
- CSS custom properties for theming
- Global reset styles
- Typography settings
- Responsive design utilities
- Dark mode support (if implemented)

---

### Components

#### `frontend/src/components/Navbar.js`

**Purpose**: Navigation bar component

**Features**:
- Logo and branding
- Navigation links based on user role
- Login/Logout button
- User profile dropdown
- Responsive mobile menu

**Conditional Rendering**:
- Shows different links for students, org admins, super admins
- Displays user name when logged in
- Shows login button when logged out

---

#### `frontend/src/components/ProtectedRoute.js`

**Purpose**: Route guard component

**Functionality**:
- Checks if user is authenticated
- Optionally checks user role
- Redirects to login if not authenticated
- Redirects to home if wrong role
- Renders children if authorized

**Props**:
- `children`: Component to render if authorized
- `allowedRoles`: Array of allowed roles (optional)

---

### Pages

#### `frontend/src/pages/Home.js`

**Purpose**: Landing page

**Features**:
- Hero section with call-to-action
- Feature highlights
- Benefits of blockchain verification
- Links to login/register

---

#### `frontend/src/pages/Login.js`

**Purpose**: User login page

**Features**:
- Email and password input
- Form validation
- Error message display
- Remember me checkbox (optional)
- Link to registration page
- Link to resend verification email

**Functionality**:
- Calls `/api/auth/login` endpoint
- Stores JWT token in cookies
- Updates auth context
- Redirects based on user role

---

#### `frontend/src/pages/Register.js`

**Purpose**: User registration page

**Features**:
- Multi-step form or single form
- Fields: name, email, password, role, organization, branch
- Password strength indicator
- Form validation
- Error message display
- Link to login page

**Functionality**:
- Calls `/api/auth/register` endpoint
- Shows success message
- Prompts user to verify email
- Redirects to login after registration

---

#### `frontend/src/pages/StudentDashboard.js`

**Purpose**: Student dashboard with blockchain certificate verification

**Features**:
- Upload academic record form
- List of student's records with tabbed interface
- Record status indicators (pending, approved, rejected)
- View record details
- Download certificates from IPFS
- ** Blockchain verification with security features**
- Migration request system
- Approval progress tracking

**State Management**:
```javascript
const [records, setRecords] = useState([]);
const [verificationStatus, setVerificationStatus] = useState({});
const [verifyingRecords, setVerifyingRecords] = useState({});
const [activeTab, setActiveTab] = useState('records');
```

**Key Functions**:

1. **`fetchRecords()`** - Fetch student's academic records
   - Calls `/api/student/records`
   - Updates records state
   - Displays in tabbed interface

2. **`handleVerifyBlockchain(recordId, txHash)`** - **NEW: Blockchain Verification**
   - Takes record ID and transaction hash
   - Calls `/api/student/verify-blockchain/:recordId`
   - Sends transaction hash in request body
   - **Cryptographically verifies** the transaction belongs to the certificate
   - Updates verification status state
   - Shows detailed verification results

3. **`handleUploadSuccess()`** - Handle successful upload
   - Closes upload modal
   - Refreshes records list

4. **`handleMigrationSubmit()`** - Submit migration request
   - Calls `/api/student/request-migration`
   - Submits destination org/branch and reason

**Blockchain Verification UI**:

The dashboard now includes a **premium blockchain verification section** for approved certificates:

```jsx
{record.status === 'approved' && record.blockchainTxId && (
  <div className="blockchain-section">
    {/* Purple gradient background */}
    <div style={{ background: 'linear-gradient(135deg, #667eea 0%, #764ba2 100%)' }}>
      
      {/* Header with Verify button */}
      <span> On Blockchain</span>
      <button onClick={() => handleVerifyBlockchain(record._id, record.blockchainTxId)}>
         Verify
      </button>
      
      {/* Transaction hash display */}
      <div>TX: {record.blockchainTxId.substring(0, 20)}...</div>
      
      {/* Verification results */}
      {verificationStatus[record._id] && (
        <div className="verification-result">
          {/* Success: Green badge with details */}
          {verificationStatus[record._id].verified && (
            <>
              <div> Certificate verified on blockchain</div>
              <div>Record ID: {data.recordId}</div>
              <div>File Hash: {data.fileHash}...</div>
              <div>Block: #{data.blockNumber}</div>
              <div>Timestamp: {data.timestampFormatted}</div>
              <div> This certificate is cryptographically verified and cannot be faked!</div>
            </>
          )}
          
          {/* Failure: Red badge with error */}
          {!verificationStatus[record._id].verified && (
            <div> {error message}</div>
          )}
        </div>
      )}
    </div>
  </div>
)}
```

**Verification Features**:

1. **One-Click Verification**:
   - Click " Verify" button
   - Automatic API call to backend
   - Real-time verification results
   - Loading state during verification

2. **Security Validation**:
   -  Verifies transaction exists on blockchain
   -  Confirms transaction was successful
   -  Validates transaction is to correct contract
   -  **Cryptographically verifies record ID matches**
   -  Prevents using fake/wrong transaction hashes

3. **Detailed Information Display**:
   - Record ID (MongoDB ObjectId)
   - **File Hash (IPFS CID)** - Key verification data
   - Block number
   - Timestamp (formatted)
   - Security confirmation message

4. **Visual Design**:
   - **Purple gradient background** - Premium look
   - **Glassmorphism verify button** - Modern UI
   - **Green success badge** - Clear positive feedback
   - **Red error badge** - Clear negative feedback
   - **Responsive layout** - Works on all devices

**Security Benefits**:

The verification system prevents certificate fraud:

- **Before**: Users could copy any valid transaction hash and claim it's theirs
- **After**: System decodes the transaction, extracts the embedded record ID, and verifies it matches the certificate

**Example Verification Flow**:

1. Student clicks " Verify" on certificate "lol1"
2. Frontend sends: `POST /api/student/verify-blockchain/lol1` with `{ transactionHash: "0xf3aba..." }`
3. Backend:
   - Retrieves transaction from blockchain
   - Decodes transaction input data
   - Extracts actual record ID from transaction
   - Compares: "lol1" === "lol1" 
   - Returns verification data
4. Frontend displays:
   -  Certificate verified on blockchain
   - File Hash: 4a6da7a8e7d42cf42f8d6e02...
   - Block: #2
   - Timestamp: 12/15/2025, 12:10:55 PM
   -  This certificate is cryptographically verified!

**Tabbed Interface**:
- ** Academic Records** - View and manage certificates
- ** Migration Status** - Track migration requests

**API Endpoints Used**:
- `GET /api/student/records` - Fetch records
- `POST /api/student/upload-record` - Upload new record
- `POST /api/student/verify-blockchain/:recordId` - **NEW: Verify certificate**
- `POST /api/student/request-migration` - Request migration
- `GET /api/student/my-migration-status` - Get migration status

**Important Details**:
- **File hash visibility**: Shows IPFS CID after verification for cross-referencing
- **Public verification**: Verification endpoint is public (no auth required)
- **Immutable proof**: Verification is based on blockchain, not database
- **User-friendly**: One-click verification with clear visual feedback
- **Error handling**: Shows detailed error messages if verification fails

---

#### `frontend/src/pages/OrgAdminDashboard.js`

**Purpose**: Organization admin dashboard

**Features**:
- List of pending records
- Approve/reject buttons
- Create new branch form
- View organization's branches
- Record details modal

**Functionality**:
- Fetches pending records from `/api/orgadmin/pending-records`
- Calls `/api/orgadmin/approve-record/:id`
- Calls `/api/orgadmin/reject-record/:id`
- Creates branches via `/api/orgadmin/create-branch`
- Real-time updates after actions

---

#### `frontend/src/pages/SuperAdminDashboard.js`

**Purpose**: Super admin dashboard

**Features**:
- List of pending organizations
- Approve/reject organization buttons
- View all records across system
- System statistics
- Organization management

**Functionality**:
- Fetches pending orgs from `/api/superadmin/pending-organizations`
- Calls `/api/superadmin/approve-organization/:id`
- Calls `/api/superadmin/reject-organization/:id`
- Fetches all records from `/api/superadmin/all-records`
- System-wide analytics

---

#### `frontend/src/pages/VerifyEmail.js`

**Purpose**: Email verification page

**Features**:
- Extracts token from URL
- Calls verification endpoint
- Shows success/error message
- Redirects to login after verification

**Functionality**:
- Calls `/api/auth/verify-email/:token`
- Handles expired tokens
- Provides link to resend verification

---

### Services

#### `frontend/src/services/api.js`

**Purpose**: Axios API client configuration

**Features**:
- Base URL configuration
- Request interceptors (add auth token)
- Response interceptors (handle errors)
- Centralized error handling

**Configuration**:
- Base URL: `http://localhost:5000/api`
- Includes credentials (cookies)
- Automatic token attachment

---

#### `frontend/src/services/authService.js`

**Purpose**: Authentication service functions

**Functions**:
- `login(email, password)` - User login
- `register(userData)` - User registration
- `logout()` - User logout
- `verifyEmail(token)` - Email verification
- `resendVerification(email)` - Resend verification email
- `getCurrentUser()` - Get current user from token

---

#### `frontend/src/services/studentService.js`

**Purpose**: Student-specific API calls

**Functions**:
- `uploadRecord(formData)` - Upload academic record
- `getRecords()` - Get student's records
- `downloadCertificate(ipfsHash)` - Download from IPFS

---

#### `frontend/src/services/orgAdminService.js`

**Purpose**: Org admin API calls

**Functions**:
- `getPendingRecords()` - Get pending records
- `approveRecord(recordId)` - Approve record
- `rejectRecord(recordId, reason)` - Reject record
- `createBranch(branchData)` - Create branch
- `getBranches()` - Get organization's branches

---

#### `frontend/src/services/superAdminService.js`

**Purpose**: Super admin API calls

**Functions**:
- `getPendingOrganizations()` - Get pending organizations
- `approveOrganization(orgId)` - Approve organization
- `rejectOrganization(orgId)` - Reject organization
- `getAllRecords()` - Get all system records

---

### Context

#### `frontend/src/context/AuthContext.js`

**Purpose**: Global authentication state management

**State**:
- `user`: Current user object
- `isAuthenticated`: Boolean authentication status
- `loading`: Loading state

**Functions**:
- `login(userData)` - Set user and auth status
- `logout()` - Clear user and auth status
- `updateUser(userData)` - Update user details

**Features**:
- Persists auth state across page refreshes
- Provides auth state to entire app
- Centralized authentication logic

---

## Configuration Files

#### `backend/.env`

**Purpose**: Backend environment variables

**Variables**:
- `MONGO_URI` - MongoDB connection string
- `JWT_SECRET` - Secret key for JWT signing
- `EMAIL_USER` - Gmail address for sending emails
- `EMAIL_PASS` - Gmail app password
- `PINATA_API_KEY` - Pinata API key
- `PINATA_SECRET_KEY` - Pinata secret key
- `PRIVATE_KEY` - Ethereum private key for Ganache
- `BLOCKCHAIN_URL` - Ganache RPC URL (http://127.0.0.1:7545)

**Security**:
- Never commit to version control
- Use `.env.example` as template

---

#### `backend/package.json`

**Purpose**: Backend dependencies and scripts

**Dependencies**:
- `express` - Web framework
- `mongoose` - MongoDB ODM
- `bcryptjs` - Password hashing
- `jsonwebtoken` - JWT authentication
- `nodemailer` - Email sending
- `multer` - File upload handling
- `ethers` - Ethereum library
- `axios` - HTTP client
- `node-cron` - Cron job scheduler
- `dotenv` - Environment variables
- `cors` - CORS middleware
- `cookie-parser` - Cookie parsing

**Scripts**:
- `start`: `node server.js` - Start production server
- `dev`: `nodemon server.js` - Start development server with auto-reload

---

#### `frontend/package.json`

**Purpose**: Frontend dependencies and scripts

**Dependencies**:
- `react` - UI library
- `react-dom` - React DOM rendering
- `react-router-dom` - Routing
- `axios` - HTTP client
- `@testing-library/*` - Testing utilities

**Scripts**:
- `start` - Start development server (port 3000)
- `build` - Build production bundle
- `test` - Run tests
- `eject` - Eject from Create React App

---

## Summary

This application implements a complete academic records management system with blockchain verification:

**Backend Architecture**:
- RESTful API with Express.js
- MongoDB for off-chain data storage
- Ethereum (Ganache) for immutable record storage
- IPFS (Pinata) for decentralized file storage
- JWT authentication with role-based access control
- Email verification system
- Offline queue for blockchain resilience

**Frontend Architecture**:
- React with functional components and hooks
- React Router for navigation
- Context API for state management
- Protected routes with role-based access
- Responsive UI design

**Security Features**:
- Password hashing with bcrypt
- JWT token authentication
- HTTP-only cookies
- Email verification
- File integrity verification (SHA-256)
- Role-based authorization

**Blockchain Integration**:
- Smart contract for immutable storage
- IPFS for decentralized file storage
- Tamper-proof verification
- Event logging for transparency

**Key Workflows**:
1. Student uploads certificate -> Pending approval
2. Org admin approves -> Queued for blockchain
3. Background job migrates to blockchain
4. Record becomes immutable and verifiable
5. **NEW: Anyone can verify authenticity via blockchain with cryptographic proof**

---

##  Blockchain Verification Security System (NEW)

### Overview

The application now includes a **cryptographic verification system** that prevents certificate fraud by validating that blockchain transaction hashes actually belong to the claimed certificates.

### The Problem

**Before**: Users could potentially fake certificate validity by:
- Copying any valid transaction hash from the blockchain
- Claiming it belongs to their certificate
- No way to verify the transaction actually corresponds to that specific certificate

### The Solution

**Cryptographic Verification**: The system now:
1. Decodes blockchain transactions
2. Extracts the embedded record ID from the transaction data
3. Compares it with the claimed record ID
4. Returns detailed verification data including file hash

### Components

#### Backend Components

1. **`verifyBlockchainRecord.js`** - Core verification module
   - Connects to Ganache blockchain
   - Retrieves and decodes transactions
   - Validates transaction belongs to specific certificate
   - Returns verification data (file hash, timestamp, block number)

2. **`decodeTransaction.js`** - Transaction decoder utility
   - Human-readable transaction data display
   - Shows certificate information embedded in transactions
   - Useful for debugging and manual verification

3. **API Endpoint** - `POST /api/student/verify-blockchain/:recordId`
   - Public endpoint (no authentication required)
   - Takes transaction hash in request body
   - Returns verification result with detailed data
   - Handles BigInt serialization for JSON compatibility

#### Frontend Components

1. **StudentDashboard Verification UI**
   - Premium purple gradient blockchain section
   - One-click " Verify" button
   - Real-time verification results
   - Detailed information display (file hash, block, timestamp)
   - Visual feedback (green for success, red for failure)

2. **State Management**
   - `verificationStatus` - Stores verification results per record
   - `verifyingRecords` - Tracks loading state during verification
   - Automatic error handling and display

### Security Features

#### Transaction Validation
-  Verifies transaction exists on blockchain
-  Checks transaction was successful (not failed)
-  Validates transaction is to the Academic Records contract
-  Confirms transaction is an `addRecord` call (function signature: `0x38136c3f`)

#### Record ID Matching
-  Decodes transaction input data using Web3.js ABI decoder
-  Extracts actual record ID from transaction
-  Compares claimed record ID with actual record ID
-  Returns error if they don't match (prevents fake TX hashes)

#### Data Integrity
-  Shows file hash (IPFS CID) for cross-referencing
-  Displays block number (immutable reference)
-  Shows timestamp (when certificate was mined)
-  Provides gas used (transaction cost proof)

### User Experience

#### For Students
1. View approved certificate in dashboard
2. See blockchain section with transaction hash
3. Click " Verify" button
4. View verification results:
   -  Certificate verified on blockchain
   - Record ID
   - **File Hash** (IPFS CID)
   - Block number
   - Timestamp
   - Security confirmation message

#### For Verifiers (Third Parties)
1. Obtain certificate record ID and transaction hash
2. Use CLI tool or API endpoint
3. Receive cryptographic proof of authenticity
4. Cross-reference file hash with actual certificate file

### Technical Implementation

#### Function Signature Detection
```javascript
const methodSignature = tx.input.slice(0, 10);
// addRecord function signature: 0x38136c3f
if (methodSignature !== '0x38136c3f') {
    return { valid: false, error: 'Transaction is not an addRecord call' };
}
```

#### Transaction Decoding
```javascript
const decoded = web3.eth.abi.decodeParameters(
    ['string', 'string', 'string', 'string', 'string', 'string[]'],
    '0x' + tx.input.slice(10)
);

const txRecordId = decoded[0];  // Actual record ID from blockchain
const fileHash = decoded[4];     // IPFS file hash
```

#### Record ID Verification
```javascript
if (txRecordId !== recordId) {
    return {
        valid: false,
        error: 'Transaction hash does not belong to this certificate',
        details: {
            claimedRecordId: recordId,
            actualRecordId: txRecordId
        }
    };
}
```

### Benefits

1. **Prevents Certificate Fraud**
   - Users cannot use fake transaction hashes
   - Cryptographic proof required for verification
   - Blockchain is the source of truth

2. **Public Verification**
   - Anyone can verify certificates
   - No authentication required
   - Transparent and trustworthy

3. **Immutable Proof**
   - Verification based on blockchain data
   - Cannot be tampered with
   - Permanent record of authenticity

4. **User-Friendly**
   - One-click verification
   - Clear visual feedback
   - Detailed information display

5. **File Hash Visibility**
   - Shows IPFS CID after verification
   - Can cross-reference with actual file
   - Proves file hasn't been modified

### Documentation

Related documentation files:
- **BLOCKCHAIN_SECURITY.md** - Comprehensive security explanation
- **GANACHE_VERIFICATION.md** - How to view data in Ganache GUI
- **VERIFY_CERTIFICATES.md** - Certificate verification guide

### Future Enhancements

Potential improvements:
- QR code generation for easy verification
- Public verification portal (web interface)
- Batch verification for multiple certificates
- Integration with external verification services
- Mobile app for on-the-go verification

---

**Last Updated**: December 15, 2025
**Version**: 2.0 (with Blockchain Verification Security)

