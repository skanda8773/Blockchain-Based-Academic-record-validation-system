# File Upload Validation - Testing Guide

##  How to Test if Validation is Working

The validation **IS** in place and happens in this exact order:

### Upload Flow:
```
1. User selects file
2. Frontend sends to /api/student/upload-record
3. Backend calculates file hash
4. Backend checks database for duplicates
5. IF duplicate found -> REJECT (no IPFS upload)
6. IF validation passes -> Upload to IPFS
7. IF IPFS succeeds -> Save to MongoDB
```

---

##  Test Scenario 1: Upload Same File Twice

**Steps:**
1. Login as student
2. Upload a file (e.g., `test.pdf`)
3. Wait for "Upload successful"
4. Try to upload THE EXACT SAME FILE again

**Expected Result:**
-  Error: "This file is already pending approval"
-  File should NOT be uploaded to IPFS again
-  No new MongoDB record created

**Backend Logs Should Show:**
```
 Calculating file hash...
 File hash: 7a8b9c...
 Starting validation checks...
 Validation failed: File already pending approval
```

---

##  Test Scenario 2: Upload Different Files

**Steps:**
1. Upload `file1.pdf`
2. Upload `file2.pdf` (different file)

**Expected Result:**
-  Both files upload successfully
-  Both appear in IPFS (because they're DIFFERENT files)
-  Both appear in MongoDB

**This is CORRECT behavior!** Different files should upload.

---

##  Common Misunderstanding

**If you're seeing:**
- Multiple files in IPFS
- Multiple records in MongoDB

**This is NORMAL if:**
- You're uploading DIFFERENT files each time
- You're changing the file content between uploads
- You're using different file names with different content

**Validation ONLY prevents:**
- Uploading the EXACT SAME file twice
- Re-uploading rejected files
- Re-uploading approved files

---

##  Check Backend Logs

When you upload, you should see:

**First Upload (New File):**
```
 Calculating file hash...
 File hash: abc123...
 Starting validation checks...
 All validations passed!
 Uploading to IPFS...
 File uploaded to IPFS: QmXYZ...
 Creating database record...
```

**Second Upload (Same File):**
```
 Calculating file hash...
 File hash: abc123...
 Starting validation checks...
 Validation failed: File already pending approval
```

---

##  If Validation is Truly Not Working

**Check these:**

1. **Are you uploading the SAME file?**
   - Same content = same hash = should be rejected
   - Different content = different hash = will upload

2. **Check backend console**
   - Do you see the emoji logs? (   )
   - What does it say?

3. **Check MongoDB**
   - Are there multiple records with the SAME fileHash?
   - If yes, validation is broken
   - If no, validation is working (different files = different hashes)

---

##  Verify in MongoDB

```bash
# Connect to MongoDB
mongo

# Use database
use student_records_blockchain

# Check for duplicate file hashes
db.academicrecords.aggregate([
  { $group: { 
      _id: "$fileHash", 
      count: { $sum: 1 },
      files: { $push: "$fileName" }
  }},
  { $match: { count: { $gt: 1 } }}
])

# If this returns results, validation is broken
# If empty, validation is working correctly
```

---

##  What You're Probably Seeing

**Scenario:** You upload 3 different PDFs and see 3 files in IPFS

**This is CORRECT!** Each different file should be uploaded.

**Validation prevents:** Uploading the same file multiple times
**Validation does NOT prevent:** Uploading different files

---

##  To Truly Test Validation

1. Upload a file called `test.pdf`
2. Note the file hash in backend logs
3. Upload THE EXACT SAME `test.pdf` again
4. You should get error: "File already pending approval"
5. Check IPFS - should only have ONE copy
6. Check MongoDB - should only have ONE record with that hash

---

**Tell me:**
1. Are you uploading the SAME file or DIFFERENT files?
2. What do the backend logs show?
3. Are there duplicate fileHash values in MongoDB?
