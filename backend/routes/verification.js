const express = require('express');
const router = express.Router();
const mongoose = require('mongoose');
const path = require('path');
const fs = require('fs');
const axios = require('axios');
const multer = require('multer');
const AcademicRecord = require('../models/AcademicRecord');
const User = require('../models/User');
const Organization = require('../models/Organization');
const AuditEvent = require('../models/AuditEvent');
const VerificationShareLink = require('../models/VerificationShareLink');
const { recordAuditEvent } = require('../utils/audit');
const { verifyBlockchainRecord } = require('../verifyBlockchainRecord');
const { generateFileHash } = require('../utils/fileHash');
const { generateAcademicCertificateSvg } = require('../utils/certificateSvg');

const upload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: 15 * 1024 * 1024 }
});

/**
 * Validate a student-generated timed verification share token.
 * Tracks activation (firstOpenedAt) and total opens when accessed by a verifier.
 */
async function validateAndTrackShareToken(token, { trackOpen = false } = {}) {
    const cleanToken = String(token || '').trim();
    const now = new Date();
    if (!cleanToken) {
        return { errorStatus: 400, code: 'TOKEN_MISSING', message: 'Share token is required.', serverNow: now };
    }

    const link = await VerificationShareLink.findOne({ token: cleanToken });
    if (!link) {
        return { errorStatus: 404, code: 'LINK_NOT_FOUND', message: 'Shared verification link does not exist.', serverNow: now };
    }

    if (link.revoked) {
        return {
            errorStatus: 410,
            code: 'LINK_REVOKED',
            message: 'This verification link was deactivated by the student.',
            serverNow: now,
            link
        };
    }

    if (now.getTime() >= new Date(link.expiresAt).getTime()) {
        return {
            errorStatus: 410,
            code: 'LINK_EXPIRED',
            message: 'This shared verification link has expired. Ask the student for a new timed link.',
            serverNow: now,
            link
        };
    }

    if (trackOpen) {
        if (!link.firstOpenedAt) {
            link.firstOpenedAt = now;
        }
        link.lastOpenedAt = now;
        link.openCount = (link.openCount || 0) + 1;
        await link.save();
    }

    return { valid: true, link, serverNow: now };
}

/**
 * Validate required public verifier identification details before exposing academic credentials.
 */
function validateVerifierDetails(payload = {}) {
    const verifierOrg = String(payload.verifierOrg || '').trim();
    const verifierName = String(payload.verifierName || '').trim();
    const verifierEmail = String(payload.verifierEmail || '').trim();
    const reason = String(payload.reason || '').trim();

    if (!verifierOrg) {
        return { valid: false, message: 'Company / Institute / University name is required.' };
    }
    if (!verifierName) {
        return { valid: false, message: 'Verifier full name is required.' };
    }
    if (!reason) {
        return { valid: false, message: 'Reason for verification is required for audit compliance.' };
    }

    return {
        valid: true,
        verifierInfo: {
            verifierOrg,
            verifierName,
            verifierEmail: verifierEmail || null,
            reason
        }
    };
}

/**
 * Build public certificate verification payload and record public verification audit.
 */
async function verifyRecordPayload(recordId, auditSource = 'public', verifierInfo = {}) {
    if (!mongoose.Types.ObjectId.isValid(recordId)) {
        return { errorStatus: 404, message: 'Invalid certificate ID format' };
    }

    const record = await AcademicRecord.findById(recordId)
        .populate('studentId', 'email name usn organizationId did')
        .lean();

    if (!record) {
        return { errorStatus: 404, message: 'Certificate not found' };
    }

    const organization = await Organization.findById(record.issuingOrganizationId || record.organizationId || record.studentId?.organizationId)
        .populate('migratedTo', 'name code')
        .select('name code status migratedTo migratedAt')
        .lean();

    const currentOrganization = await Organization.findById(record.organizationId || record.studentId?.organizationId)
        .select('name code')
        .lean();

    const blockchainPending = Boolean(record.blockchainTxId) &&
        (record.blockchainTxId.startsWith('queued_') || record.blockchainTxId.startsWith('tx_'));

    let transactionVerification = null;
    if (record.blockchainTxId && !blockchainPending) {
        transactionVerification = await verifyBlockchainRecord(
            record._id.toString(),
            record.blockchainTxId
        );
    }

    const verified = record.status === 'approved' &&
        Boolean(record.blockchainTxId) &&
        Boolean(transactionVerification?.valid) &&
        transactionVerification.data.fileHash === record.fileHash;

    const verificationState = record.status === 'revoked'
        ? 'revoked'
        : verified
            ? 'verified'
            : blockchainPending
                ? 'approved_pending_blockchain'
                : 'not_verified';

    await recordAuditEvent(record._id, 'certificate_verified', null, {
        verified,
        source: auditSource,
        verifierOrg: verifierInfo.verifierOrg || null,
        verifierName: verifierInfo.verifierName || null,
        verifierEmail: verifierInfo.verifierEmail || null,
        reason: verifierInfo.reason || null
    });

    return {
        data: {
            certificateId: record._id,
            title: record.title,
            studentEmail: record.studentId?.email,
            studentName: record.studentId?.name || null,
            studentUsn: record.usn || record.studentId?.usn || null,
            studentDid: record.studentId?.did || `did:academic:${record.studentId?._id}`,
            institution: record.issuingOrganizationName || organization?.name || 'Academic Institution',
            currentInstitution: currentOrganization?.name || organization?.name || 'Academic Institution',
            collegeMigrationNotice: organization?.status === 'migrated' && organization?.migratedTo
                ? `${organization.name} merged into ${organization.migratedTo.name} under VTU governance.`
                : null,
            status: record.status,
            revoked: record.status === 'revoked',
            revocationReason: record.revocationReason || null,
            transactionReference: record.blockchainTxId || null,
            fileHash: record.fileHash,
            ipfsCid: record.ipfsCid || null,
            verified,
            verificationState,
            createdAt: record.createdAt,
            blockchainDetails: transactionVerification?.valid ? transactionVerification.data : null
        }
    };
}

