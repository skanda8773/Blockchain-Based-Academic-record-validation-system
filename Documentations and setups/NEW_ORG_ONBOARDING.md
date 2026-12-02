# New Organization Onboarding Guide

##  Complete Checklist for New Organization

When a new university/organization joins your system, here's **everything** that happens:

---

##  Automatic (System Does This)

### 1. Organization & Branch Creation
**When:** First admin from new org signs up

**What happens automatically:**
```javascript
// Admin signs up with:
- Email: admin@stanford.edu
- Organization Code: STANFORD
- Branch Code: CS

// System automatically creates:
 Organization "STANFORD" in MongoDB
 Branch "CS" under STANFORD
 Admin account (pending approval)
```

**No manual configuration needed!**

### 2. Database Setup
**Automatically created in MongoDB:**
-  Organization document
-  Branch document  
-  Admin user document
-  Relationships linked

**No database scripts to run!**

### 3. Blockchain Integration
**Automatically works:**
-  Approved records stored on blockchain
-  Organization ID included in records
-  Branch ID included in records
-  No chaincode changes needed

**No blockchain reconfiguration!**

### 4. IPFS Storage
**Automatically works:**
-  Files uploaded to Pinata
-  Same IPFS account for all orgs
-  Files tagged with org metadata

**No IPFS setup per org!**

---

##  Manual Actions Required

### Super Admin Tasks

**Only 1 thing to do:**

```
1. Login to Super Admin dashboard
2. Go to "Admin Requests" tab
3. Find pending admin (e.g., admin@stanford.edu)
4. Click "Approve"
5. Done! 
```

**That's it!** The organization is now fully operational.

---

##  Complete Workflow Example

### Scenario: Stanford University Joins

#### Step 1: First Admin Signs Up
```
Admin fills signup form:
- Email: admin1@stanford.edu
- Password: Admin@123
- Role: Organization Admin
- Org Code: STANFORD
- Branch Code: CS

System creates:
 Organization "STANFORD"
 Branch "CS"
 Admin pending approval
```

#### Step 2: Email Verification
```
Admin receives verification email
Enters 6-digit code
Email verified 
```

#### Step 3: Super Admin Approval
```
Super Admin logs in
Sees pending request from admin1@stanford.edu
Clicks "Approve"
Admin approved 
```

#### Step 4: Admin Can Now Login
```
Admin logs in
Sees Org Admin dashboard
Can now:
- Approve students
- Review certificates
- Manage migrations
```

#### Step 5: More Admins Join (Optional)
```
admin2@stanford.edu signs up
- Same org: STANFORD
- Same branch: CS
- Joins existing organization 

Super Admin approves
Now have 2 admins for STANFORD/CS
```

#### Step 6: Students Join
```
student@stanford.edu signs up
- Org: STANFORD
- Branch: CS

Admin approves student
Student can upload certificates 
```

#### Step 7: Certificates Uploaded
```
Student uploads degree certificate
File -> Pinata IPFS 
Record -> MongoDB (pending) 

2 admins approve (sloppy quorum)
Record -> Blockchain 
Status: Approved 
```

---

##  What Gets Created Automatically

### MongoDB Collections Updated:
```javascript
// organizations collection
{
  _id: "org123",
  name: "STANFORD",
  code: "STANFORD",
  createdAt: "2024-12-14..."
}

// branches collection
{
  _id: "branch456",
  name: "CS",
  code: "CS",
  organizationId: "org123",
  createdAt: "2024-12-14..."
}

// users collection (admin)
{
  _id: "user789",
  email: "admin1@stanford.edu",
  role: "orgBranchAdmin",
  organizationId: "org123",
  branchId: "branch456",
  isApproved: false, // ← Super Admin approves
  isVerified: true
}
```

### No Configuration Files Changed!
-  No `.env` updates
-  No database migrations
-  No blockchain config
-  No IPFS setup
-  No code changes

---

##  Common Mistakes to Avoid

###  DON'T:
- Create organization manually in database
- Run any scripts
- Restart servers
- Change configuration files
- Deploy new code

###  DO:
- Just approve the admin in dashboard
- Let the system handle everything else

---

##  Verification Checklist

After approving new org admin, verify:

```bash
# 1. Check MongoDB
mongo
> use student_records_blockchain
> db.organizations.find({ code: "STANFORD" })
# Should see organization 

> db.branches.find({ code: "CS" })
# Should see branch 

> db.users.find({ email: "admin1@stanford.edu" })
# Should see admin with isApproved: true 

# 2. Test Login
# Admin should be able to login 

# 3. Test Student Approval
# Admin should see student requests 

# 4. Test Certificate Upload
# Student uploads -> Admin approves -> Blockchain 
```

---

##  Quick Reference Card

**For Super Admin:**
```
New Org Joins:
1. Approve admin request 
2. Done!

Time: 10 seconds
```

**For New Org Admin:**
```
After Approval:
1. Login 
2. Approve students 
3. Review certificates 
4. Everything works!

Time: Immediate
```

---

##  Summary

### What You Do:
1. **Approve admin** (1 click)

### What System Does Automatically:
1.  Creates organization in database
2.  Creates branch in database
3.  Links admin to org/branch
4.  Enables blockchain storage
5.  Enables IPFS uploads
6.  Enables multi-admin approval
7.  Enables migrations
8.  Enables all features

### Configuration Changes Needed:
**ZERO** 

---

##  Why It's So Simple

**Your system is multi-tenant by design:**
- All organizations share same database
- All organizations share same blockchain
- All organizations share same IPFS
- All organizations share same backend
- All organizations share same frontend

**Each organization is isolated by:**
- Organization ID in database
- Branch ID in database
- Role-based access control
- Data filtering in queries

**No per-organization infrastructure needed!**

---

##  Troubleshooting

**Issue:** Admin can't login after approval
- **Check:** Is `isApproved: true` in database?
- **Fix:** Re-approve in dashboard

**Issue:** Students can't see org/branch
- **Check:** Is organization created?
- **Fix:** Admin should signup first

**Issue:** Certificates not going to blockchain
- **Check:** Is chaincode server running?
- **Fix:** Start chaincode server (Terminal 3)

---

**Bottom line: Approve admin -> Everything else is automatic!** 
