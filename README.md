# VeriChain — Blockchain & Zero-Knowledge Academic Record Validation System

A privacy-preserving, tamper-proof academic credential management and verification platform built for **Visvesvaraya Technological University (VTU)** and its affiliated engineering colleges. Inspired by the **ZKBAR-V** (*Sensors* 2025) framework, VeriChain combines **Ethereum smart contracts (Ganache)**, **W3C-style Decentralized Identifiers (DIDs)**, **IPFS off-chain storage (Pinata)**, **SHA-256 tamper detection**, and **selective-disclosure Zero-Knowledge Proof assertions**.

---

## Overview

VeriChain establishes end-to-end cryptographic trust across universities, colleges, students, and external employers/recruiters:

- **VTU Multi-Tier Governance**: Top-level VTU Authority (`super_admin`) oversees new college affiliation approvals and institutional mergers, while Affiliated Colleges (`org_admin`) manage student USNs, quorum issuance, and transfers.
- **Privacy-Preserving Verification**: Employers verify student eligibility (`CGPA >= threshold`, degree match) via Zero-Knowledge assertions or DID lookups without exposing personal documents.
- **Timed & Audited Sharing**: Students generate expiring verification links (24-hour default or custom duration) with server-synced live countdowns, early revocation, and mandatory verifier identification logging.

---

## Key Features

### Role-Based Governance

**VTU Authority (`super_admin`)**
- Approve or reject new affiliated college & college admin registrations
- Monitor university-wide colleges, admins, students, and academic records
- Execute or approve **whole-college closure/merger data migrations** while preserving historical conferring college provenance

**Affiliated College (`org_admin`)**
- Approve or reject student enrollments and manage student rosters (USN, course, batch, phone)
- Generate official VTU-branded SVG credentials (**Degree**, **Provisional Degree**, **Transcript**) with CGPA, grade class, convocation batch, and `ERC-5192` soulbound metadata
- Enforce multi-admin quorum approval before on-chain anchoring and handle on-chain **revocation**
- Approve incoming student **college-to-college transfers** (mid-degree or post-graduation)

**Student Academic Wallet (`student`)**
- Interactive **Certificate Viewer** modal with one-click **Download Certificate** (`?download=1`), Print/Save PDF, and IPFS links
- Built-in **W3C DID** (`did:academic:...`) & scannable QR codes + live Ganache Ethereum proof check
- **Timed Share Links** (`24h` default or custom hours/minutes) with live countdowns, employer activation/view counts, and early revocation
- Real-time **Verifier Audit Trail** showing which organization, verifier, and reason inspected each credential
- **Account Profile Editor** (`Edit Profile` across all roles)

**Public Trust Gateway (`/verify`)**
- Accessible via shared/timed links with no login required (removed from admin & login portals)
- Three clean verification modes:
  1. **Student DID** — Full portfolio verification against Ethereum & IPFS
  2. **Zero-Knowledge Proof** — Selective eligibility checks (`minCgpa`, `requiredDegree`) with zero PII leakage
  3. **Tamper Check** — Drag-and-drop SHA-256 verification flagging even a 1-byte modification
- Enforces **mandatory Verifier Identification** (*Company / Institute / University Name*, *Verifier Full Name*, and *Reason*) on every verification route and timed link (`HTTP 410 Gone` on expiration/revocation)

---

## Technology Stack

- **Frontend**: React 18, React Router DOM, Axios, QRCodeSVG, custom dark-glass UI (`Dashboard.css`, `Auth.css`, `Navbar.css`)
- **Backend**: Node.js, Express.js, MongoDB & Mongoose, JWT, bcryptjs, Multer, Nodemailer
- **Blockchain**: Solidity `^0.8.0` (`blockchain/AcademicRecords.sol`), `solc`, Web3.js, Ganache (`PORT 8545`/`7545`), automatic offline transaction queue (`blockchainQueue.js`)
- **Decentralized Storage**: Pinata IPFS API with local certified file fallback

---

## Project Structure