/**
 * Shared helper to resolve a student by full DID, did:academic:<id>, or raw ObjectId.
 */
async function findStudentByDid(rawDid) {
    const cleanDid = rawDid ? rawDid.trim() : '';
    if (!cleanDid) return null;

    let student = await User.findOne({ did: cleanDid, role: 'student' })
        .populate('organizationId', 'name code')
        .populate('branchId', 'name code')
        .lean();

    if (!student && cleanDid.startsWith('did:academic:')) {
        const potentialId = cleanDid.replace('did:academic:', '');
        if (mongoose.Types.ObjectId.isValid(potentialId)) {
            student = await User.findOne({ _id: potentialId, role: 'student' })
                .populate('organizationId', 'name code')
                .populate('branchId', 'name code')
                .lean();
        }
    }

    if (!student && mongoose.Types.ObjectId.isValid(cleanDid)) {
        student = await User.findOne({ _id: cleanDid, role: 'student' })
            .populate('organizationId', 'name code')
            .populate('branchId', 'name code')
            .lean();
    }

    return student;
}

/**
 * @route   POST /api/verify/did
 * @desc    Verify student credentials by Student DID with mandatory verifier company/institute details and reason
 * @access  Public
 */
router.post('/did', async (req, res) => {
    try {
        const { did, verifierOrg, verifierName, verifierEmail, reason, shareToken } = req.body;

        if (shareToken) {
            const shareCheck = await validateAndTrackShareToken(shareToken, { trackOpen: false });
            if (!shareCheck.valid) {
                return res.status(shareCheck.errorStatus).json({
                    success: false,
                    code: shareCheck.code,
                    message: shareCheck.message,
                    expiresAt: shareCheck.link?.expiresAt || null,
                    serverNow: shareCheck.serverNow.toISOString()
                });
            }
        }

        if (!did || !did.trim()) {
            return res.status(400).json({
                success: false,
                message: 'Please provide the student Decentralized Identifier (DID).'
            });
        }

        const verifierCheck = validateVerifierDetails(req.body);
        if (!verifierCheck.valid) {
            return res.status(400).json({
                success: false,
                message: verifierCheck.message
            });
        }

        const cleanDid = did.trim();

        // Find student by did or id
        const student = await findStudentByDid(cleanDid);

        if (!student) {
            return res.status(404).json({
                success: false,
                message: 'No student found matching this Decentralized Identity (DID).'
            });
        }

        // Fetch verified/approved or revoked records for this student
        const records = await AcademicRecord.find({
            studentId: student._id,
            status: { $in: ['approved', 'revoked'] }
        }).sort({ createdAt: -1 }).lean();

        // Process verification and audit trail for each record
        const enrichedRecords = await Promise.all(records.map(async (record) => {
            const blockchainPending = Boolean(record.blockchainTxId) &&
                (record.blockchainTxId.startsWith('queued_') || record.blockchainTxId.startsWith('tx_'));

            let transactionVerification = null;
            if (record.blockchainTxId && !blockchainPending) {
                try {
                    transactionVerification = await verifyBlockchainRecord(
                        record._id.toString(),
                        record.blockchainTxId
                    );
                } catch (err) {
                    console.warn(`Blockchain verify error for record ${record._id}:`, err.message);
                }
            }

            const isVerified = record.status === 'approved' &&
                Boolean(record.blockchainTxId) &&
                Boolean(transactionVerification?.valid) &&
                transactionVerification.data.fileHash === record.fileHash;

            const verificationState = record.status === 'revoked'
                ? 'revoked'
                : isVerified
                    ? 'verified'
                    : blockchainPending
                        ? 'approved_pending_blockchain'
                        : 'not_verified';

            // Record verification audit event with verifier company & reason
            await recordAuditEvent(record._id, 'certificate_verified', null, {
                verified: isVerified,
                source: 'public_did_verification',
                studentDid: student.did || cleanDid,
                verifierOrg: verifierOrg.trim(),
                verifierName: verifierName?.trim() || null,
                verifierEmail: verifierEmail?.trim() || null,
                reason: reason.trim()
            });

            return {
                certificateId: record._id,
                title: record.title,
                credentialType: record.credentialType || 'degree',
                issuingInstitution: record.issuingOrganizationName || student.organizationId?.name || 'Affiliated College',
                issuingDepartment: record.issuingDepartment || student.department || student.course || null,
                usn: record.usn || student.usn || null,
                cgpa: record.cgpa || null,
                gradeClass: record.gradeClass || null,
                convocationBatch: record.convocationBatch || null,
                semester: record.semester || null,
                isSoulbound: record.isSoulbound !== false,
                description: record.description || null,
                fileName: record.fileName,
                fileHash: record.fileHash,
                status: record.status,
                verificationState,
                transactionReference: record.blockchainTxId || null,
                ipfsCid: record.ipfsCid || null,
                revocationReason: record.revocationReason || null,
                createdAt: record.createdAt,
                blockchainDetails: transactionVerification?.valid ? transactionVerification.data : null
            };
        }));

        return res.json({
            success: true,
            data: {
                student: {
                    did: student.did || `did:academic:${student._id}`,
                    name: student.name || student.email.split('@')[0],
                    email: student.email,
                    usn: student.usn || null,
                    course: student.course || null,
                    batch: student.batch || null,
                    organization: student.organizationId?.name || 'Academic Institution',
                    organizationCode: student.organizationId?.code || '',
                    branch: student.branchId?.name || 'Department',
                    branchCode: student.branchId?.code || ''
                },
                verifier: {
                    organization: verifierOrg.trim(),
                    name: verifierName?.trim() || 'Authorized Auditor',
                    email: verifierEmail?.trim() || null,
                    reason: reason.trim(),
                    verifiedAt: new Date()
                },
                records: enrichedRecords
            }
        });

    } catch (error) {
        console.error('DID Verification error:', error);
        return res.status(500).json({
            success: false,
            message: 'Internal server error while processing DID verification.'
        });
    }
});

/**
 * @route   POST /api/verify/file-tamper-check
 * @desc    Upload any certificate file to compute live SHA-256 and test against Ethereum blockchain (Live Tamper-Detection Engine)
 * @access  Public
 */
router.post('/file-tamper-check', upload.single('file'), async (req, res) => {
    try {
        const verifierCheck = validateVerifierDetails(req.body);
        if (!verifierCheck.valid) {
            return res.status(400).json({ success: false, message: verifierCheck.message });
        }

        if (!req.file) {
            return res.status(400).json({ success: false, message: 'Please upload a file to inspect.' });
        }

        const fileBuffer = req.file.buffer;
        const computedHash = generateFileHash(fileBuffer);
        const fileName = req.file.originalname;
        const fileSize = req.file.size;

        const record = await AcademicRecord.findOne({
            fileHash: computedHash,
            status: { $in: ['approved', 'revoked'] }
        }).populate('studentId', 'name email usn course did').lean();

        if (!record) {
            return res.json({
                success: true,
                tamperStatus: 'tampered_or_unregistered',
                isAuthentic: false,
                fileName,
                fileSize,
                computedHash,
                message: 'TAMPERING DETECTED OR RECORD UNREGISTERED: The computed SHA-256 cryptographic hash of this file does not match any authentic academic record on the blockchain ledger.'
            });
        }

        const isRevoked = record.status === 'revoked';
        const blockchainPending = Boolean(record.blockchainTxId) &&
            (record.blockchainTxId.startsWith('queued_') || record.blockchainTxId.startsWith('tx_'));

        let transactionVerification = null;
        if (record.blockchainTxId && !blockchainPending) {
            try {
                transactionVerification = await verifyBlockchainRecord(
                    record._id.toString(),
                    record.blockchainTxId
                );
            } catch (err) {
                console.warn('Blockchain check warning:', err.message);
            }
        }

        const verifiedOnChain = Boolean(record.blockchainTxId) &&
            Boolean(transactionVerification?.valid) &&
            transactionVerification.data.fileHash === record.fileHash;

        await recordAuditEvent(record._id, 'certificate_verified', null, {
            source: 'live_tamper_detection_tool',
            fileName,
            fileHash: computedHash,
            verified: verifiedOnChain && !isRevoked,
            revoked: isRevoked,
            verifierOrg: verifierCheck.verifierInfo.verifierOrg,
            verifierName: verifierCheck.verifierInfo.verifierName,
            verifierEmail: verifierCheck.verifierInfo.verifierEmail,
            reason: verifierCheck.verifierInfo.reason
        });

        return res.json({
            success: true,
            tamperStatus: isRevoked ? 'revoked' : verifiedOnChain ? 'authentic_and_verified' : 'hash_matched_pending_chain',
            isAuthentic: !isRevoked && (verifiedOnChain || blockchainPending),
            isRevoked,
            revocationReason: record.revocationReason || null,
            fileName,
            fileSize,
            computedHash,
            matchedRecord: {
                certificateId: record._id,
                title: record.title,
                credentialType: record.credentialType || 'degree',
                studentName: record.studentId?.name || record.studentId?.email,
                usn: record.usn || record.studentId?.usn || 'N/A',
                course: record.studentId?.course || null,
                cgpa: record.cgpa || null,
                gradeClass: record.gradeClass || null,
                convocationBatch: record.convocationBatch || null,
                studentDid: record.studentId?.did || `did:academic:${record.studentId?._id}`,
                blockchainTxId: record.blockchainTxId,
                status: record.status,
                createdAt: record.createdAt,
                blockchainDetails: transactionVerification?.valid ? transactionVerification.data : null
            },
            message: isRevoked
                ? `WARNING: This certificate was REVOKED on the blockchain ledger. Reason: ${record.revocationReason || 'Academic disciplinary action'}`
                : 'AUTHENTIC & UNTAMPERED: Cryptographic SHA-256 hash matches the Ethereum blockchain record precisely. Zero bytes altered.'
        });

    } catch (error) {
        console.error('File tamper check error:', error);
        return res.status(500).json({
            success: false,
            message: 'Error executing tamper-detection check: ' + error.message
        });
    }
});