```text
Blockchain-Based-Academic-record-validation-system/
├── blockchain/
│   └── AcademicRecords.sol          # Immutable record storage & on-chain revocation
├── backend/
│   ├── data/vtu_dataset.json        # Seed dataset (6 VTU colleges, admins, 19 students, credentials)
│   ├── models/                      # User, Organization, AcademicRecord, MigrationRequest, AuditEvent, VerificationShareLink
│   ├── routes/                      # auth.js, superAdmin.js, orgAdmin.js, student.js, verification.js
│   ├── scripts/
│   │   ├── seed.js
│   │   └── seedVtuDataset.js        # Idempotent VTU colleges, students & sample credentials seeder
│   ├── utils/                       # blockchainService.js, blockchainQueue.js, certificateSvg.js, ipfs.js
│   └── server.js
├── frontend/
│   ├── src/
│   │   ├── components/              # Navbar, ProfileModal, ApprovalProgress, MigrationStatus, ActionModal
│   │   ├── context/                 # AuthContext, ToastContext
│   │   ├── pages/                   # Login, Signup, SuperAdminDashboard, OrgAdminDashboard, StudentDashboard, PublicVerification
│   │   └── utils/                   # api.js, countdown.js
└── VeriChain_BMSCE_Presentation.pptx
```

---

## Quick Start

### Prerequisites
- **Node.js** (v16+)
- **Ganache** (CLI on port `8545` or GUI on `7545`)
- **MongoDB** (Atlas or local instance)

### Setup & Run

1. **Clone the repository**
   ```bash
   git clone https://github.com/skanda8773/Blockchain-Based-Academic-record-validation-system.git
   cd Blockchain-Based-Academic-record-validation-system
   ```

2. **Configure & start Blockchain (Ganache)**
   ```bash
   ganache --port 8545 --deterministic &
   ```

3. **Backend setup & VTU dataset seeding**
   ```bash
   npm --prefix backend install
   cp backend/.env.example backend/.env
   # Update backend/.env with your MONGODB_URI, JWT_SECRET, PINATA_JWT, and GANACHE_URL

   # Deploy smart contract (if not already deployed)
   node backend/setupBlockchain.js

   # Seed VTU colleges, admins, students, and sample credentials
   npm --prefix backend run seed:vtu

   # Start backend (port 5001)
   npm --prefix backend run dev
   ```

4. **Frontend setup**
   ```bash
   npm --prefix frontend install
   npm --prefix frontend start
   ```
   Open [http://localhost:3000](http://localhost:3000).

### Default Seeded Accounts (Password: `Admin@123`)
- **VTU Authority (Super Admin)**: `admin@example.com`
- **BMSCE College Admin**: `orgadmin@example.com`
- **Student (BMSCE)**: `student@example.com`
- **Pending College Demo (`PESCE`)**: `pesceadmin@example.com` (awaiting VTU Super Admin approval)

---

## Core API Endpoints

- **Auth & Profile**: `POST /api/auth/signup`, `POST /api/auth/verify-email`, `POST /api/auth/login`, `GET /api/auth/profile`, `PUT /api/auth/profile`
- **VTU Super Admin**: `GET /api/super-admin/dashboard`, `GET /api/super-admin/admin-requests`, `POST /api/super-admin/approve-admin/:userId`, `POST /api/super-admin/migrate-college`, `POST /api/super-admin/approve-org-admin-migration/:requestId`
- **College Org Admin**: `GET/POST/PUT/DELETE /api/org-admin/students`, `POST /api/org-admin/generate-certificate`, `POST /api/org-admin/approve-record/:recordId`, `POST /api/org-admin/revoke-record/:recordId`, `POST /api/org-admin/approve-migration/:requestId`
- **Student**: `GET /api/student/records`, `GET /api/student/identity`, `GET /api/student/verification-activity`, `POST/GET /api/student/share-links`, `DELETE /api/student/share-links/:linkId`, `POST /api/student/request-migration`
- **Public Verifier**: `POST /api/verify/did`, `POST /api/verify/zkp-assertion`, `POST /api/verify/file-tamper-check`, `GET /api/verify/share/:token`, `POST /api/verify/share/:token/verify`, `GET /api/verify/document/:recordId?download=1`