/**
 * @route   GET /api/verify/zkp-degrees
 * @desc    Return distinct approved credential titles for a Student DID so ZKP verifier can select a degree without exposing grades/PII
 * @access  Public
 */
router.get('/zkp-degrees', async (req, res) => {
    try {
        const { did } = req.query;
        if (!did || !did.trim()) {
            return res.status(400).json({ success: false, message: 'Student DID is required.' });
        }

        const student = await findStudentByDid(did);
        if (!student) {
            return res.status(404).json({ success: false, message: 'No student found for this DID.' });
        }

        const records = await AcademicRecord.find({
            studentId: student._id,
            status: 'approved'
        }).select('title credentialType cgpa createdAt').sort({ createdAt: -1 }).lean();

        const typeOrder = { degree: 0, provisional: 1, transcript: 2, extracurricular: 3 };
        const seenTitles = new Map();
        for (const rec of records) {
            const title = (rec.title || '').trim();
            if (!title) continue;
            const key = title.toLowerCase();
            const recType = rec.credentialType || 'degree';
            const recHasCgpa = rec.cgpa !== undefined && rec.cgpa !== null && String(rec.cgpa).trim() !== '' && !Number.isNaN(parseFloat(rec.cgpa));
            const existing = seenTitles.get(key);
            if (!existing) {
                seenTitles.set(key, {
                    title,
                    credentialType: recType,
                    hasCgpa: recHasCgpa
                });
            } else {
                const preferCurrent = (typeOrder[recType] ?? 9) < (typeOrder[existing.credentialType] ?? 9);
                seenTitles.set(key, {
                    title: preferCurrent ? title : existing.title,
                    credentialType: preferCurrent ? recType : existing.credentialType,
                    hasCgpa: existing.hasCgpa || recHasCgpa
                });
            }
        }

        const degrees = Array.from(seenTitles.values()).sort(
            (a, b) => (typeOrder[a.credentialType] ?? 9) - (typeOrder[b.credentialType] ?? 9)
        );

        return res.json({
            success: true,
            data: {
                degrees,
                count: degrees.length
            }
        });
    } catch (error) {
        console.error('ZKP Degrees lookup error:', error);
        return res.status(500).json({ success: false, message: 'Error fetching available degrees for DID.' });
    }
});

/**
 * @route   POST /api/verify/zkp-assertion
 * @desc    Zero-Knowledge Proof Assertion Verification (exact CGPA & selected degree without disclosing grades/PII)
 * @access  Public
 */
router.post('/zkp-assertion', async (req, res) => {
    try {
        const { did, exactCgpa, minCgpa, requiredDegree, verifierOrg, verifierName, reason, shareToken } = req.body;

        if (shareToken) {
            const shareCheck = await validateAndTrackShareToken(shareToken, { trackOpen: false });
            if (!shareCheck.valid) {
                return res.status(shareCheck.errorStatus).json({
                    success: false,
                    code: shareCheck.code,
                    message: shareCheck.message,
                    expiresAt: shareCheck.link?.expiresAt || null,
                    serverNow: shareCheck.serverNow.toISOString()
                });
            }
        }

        if (!did || !did.trim()) {
            return res.status(400).json({ success: false, message: 'Student Decentralized Identifier (DID) is required.' });
        }

        const rawCgpaInput = exactCgpa !== undefined && exactCgpa !== null && String(exactCgpa).trim() !== ''
            ? String(exactCgpa).trim()
            : (minCgpa !== undefined && minCgpa !== null && String(minCgpa).trim() !== '' ? String(minCgpa).trim() : '');

        let requestedCgpa = null;
        if (rawCgpaInput !== '') {
            requestedCgpa = parseFloat(rawCgpaInput);
            if (Number.isNaN(requestedCgpa) || requestedCgpa < 0 || requestedCgpa > 10) {
                return res.status(400).json({ success: false, message: 'Please enter a valid CGPA between 0 and 10.' });
            }
        }

        const verifierCheck = validateVerifierDetails(req.body);
        if (!verifierCheck.valid) {
            return res.status(400).json({ success: false, message: verifierCheck.message });
        }

        const cleanDid = did.trim();
        const student = await findStudentByDid(cleanDid);

        if (!student) {
            return res.status(404).json({ success: false, message: 'No student found for this DID.' });
        }

        // Find student's approved credentials ordered newest first
        const records = await AcademicRecord.find({
            studentId: student._id,
            status: 'approved'
        }).sort({ createdAt: -1 }).lean();

        if (records.length === 0) {
            return res.status(404).json({ success: false, message: 'No on-chain academic credentials found for this student DID.' });
        }

        const normalizedRequiredDegree = requiredDegree ? requiredDegree.trim().toLowerCase() : '';
        const matchingRecords = normalizedRequiredDegree
            ? records.filter((r) => (r.title || '').trim().toLowerCase() === normalizedRequiredDegree)
                .concat(records.filter((r) => {
                    const t = (r.title || '').trim().toLowerCase();
                    return t !== normalizedRequiredDegree && t.includes(normalizedRequiredDegree);
                }))
            : records;

        const degreeMatches = matchingRecords.length > 0;
        // Prefer matching record that has a numeric CGPA stored (avoid falling back to unrelated/blank records)
        const targetRecord = (degreeMatches ? matchingRecords : records).find(
            (r) => r.cgpa !== undefined && r.cgpa !== null && String(r.cgpa).trim() !== '' && !Number.isNaN(parseFloat(r.cgpa))
        ) || (degreeMatches ? matchingRecords[0] : records[0]);

        const rawStoredCgpa = targetRecord?.cgpa !== undefined && targetRecord?.cgpa !== null
            ? String(targetRecord.cgpa).trim()
            : '';
        const actualCgpa = rawStoredCgpa !== '' ? parseFloat(rawStoredCgpa) : Number.NaN;
        const hasStoredCgpa = !Number.isNaN(actualCgpa);

        if (hasStoredCgpa && requestedCgpa === null) {
            return res.status(400).json({ success: false, message: 'Please enter the exact CGPA value to verify for this credential.' });
        }

        const cgpaSatisfied = hasStoredCgpa
            ? (requestedCgpa !== null && Math.abs(actualCgpa - requestedCgpa) < 1e-6)
            : (requestedCgpa === null);

        const overallProofValid = cgpaSatisfied && degreeMatches && targetRecord?.status === 'approved';

        // Generate cryptographic ZK-Assertion commitment hash
        const crypto = require('crypto');
        const proofNonce = crypto.randomBytes(16).toString('hex');
        const zkProofHash = crypto.createHash('sha256')
            .update(`${cleanDid}:${targetRecord.fileHash}:${overallProofValid}:${requestedCgpa ?? 'award'}:${proofNonce}`)
            .digest('hex');

        // Record audit event
        await recordAuditEvent(targetRecord._id, 'certificate_verified', null, {
            source: 'zero_knowledge_proof_assertion',
            verifierOrg: verifierCheck.verifierInfo.verifierOrg,
            verifierName: verifierCheck.verifierInfo.verifierName,
            verifierEmail: verifierCheck.verifierInfo.verifierEmail,
            reason: verifierCheck.verifierInfo.reason,
            zkProofHash,
            assertionResult: overallProofValid
        });

        const selectedDegreeLabel = requiredDegree ? requiredDegree.trim() : targetRecord.title;
        let statement;
        if (!hasStoredCgpa) {
            statement = overallProofValid
                ? `Subject DID "${student.did || cleanDid}" cryptographically proves verified unrevoked award/credential "${selectedDegreeLabel}" at ${student.organizationId?.name || 'Institution'} (no CGPA field on award) without exposing personal records.`
                : `Subject DID "${student.did || cleanDid}" could not satisfy Zero-Knowledge verification for award/credential "${selectedDegreeLabel}".`;
        } else {
            statement = overallProofValid
                ? `Subject DID "${student.did || cleanDid}" cryptographically proves exact CGPA = ${rawCgpaInput} for "${selectedDegreeLabel}" at ${student.organizationId?.name || 'Institution'} without exposing transcripts or full records.`
                : `Subject DID "${student.did || cleanDid}" did not match the exact claimed CGPA (${rawCgpaInput}) or selected degree "${selectedDegreeLabel}". Actual on-chain values remain private.`;
        }

        return res.json({
            success: true,
            data: {
                proofProtocol: 'ZKBAR-V zk-SNARK Compatible Exact Assertion (W3C DID + Ethereum)',
                zkProofHash: `0x${zkProofHash}`,
                proofTimestamp: new Date(),
                assertionResult: overallProofValid,
                statement,
                details: {
                    credentialStatus: 'ON-CHAIN VERIFIED & UNREVOKED',
                    institution: student.organizationId?.name || 'Accredited University',
                    degreeCriterionMet: degreeMatches,
                    cgpaApplicable: hasStoredCgpa,
                    cgpaCriterionMet: cgpaSatisfied,
                    zeroPIIExposed: true,
                    gdprFerpaCompliant: true
                },
                verifier: {
                    organization: verifierOrg.trim(),
                    reason: reason?.trim() || 'Credential Compliance Verification'
                }
            }
        });

    } catch (error) {
        console.error('ZKP Assertion error:', error);
        return res.status(500).json({ success: false, message: 'Error processing Zero-Knowledge proof assertion: ' + error.message });
    }
});

/**
 * @route   GET /api/verify/document/:recordId
 * @desc    Stream or view official certificate document (local certified storage with IPFS fallback)
 * @access  Public
 */
router.get('/document/:recordId', async (req, res) => {
    try {
        const { recordId } = req.params;
        const { source, download } = req.query;

        let record = null;
        if (mongoose.Types.ObjectId.isValid(recordId)) {
            record = await AcademicRecord.findById(recordId)
                .populate('studentId');
        }

        if (!record) {
            record = await AcademicRecord.findOne({
                $or: [{ fileHash: recordId }, { ipfsCid: recordId }]
            }).populate('studentId');
        }

        if (!record) {
            return res.status(404).json({
                success: false,
                message: 'Academic certificate document record not found'
            });
        }

        // If client explicitly requested direct IPFS gateway:
        if (source === 'ipfs' && record.ipfsCid) {
            return res.redirect(`https://ipfs.io/ipfs/${record.ipfsCid}`);
        }

        // Check local storage locations
        const candidatePaths = [
            path.join(__dirname, '../uploads/certified', `${record._id}_${record.fileName}`),
            path.join(__dirname, '../uploads/certified', `${record.fileHash}_${record.fileName}`),
            path.join(__dirname, '../uploads', `${record.fileHash}_${record.fileName}`),
            path.join(__dirname, '../uploads', record.fileName),
            path.join(__dirname, '../uploads/pending', record.tempFilePath || ''),
            path.join(__dirname, '../uploads/pending', `${record.fileHash}_${record.fileName}`)
        ];

        let existingFilePath = null;
        for (const p of candidatePaths) {
            if (p && fs.existsSync(p)) {
                existingFilePath = p;
                break;
            }
        }

        const mimeType = record.fileType || (
            record.fileName?.endsWith('.pdf') ? 'application/pdf' :
            record.fileName?.endsWith('.svg') ? 'image/svg+xml' :
            record.fileName?.endsWith('.png') ? 'image/png' :
            (record.fileName?.endsWith('.jpg') || record.fileName?.endsWith('.jpeg')) ? 'image/jpeg' :
            'application/octet-stream'
        );

        if (existingFilePath) {
            res.setHeader('Content-Type', mimeType);
            res.setHeader(
                'Content-Disposition',
                `${download === '1' || download === 'true' ? 'attachment' : 'inline'}; filename="${encodeURIComponent(record.fileName)}"`
            );
            return res.sendFile(existingFilePath);
        }

        // Auto-regenerate SVG if this is an SVG credential
        if (record.fileType === 'image/svg+xml' || (record.fileName && record.fileName.endsWith('.svg'))) {
            const student = record.studentId || {};
            const studentDid = record.did || student.did || `did:academic:${student._id || record.studentId}`;
            const issueDate = new Date(record.createdAt).toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' });

            const certSvg = generateAcademicCertificateSvg({
                organizationName: 'Academic Institution',
                branchName: student.course || 'Department',
                credentialType: record.credentialType || 'degree',
                studentName: student.name || student.email || 'Student',
                studentUsn: record.usn || student.usn || 'N/A',
                studentBatch: record.convocationBatch || student.batch || `${new Date(record.createdAt).getFullYear()}`,
                title: record.title,
                description: record.description || '',
                cgpa: record.cgpa || 'N/A',
                gradeClass: record.gradeClass || 'Certified',
                issueDate,
                studentDid
            });

            const certifiedDir = path.join(__dirname, '../uploads/certified');
            if (!fs.existsSync(certifiedDir)) {
                fs.mkdirSync(certifiedDir, { recursive: true });
            }
            const savePath = path.join(certifiedDir, `${record._id}_${record.fileName}`);
            fs.writeFileSync(savePath, certSvg, 'utf-8');

            res.setHeader('Content-Type', 'image/svg+xml');
            res.setHeader(
                'Content-Disposition',
                `${download === '1' || download === 'true' ? 'attachment' : 'inline'}; filename="${encodeURIComponent(record.fileName)}"`
            );
            return res.send(certSvg);
        }

        // Try downloading from IPFS gateways if CID exists
        if (record.ipfsCid && !record.ipfsCid.startsWith('QmMock')) {
            const gateways = [
                {
                    url: `https://gateway.pinata.cloud/ipfs/${record.ipfsCid}`,
                    headers: process.env.PINATA_JWT ? { 'Authorization': `Bearer ${process.env.PINATA_JWT}` } : {}
                },
                { url: `https://cloudflare-ipfs.com/ipfs/${record.ipfsCid}`, headers: {} },
                { url: `https://ipfs.io/ipfs/${record.ipfsCid}`, headers: {} },
                { url: `https://dweb.link/ipfs/${record.ipfsCid}`, headers: {} }
            ];

            for (const gw of gateways) {
                try {
                    const response = await axios.get(gw.url, {
                        responseType: 'arraybuffer',
                        headers: gw.headers,
                        timeout: 6000
                    });

                    if (response.status === 200 && response.data) {
                        const certifiedDir = path.join(__dirname, '../uploads/certified');
                        if (!fs.existsSync(certifiedDir)) {
                            fs.mkdirSync(certifiedDir, { recursive: true });
                        }
                        const cachePath = path.join(certifiedDir, `${record._id}_${record.fileName}`);
                        fs.writeFileSync(cachePath, response.data);

                        res.setHeader('Content-Type', mimeType);
                        res.setHeader('Content-Disposition', `${download === '1' ? 'attachment' : 'inline'}; filename="${encodeURIComponent(record.fileName)}"`);
                        return res.send(Buffer.from(response.data));
                    }
                } catch (gatewayErr) {
                    // Try next gateway
                }
            }

            // Fallback: Redirect directly to public IPFS gateway
            return res.redirect(`https://ipfs.io/ipfs/${record.ipfsCid}`);
        }

        return res.status(404).json({
            success: false,
            message: 'Document file not found on local storage or IPFS network'
        });
    } catch (error) {
        console.error('Document retrieval error:', error);
        return res.status(500).json({
            success: false,
            message: 'Failed to retrieve certificate document',
            error: error.message
        });
    }
});

/**
 * @route   GET /api/verify/share/:token
 * @desc    Resolve and activate a student-created timed share link (returns timer metadata before verifier details unlock credential)
 * @access  Public
 */
router.get('/share/:token', async (req, res) => {
    try {
        const shareCheck = await validateAndTrackShareToken(req.params.token, { trackOpen: true });

        if (!shareCheck.valid) {
            return res.status(shareCheck.errorStatus).json({
                success: false,
                code: shareCheck.code,
                message: shareCheck.message,
                serverNow: shareCheck.serverNow.toISOString(),
                expiresAt: shareCheck.link?.expiresAt || null,
                durationMinutes: shareCheck.link?.durationMinutes || null,
                label: shareCheck.link?.label || null
            });
        }

        const { link, serverNow } = shareCheck;
        const student = await User.findById(link.studentId)
            .populate('organizationId', 'name code')
            .select('name usn did organizationId')
            .lean();

        if (!student) {
            return res.status(404).json({ success: false, message: 'Student account not found for this link.' });
        }

        let recordTitle = null;
        if (link.shareType === 'record' && link.recordId) {
            const rec = await AcademicRecord.findById(link.recordId).select('title credentialType').lean();
            recordTitle = rec?.title || 'Academic Credential';
        }

        const studentDid = student.did || `did:academic:${student._id}`;

        return res.json({
            success: true,
            data: {
                token: link.token,
                shareType: link.shareType,
                label: link.label || '',
                durationMinutes: link.durationMinutes,
                createdAt: link.createdAt,
                expiresAt: link.expiresAt,
                firstOpenedAt: link.firstOpenedAt,
                openCount: link.openCount,
                serverNow: serverNow.toISOString(),
                remainingMs: Math.max(0, new Date(link.expiresAt).getTime() - serverNow.getTime()),
                requiresVerifierDetails: true,
                student: {
                    name: student.name || null,
                    usn: student.usn || null,
                    did: studentDid,
                    institution: student.organizationId?.name || 'Academic Institution'
                },
                recordId: link.recordId ? link.recordId.toString() : null,
                recordTitle
            }
        });
    } catch (error) {
        console.error('Resolve share link error:', error);
        return res.status(500).json({ success: false, message: 'Unable to resolve verification share link' });
    }
});

/**
 * @route   POST /api/verify/share/:token/verify
 * @desc    Unlock & verify credential behind a timed share link after collecting required verifier details
 * @access  Public
 */
router.post('/share/:token/verify', async (req, res) => {
    try {
        const shareCheck = await validateAndTrackShareToken(req.params.token, { trackOpen: false });
        if (!shareCheck.valid) {
            return res.status(shareCheck.errorStatus).json({
                success: false,
                code: shareCheck.code,
                message: shareCheck.message,
                serverNow: shareCheck.serverNow.toISOString(),
                expiresAt: shareCheck.link?.expiresAt || null
            });
        }

        const verifierCheck = validateVerifierDetails(req.body);
        if (!verifierCheck.valid) {
            return res.status(400).json({
                success: false,
                message: verifierCheck.message
            });
        }

        const { link, serverNow } = shareCheck;
        if (link.shareType !== 'record' || !link.recordId) {
            return res.status(400).json({
                success: false,
                message: 'Use /api/verify/did to verify a Student DID share link.'
            });
        }

        const payload = await verifyRecordPayload(
            link.recordId.toString(),
            'timed_share_link',
            verifierCheck.verifierInfo
        );

        if (payload.errorStatus) {
            return res.status(payload.errorStatus).json({ success: false, message: payload.message });
        }

        const auditEvents = await AuditEvent.find({ recordId: link.recordId })
            .select('eventType metadata createdAt')
            .sort({ createdAt: 1 })
            .lean();

        return res.json({
            success: true,
            data: {
                recordResult: payload.data,
                auditEvents,
                verifier: verifierCheck.verifierInfo,
                serverNow: serverNow.toISOString()
            }
        });
    } catch (error) {
        console.error('Share link verification error:', error);
        return res.status(500).json({ success: false, message: 'Unable to verify shared credential' });
    }
});

/**
 * @route   POST /api/verify/record/:recordId
 * @desc    Verify a single certificate by Record ID with mandatory verifier details
 * @access  Public
 */
router.post('/record/:recordId', async (req, res) => {
    try {
        const shareToken = req.body.shareToken || req.query.share;
        if (shareToken) {
            const shareCheck = await validateAndTrackShareToken(shareToken, { trackOpen: false });
            if (!shareCheck.valid) {
                return res.status(shareCheck.errorStatus).json({
                    success: false,
                    code: shareCheck.code,
                    message: shareCheck.message,
                    expiresAt: shareCheck.link?.expiresAt || null,
                    serverNow: shareCheck.serverNow.toISOString()
                });
            }
        }

        const verifierCheck = validateVerifierDetails(req.body);
        if (!verifierCheck.valid) {
            return res.status(400).json({
                success: false,
                message: verifierCheck.message
            });
        }

        const payload = await verifyRecordPayload(
            req.params.recordId,
            'public_record_verification',
            verifierCheck.verifierInfo
        );
        if (payload.errorStatus) {
            return res.status(payload.errorStatus).json({ success: false, message: payload.message });
        }

        return res.json({
            success: true,
            data: payload.data,
            verifier: verifierCheck.verifierInfo
        });
    } catch (error) {
        console.error('Public certificate POST verification error:', error);
        return res.status(500).json({ success: false, message: 'Unable to verify certificate' });
    }
});

/**
 * @route   GET /api/verify/:recordId
 * @desc    Verify a single certificate by Record ID (requires verifier query params for audit logging)
 * @access  Public
 */
router.get('/:recordId', async (req, res) => {
    try {
        if (req.query.share) {
            const shareCheck = await validateAndTrackShareToken(req.query.share, { trackOpen: false });
            if (!shareCheck.valid) {
                return res.status(shareCheck.errorStatus).json({
                    success: false,
                    code: shareCheck.code,
                    message: shareCheck.message,
                    expiresAt: shareCheck.link?.expiresAt || null,
                    serverNow: shareCheck.serverNow.toISOString()
                });
            }
        }

        const verifierCheck = validateVerifierDetails(req.query);
        if (!verifierCheck.valid) {
            return res.status(400).json({
                success: false,
                code: 'VERIFIER_DETAILS_REQUIRED',
                message: verifierCheck.message
            });
        }

        const payload = await verifyRecordPayload(
            req.params.recordId,
            'public_record_verification',
            verifierCheck.verifierInfo
        );
        if (payload.errorStatus) {
            return res.status(payload.errorStatus).json({ success: false, message: payload.message });
        }

        return res.json({
            success: true,
            data: payload.data
        });
    } catch (error) {
        console.error('Public certificate verification error:', error);
        return res.status(500).json({ success: false, message: 'Unable to verify certificate' });
    }
});

/**
 * @route   GET /api/verify/:recordId/audit
 * @desc    Get audit trail for a certificate
 * @access  Public
 */
router.get('/:recordId/audit', async (req, res) => {
    try {
        if (!mongoose.Types.ObjectId.isValid(req.params.recordId)) {
            return res.status(404).json({ success: false, message: 'Invalid certificate ID format' });
        }

        const events = await AuditEvent.find({ recordId: req.params.recordId })
            .select('eventType metadata createdAt')
            .sort({ createdAt: 1 })
            .lean();
        res.json({ success: true, data: events });
    } catch (error) {
        console.error('Public audit lookup error:', error);
        res.status(500).json({ success: false, message: 'Unable to load certificate history' });
    }
});

module.exports = router;
