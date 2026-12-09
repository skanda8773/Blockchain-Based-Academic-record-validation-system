import React, { useEffect, useState, useCallback } from 'react';
import { useParams, useLocation, Link } from 'react-router-dom';
import api, { getRecordDocumentUrl, getMobileReachableUrl } from '../utils/api';
import { getRemainingMs, formatCountdown, formatDurationLabel } from '../utils/countdown';
import {
    IconShieldCheck,
    IconBlockchain,
    IconCopy,
    IconPrinter,
    IconCheckCircle,
    IconAlertCircle,
    IconClock,
    IconBuilding,
    IconFingerprint,
    IconUpload,
    IconExternalLink,
    IconCheck
} from '../components/Icons';
import { QRCodeSVG } from 'qrcode.react';
import { useToast } from '../context/ToastContext';
import '../index.css';

const PublicVerification = () => {
    const { recordId, shareToken: routeShareToken } = useParams();
    const location = useLocation();
    const { success, error: toastError } = useToast();

    const queryShareToken = new URLSearchParams(location.search).get('share');
    const activeShareToken = routeShareToken || queryShareToken || '';

    // Timed Share Session State
    const [shareSession, setShareSession] = useState(null);
    const [shareError, setShareError] = useState(null);
    const [shareLoading, setShareLoading] = useState(false);
    const [shareClockOffsetMs, setShareClockOffsetMs] = useState(0);
    const [shareRemainingMs, setShareRemainingMs] = useState(0);

    // Mode: 'did' | 'zkp' | 'tamper' | 'record'
    const [verifyMode, setVerifyMode] = useState('did');

    // Shared Verifier Identity Details (Required across all public verification links & modes)
    const [verifierInfo, setVerifierInfo] = useState({
        verifierOrg: '',
        verifierName: '',
        verifierEmail: '',
        reason: ''
    });

    // DID Verification Form State
    const [didForm, setDidForm] = useState({
        did: ''
    });
    const [didResult, setDidResult] = useState(null);

    // ZKP Assertion Form State (ZKBAR-V Section 3.3 GDPR Selective Disclosure)
    const [zkpForm, setZkpForm] = useState({
        did: '',
        exactCgpa: '',
        requiredDegree: ''
    });
    const [zkpAvailableDegrees, setZkpAvailableDegrees] = useState([]);
    const [zkpDegreesLoading, setZkpDegreesLoading] = useState(false);
    const [zkpDegreesStatus, setZkpDegreesStatus] = useState('');
    const [zkpResult, setZkpResult] = useState(null);
    const [zkpLoading, setZkpLoading] = useState(false);

    // Live Tamper-Detection Engine State
    const [tamperResult, setTamperResult] = useState(null);
    const [tamperLoading, setTamperLoading] = useState(false);
    const [tamperFilePreview, setTamperFilePreview] = useState(null);

    // Record ID Lookup State
    const [lookupId, setLookupId] = useState(recordId || '');
    const [recordResult, setRecordResult] = useState(null);
    const [events, setEvents] = useState([]);

    const [loading, setLoading] = useState(false);
    const [error, setError] = useState('');

    const validateVerifierInputs = () => {
        if (!verifierInfo.verifierOrg.trim()) {
            toastError('Please enter your Company / Institute / University name.');
            return false;
        }
        if (!verifierInfo.verifierName.trim()) {
            toastError('Please enter your full name.');
            return false;
        }
        if (!verifierInfo.reason.trim()) {
            toastError('Please specify the reason for verification.');
            return false;
        }
        return true;
    };

    const verifierComplete = Boolean(
        verifierInfo.verifierOrg.trim() &&
        verifierInfo.verifierName.trim() &&
        verifierInfo.reason.trim()
    );

    const verifySingleRecord = useCallback(async (idToVerify) => {
        if (!idToVerify || idToVerify === 'search') return;
        if (!verifierInfo.verifierOrg.trim() || !verifierInfo.verifierName.trim() || !verifierInfo.reason.trim()) {
            toastError('Please enter your Company / Institute / University name, full name, and reason first.');
            return;
        }

        setLoading(true);
        setError('');
        try {
            if (activeShareToken && shareSession?.shareType === 'record') {
                const response = await api.post(`/verify/share/${activeShareToken}/verify`, verifierInfo);
                setRecordResult(response.data.data.recordResult);
                setEvents(response.data.data.auditEvents || []);
                success('Shared certificate verified! Verifier details recorded.');
            } else {
                const [verification, audit] = await Promise.all([
                    api.post(`/verify/record/${idToVerify}`, {
                        ...verifierInfo,
                        ...(activeShareToken ? { shareToken: activeShareToken } : {})
                    }),
                    api.get(`/verify/${idToVerify}/audit`)
                ]);
                setRecordResult(verification.data.data);
                setEvents(audit.data.data || []);
                success('Certificate verified! Verifier details logged on audit trail.');
            }
        } catch (requestError) {
            if (requestError.response?.status === 410) {
                setShareError({
                    code: requestError.response?.data?.code || 'LINK_EXPIRED',
                    message: requestError.response?.data?.message || 'This shared verification link has expired.'
                });
                return;
            }
            setError(requestError.response?.data?.message || 'Academic certificate could not be verified on the blockchain ledger.');
            setRecordResult(null);
            setEvents([]);
        } finally {
            setLoading(false);
        }
    }, [verifierInfo, activeShareToken, shareSession, success, toastError]);

    // Resolve timed share link if present (/verify/share/:shareToken or ?share=...)
    useEffect(() => {
        if (!activeShareToken) {
            setShareSession(null);
            setShareError(null);
            return;
        }

        let cancelled = false;
        const resolveShareSession = async () => {
            setShareLoading(true);
            setShareError(null);
            setError('');
            try {
                const response = await api.get(`/verify/share/${activeShareToken}`);
                if (cancelled) return;
                const sessionData = response.data.data;
                const offset = sessionData.serverNow
                    ? new Date(sessionData.serverNow).getTime() - Date.now()
                    : 0;
                const initialRemaining = getRemainingMs(sessionData.expiresAt, offset);

                setShareClockOffsetMs(offset);
                setShareRemainingMs(initialRemaining);
                setShareSession(sessionData);

                if (initialRemaining <= 0) {
                    setShareError({
                        code: 'LINK_EXPIRED',
                        message: 'This shared verification link has expired.'
                    });
                    return;
                }

                if (sessionData.shareType === 'record' && sessionData.recordId) {
                    setVerifyMode('record');
                    setLookupId(sessionData.recordId);
                    setRecordResult(null);
                    setEvents([]);
                } else if (sessionData.student?.did) {
                    setDidForm((prev) => ({ ...prev, did: sessionData.student.did }));
                    setZkpForm((prev) => ({ ...prev, did: sessionData.student.did }));
                    setVerifyMode('did');
                }
            } catch (err) {
                if (cancelled) return;
                const errData = err.response?.data || {};
                setShareSession(null);
                setRecordResult(null);
                setDidResult(null);
                setZkpResult(null);
                setShareError({
                    code: errData.code || 'LINK_INVALID',
                    message: errData.message || 'This shared verification link is invalid or has expired.',
                    expiresAt: errData.expiresAt || null
                });
            } finally {
                if (!cancelled) {
                    setShareLoading(false);
                }
            }
        };

        resolveShareSession();
        return () => {
            cancelled = true;
        };
    }, [activeShareToken]);

    // Live 1-second server-synced countdown for employer session
    useEffect(() => {
        if (!shareSession?.expiresAt || shareError) return undefined;

        const updateTimer = () => {
            const rem = getRemainingMs(shareSession.expiresAt, shareClockOffsetMs);
            setShareRemainingMs(rem);
            if (rem <= 0) {
                setShareError({
                    code: 'LINK_EXPIRED',
                    message: 'Time limit reached. This shared verification link has expired.',
                    expiresAt: shareSession.expiresAt
                });
                setRecordResult(null);
                setDidResult(null);
                setZkpResult(null);
            }
        };

        updateTimer();
        const interval = setInterval(updateTimer, 1000);
        return () => clearInterval(interval);
    }, [shareSession, shareClockOffsetMs, shareError]);

    // Pre-fill DID or Record ID from link (requires verifier identification before unlocking record)
    useEffect(() => {
        if (activeShareToken) return;
        const queryParams = new URLSearchParams(location.search);
        const didParam = queryParams.get('did');
        if (didParam) {
            setDidForm(prev => ({ ...prev, did: didParam }));
            setZkpForm(prev => ({ ...prev, did: didParam }));
            setVerifyMode('did');
        } else if (recordId && recordId !== 'search') {
            setLookupId(recordId);
            setVerifyMode('record');
        }
    }, [location.search, recordId, activeShareToken]);

    // Handle DID Verification Submission
    const handleDidSubmit = async (e) => {
        e.preventDefault();
        if (!didForm.did.trim()) {
            toastError('Please enter the Student DID');
            return;
        }
        if (!validateVerifierInputs()) return;

        setLoading(true);
        setError('');
        setDidResult(null);

        try {
            const response = await api.post('/verify/did', {
                ...didForm,
                ...verifierInfo,
                ...(activeShareToken ? { shareToken: activeShareToken } : {})
            });
            setDidResult(response.data.data);
            success('Identity & certificates verified! Audit record registered.');
        } catch (err) {
            if (err.response?.status === 410) {
                setShareError({
                    code: err.response?.data?.code || 'LINK_EXPIRED',
                    message: err.response?.data?.message || 'This shared verification link has expired.'
                });
                return;
            }
            const msg = err.response?.data?.message || 'Failed to verify Student DID. Please verify the identifier and try again.';
            setError(msg);
            toastError(msg);
        } finally {
            setLoading(false);
        }
    };

    // Auto-fetch available degrees whenever the verifier enters a Student DID in ZKP mode
    useEffect(() => {
        const cleanDid = zkpForm.did.trim();
        if (!cleanDid || cleanDid.length < 8) {
            setZkpAvailableDegrees([]);
            setZkpDegreesStatus('');
            setZkpForm((prev) => (prev.requiredDegree ? { ...prev, requiredDegree: '' } : prev));
            return undefined;
        }

        let cancelled = false;
        const timer = setTimeout(async () => {
            setZkpDegreesLoading(true);
            setZkpDegreesStatus('');
            try {
                const res = await api.get('/verify/zkp-degrees', { params: { did: cleanDid } });
                if (cancelled) return;
                const degrees = res.data?.data?.degrees || [];
                setZkpAvailableDegrees(degrees);
                if (degrees.length === 0) {
                    setZkpDegreesStatus('No approved credentials found for this DID.');
                    setZkpForm((prev) => ({ ...prev, requiredDegree: '' }));
                } else {
                    setZkpDegreesStatus('');
                    setZkpForm((prev) => {
                        const stillValid = degrees.some((d) => d.title === prev.requiredDegree);
                        if (stillValid) return prev;
                        return { ...prev, requiredDegree: degrees.length === 1 ? degrees[0].title : '' };
                    });
                }
            } catch (err) {
                if (cancelled) return;
                setZkpAvailableDegrees([]);
                setZkpDegreesStatus(err.response?.data?.message || 'Unable to load degrees for this DID.');
                setZkpForm((prev) => (prev.requiredDegree ? { ...prev, requiredDegree: '' } : prev));
            } finally {
                if (!cancelled) {
                    setZkpDegreesLoading(false);
                }
            }
        }, 300);

        return () => {
            cancelled = true;
            clearTimeout(timer);
        };
    }, [zkpForm.did]);

    // Handle ZKP Assertion Submit (ZKBAR-V selective disclosure)
    const selectedZkpDegreeObj = zkpAvailableDegrees.find((d) => d.title === zkpForm.requiredDegree) || null;
    const selectedZkpHasCgpa = selectedZkpDegreeObj ? Boolean(selectedZkpDegreeObj.hasCgpa) : true;

    const handleZkpSubmit = async (e) => {
        e.preventDefault();
        if (!zkpForm.did.trim()) {
            toastError('Please enter the Student DID');
            return;
        }
        if (!zkpForm.requiredDegree) {
            toastError('Please select a degree or credential from the dropdown');
            return;
        }
        if (selectedZkpHasCgpa && (zkpForm.exactCgpa === '' || Number.isNaN(parseFloat(zkpForm.exactCgpa)))) {
            toastError('Please enter the exact CGPA value to verify');
            return;
        }
        if (!validateVerifierInputs()) return;

        setZkpLoading(true);
        setError('');
        setZkpResult(null);

        try {
            const response = await api.post('/verify/zkp-assertion', {
                did: zkpForm.did,
                ...(selectedZkpHasCgpa ? { exactCgpa: zkpForm.exactCgpa } : {}),
                requiredDegree: zkpForm.requiredDegree,
                ...verifierInfo,
                ...(activeShareToken ? { shareToken: activeShareToken } : {})
            });
            setZkpResult(response.data.data);
            success('Zero-Knowledge Proof assertion generated & verified!');
        } catch (err) {
            if (err.response?.status === 410) {
                setShareError({
                    code: err.response?.data?.code || 'LINK_EXPIRED',
                    message: err.response?.data?.message || 'This shared verification link has expired.'
                });
                return;
            }
            const msg = err.response?.data?.message || 'Failed to evaluate Zero-Knowledge assertion proof.';
            setError(msg);
            toastError(msg);
        } finally {
            setZkpLoading(false);
        }
    };

    // Handle Live File Tamper-Detection Submit
    const handleTamperCheck = async (file) => {
        if (!file) return;
        if (!validateVerifierInputs()) return;

        setTamperLoading(true);
        setError('');
        setTamperResult(null);

        if (file.type.startsWith('image/')) {
            const reader = new FileReader();
            reader.onload = (e) => setTamperFilePreview(e.target.result);
            reader.readAsDataURL(file);
        } else {
            setTamperFilePreview(null);
        }

        const formData = new FormData();
        formData.append('file', file);
        formData.append('verifierOrg', verifierInfo.verifierOrg.trim());
        formData.append('verifierName', verifierInfo.verifierName.trim());
        formData.append('reason', verifierInfo.reason.trim());
        if (verifierInfo.verifierEmail.trim()) {
            formData.append('verifierEmail', verifierInfo.verifierEmail.trim());
        }

        try {
            const response = await api.post('/verify/file-tamper-check', formData, {
                headers: { 'Content-Type': 'multipart/form-data' }
            });
            setTamperResult(response.data);
            if (response.data.isAuthentic) {
                success('Document is 100% authentic and unaltered on the blockchain!');
            } else if (response.data.isRevoked) {
                toastError('Warning: This academic certificate is marked REVOKED!');
            } else {
                toastError('Tampering detected! SHA-256 hash does not match blockchain ledger.');
            }
        } catch (err) {
            const msg = err.response?.data?.message || 'Error processing file tamper check.';
            setError(msg);
            toastError(msg);
        } finally {
            setTamperLoading(false);
        }
    };

    // Handle Shared / Direct Certificate Unlock Submit
    const handleRecordSubmit = (e) => {
        e.preventDefault();
        const cleanId = lookupId.trim();
        if (!cleanId) return;
        if (!validateVerifierInputs()) return;
        verifySingleRecord(cleanId);
    };

    const handleCopy = (text, message = 'Copied to clipboard') => {
        navigator.clipboard.writeText(text);
        success(message);
    };

    const handlePrint = () => {
        window.print();
    };

    const renderVerifierIdentityFields = () => (
        <div style={{
            padding: '1rem',
            marginBottom: '1.15rem',
            background: 'rgba(15, 23, 42, 0.55)',
            border: '1px solid rgba(148, 163, 184, 0.18)',
            borderRadius: 'var(--radius-md)'
        }}>
            <div style={{ fontSize: '0.78rem', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.05em', color: '#a5b4fc', marginBottom: '0.75rem' }}>
                Verifier Details (Logged in Student Audit Trail)
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: '0.9rem' }}>
                <div className="input-group" style={{ marginBottom: 0 }}>
                    <label className="input-label">Company / Institute / University Name *</label>
                    <input
                        type="text"
                        className="input-field"
                        placeholder="e.g. Infosys Ltd, VTU, Stanford University"
                        value={verifierInfo.verifierOrg}
                        onChange={(e) => setVerifierInfo((prev) => ({ ...prev, verifierOrg: e.target.value }))}
                        required
                    />
                </div>

                <div className="input-group" style={{ marginBottom: 0 }}>
                    <label className="input-label">Verifier Full Name *</label>
                    <input
                        type="text"
                        className="input-field"
                        placeholder="e.g. Priya Sharma (HR / Admissions Officer)"
                        value={verifierInfo.verifierName}
                        onChange={(e) => setVerifierInfo((prev) => ({ ...prev, verifierName: e.target.value }))}
                        required
                    />
                </div>

                <div className="input-group" style={{ marginBottom: 0 }}>
                    <label className="input-label">Reason for Verification *</label>
                    <input
                        type="text"
                        className="input-field"
                        placeholder="e.g. Campus hiring, Background verification, Admissions"
                        value={verifierInfo.reason}
                        onChange={(e) => setVerifierInfo((prev) => ({ ...prev, reason: e.target.value }))}
                        required
                    />
                </div>

                <div className="input-group" style={{ marginBottom: 0 }}>
                    <label className="input-label">Official Contact Email (Optional)</label>
                    <input
                        type="email"
                        className="input-field"
                        placeholder="e.g. hr-verify@company.com"
                        value={verifierInfo.verifierEmail}
                        onChange={(e) => setVerifierInfo((prev) => ({ ...prev, verifierEmail: e.target.value }))}
                    />
                </div>
            </div>
        </div>
    );

    const getVerificationBadge = (state) => {
        switch (state) {
            case 'verified':
                return {
                    class: 'badge-success',
                    icon: <IconCheckCircle size={16} />,
                    title: 'Cryptographically Verified on Ethereum'
                };
            case 'approved_pending_blockchain':
                return {
                    class: 'badge-warning',
                    icon: <IconClock size={16} />,
                    title: 'Quorum Approved — Blockchain Mining Pending'
                };
            case 'revoked':
                return {
                    class: 'badge-danger',
                    icon: <IconAlertCircle size={16} />,
                    title: 'Certificate Revoked by Authority'
                };
            default:
                return {
                    class: 'badge-danger',
                    icon: <IconAlertCircle size={16} />,
                    title: 'Unverified / Invalid Record'
                };
        }
    };

    return (
        <div style={{ minHeight: '100vh', display: 'flex', flexDirection: 'column' }}>
            {/* Header */}
            <header style={{
                background: 'rgba(9, 13, 22, 0.88)',
                backdropFilter: 'blur(12px)',
                borderBottom: '1px solid var(--glass-border)',
                padding: '0.75rem 1.5rem',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                position: 'sticky',
                top: 0,
                zIndex: 50
            }}>
                <Link to="/" style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
                    <div style={{
                        width: '36px',
                        height: '36px',
                        borderRadius: 'var(--radius-md)',
                        background: 'var(--color-primary)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        color: 'white'
                    }}>
                        <IconShieldCheck size={20} />
                    </div>
                    <span style={{ fontWeight: 700, fontSize: '1.08rem', color: '#f8fafc' }}>
                        VeriChain
                    </span>
                    <span style={{ fontSize: '0.72rem', textTransform: 'uppercase', letterSpacing: '0.06em', color: 'var(--color-text-muted)' }}>
                        | Public Trust Gateway
                    </span>
                </Link>
            </header>

            <main className="container" style={{ maxWidth: '920px', padding: '2.25rem 1rem 4.5rem', flex: 1 }}>
                {activeShareToken && shareLoading ? (
                    <div className="card fade-in" style={{ padding: '2.5rem', textAlign: 'center' }}>
                        <div className="loading">Validating timed verification link...</div>
                    </div>
                ) : activeShareToken && shareError ? (
                    <div
                        className="card fade-in"
                        style={{
                            padding: '2.5rem',
                            textAlign: 'center',
                            borderColor: 'rgba(239, 68, 68, 0.35)',
                            background: 'rgba(239, 68, 68, 0.06)'
                        }}
                    >
                        <div style={{
                            width: '56px',
                            height: '56px',
                            borderRadius: '50%',
                            background: 'rgba(239, 68, 68, 0.16)',
                            color: '#fca5a5',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            margin: '0 auto 1rem'
                        }}>
                            <IconClock size={28} />
                        </div>
                        <h2 style={{ margin: '0 0 0.5rem', color: '#fee2e2' }}>
                            {shareError.code === 'LINK_REVOKED' ? 'Verification Link Deactivated' : 'Verification Link Expired'}
                        </h2>
                        <p style={{ color: 'var(--color-text-secondary)', maxWidth: '480px', margin: '0 auto 1.25rem', fontSize: '0.92rem' }}>
                            {shareError.message}
                        </p>
                        {shareError.expiresAt && (
                            <p style={{ fontSize: '0.8rem', color: 'var(--color-text-muted)', marginBottom: 0 }}>
                                Expired at: {new Date(shareError.expiresAt).toLocaleString()}
                            </p>
                        )}
                    </div>
                ) : (
                    <>
                        {shareSession && (
                            <div
                                className="card fade-in"
                                style={{
                                    marginBottom: '1.25rem',
                                    padding: '1.1rem 1.4rem',
                                    display: 'flex',
                                    alignItems: 'center',
                                    justifyContent: 'space-between',
                                    flexWrap: 'wrap',
                                    gap: '1rem',
                                    borderColor: shareRemainingMs < 600000
                                        ? 'rgba(245, 158, 11, 0.45)'
                                        : 'rgba(16, 185, 129, 0.4)',
                                    background: shareRemainingMs < 600000
                                        ? 'rgba(245, 158, 11, 0.08)'
                                        : 'rgba(16, 185, 129, 0.08)'
                                }}
                            >
                                <div>
                                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                                        <span className="badge badge-success" style={{ fontSize: '0.72rem' }}>
                                            Timed Verification Link Active
                                        </span>
                                        {shareSession.label && (
                                            <span style={{ fontSize: '0.82rem', fontWeight: 600, color: '#f8fafc' }}>
                                                • {shareSession.label}
                                            </span>
                                        )}
                                    </div>
                                    <div style={{ fontSize: '0.82rem', color: 'var(--color-text-secondary)', marginTop: '0.35rem' }}>
                                        Limit: <strong>{formatDurationLabel(shareSession.durationMinutes)}</strong>
                                        {' • '}Opened <strong>{shareSession.openCount || 1}</strong> time{(shareSession.openCount || 1) === 1 ? '' : 's'}
                                        {' • '}Expires {new Date(shareSession.expiresAt).toLocaleString()}
                                    </div>
                                </div>

                                <div style={{
                                    padding: '0.55rem 0.95rem',
                                    borderRadius: 'var(--radius-md)',
                                    background: 'rgba(0, 0, 0, 0.35)',
                                    border: '1px solid rgba(255, 255, 255, 0.12)',
                                    textAlign: 'right'
                                }}>
                                    <div style={{ fontSize: '0.68rem', textTransform: 'uppercase', letterSpacing: '0.06em', color: 'var(--color-text-muted)' }}>
                                        Time Remaining
                                    </div>
                                    <div style={{
                                        fontSize: '1.25rem',
                                        fontWeight: 800,
                                        fontVariantNumeric: 'tabular-nums',
                                        color: shareRemainingMs < 600000 ? '#fbbf24' : '#34d399',
                                        display: 'flex',
                                        alignItems: 'center',
                                        gap: '0.4rem'
                                    }}>
                                        <IconClock size={18} />
                                        <span>{formatCountdown(shareRemainingMs)}</span>
                                    </div>
                                </div>
                            </div>
                        )}
                        {/* Hero Card */}
                <div className="card fade-in" style={{ marginBottom: '1.75rem', padding: '1.75rem' }}>
                    <div style={{ marginBottom: '1.25rem' }}>
                        <h1 style={{ fontSize: '1.5rem', margin: '0 0 0.35rem 0' }}>Public Credential Verification</h1>
                        <p style={{ fontSize: '0.9rem', color: 'var(--color-text-secondary)', margin: 0 }}>
                            Verify degrees, transcripts, and academic eligibility anchored on Ethereum without an account.
                        </p>
                    </div>

                    {/* Clean Segmented Mode Tabs */}
                    <div className="tabs" style={{ width: '100%', display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(165px, 1fr))', marginBottom: '1.35rem' }}>
                        <button
                            type="button"
                            className={`tab ${verifyMode === 'did' ? 'active' : ''}`}
                            onClick={() => { setVerifyMode('did'); setError(''); setZkpResult(null); setTamperResult(null); }}
                            style={{ justifyContent: 'center' }}
                        >
                            <IconFingerprint size={16} />
                            <span>Student DID</span>
                        </button>

                        <button
                            type="button"
                            className={`tab ${verifyMode === 'zkp' ? 'active' : ''}`}
                            onClick={() => { setVerifyMode('zkp'); setError(''); setDidResult(null); setTamperResult(null); }}
                            style={{ justifyContent: 'center' }}
                        >
                            <IconShieldCheck size={16} />
                            <span>Zero-Knowledge Proof</span>
                        </button>

                        <button
                            type="button"
                            className={`tab ${verifyMode === 'tamper' ? 'active' : ''}`}
                            onClick={() => { setVerifyMode('tamper'); setError(''); setDidResult(null); setZkpResult(null); }}
                            style={{ justifyContent: 'center' }}
                        >
                            <IconCheckCircle size={16} />
                            <span>Tamper Check</span>
                        </button>
                    </div>

                    {/* MODE 1: VERIFY BY STUDENT DID */}
                    {verifyMode === 'did' && (
                        <form onSubmit={handleDidSubmit} className="fade-in">
                            <div style={{
                                padding: '1rem',
                                background: 'rgba(99, 102, 241, 0.05)',
                                border: '1px solid rgba(99, 102, 241, 0.2)',
                                borderRadius: 'var(--radius-md)',
                                marginBottom: '1.25rem',
                                fontSize: '0.85rem',
                                color: 'var(--color-text-secondary)',
                                lineHeight: 1.5
                            }}>
                                🔒 <strong>Full Portfolio Verification:</strong> Enter the student's W3C Decentralized Identifier (DID) along with your company or institution details. All queries are cryptographically logged in the student's personal Verifier Audit Trail.
                            </div>

                            <div className="input-group">
                                <label className="input-label">Student Decentralized Identifier (DID) *</label>
                                <div className="search-box">
                                    <IconFingerprint size={18} className="text-primary-light" />
                                    <input
                                        type="text"
                                        className="search-input font-mono"
                                        placeholder="did:academic:67c6... or paste student DID"
                                        value={didForm.did}
                                        onChange={(e) => setDidForm({ ...didForm, did: e.target.value })}
                                        required
                                    />
                                </div>
                            </div>

                            {renderVerifierIdentityFields()}

                            <button
                                type="submit"
                                className="btn btn-primary btn-block btn-lg"
                                disabled={loading || !didForm.did.trim() || !verifierComplete}
                            >
                                {loading ? 'Querying Blockchain Ledger...' : 'Access & Verify Student Credentials'}
                            </button>
                        </form>
                    )}

                    {/* MODE 2: ZERO-KNOWLEDGE PROOF (ZKBAR-V SECTION 3.3 GDPR PRIVACY) */}
                    {verifyMode === 'zkp' && (
                        <form onSubmit={handleZkpSubmit} className="fade-in">
                            <div style={{
                                padding: '1rem',
                                background: 'linear-gradient(135deg, rgba(99, 102, 241, 0.08) 0%, rgba(168, 85, 247, 0.08) 100%)',
                                border: '1px solid rgba(168, 85, 247, 0.3)',
                                borderRadius: 'var(--radius-md)',
                                marginBottom: '1.25rem',
                                fontSize: '0.85rem',
                                color: 'var(--color-text-secondary)',
                                lineHeight: 1.5
                            }}>
                                🛡️ <strong>ZKBAR-V Selective Disclosure Protocol (MDPI Sensors 2025):</strong> Verify that a candidate holds the selected degree and an <strong>exact claimed CGPA</strong> (neither greater than nor less than the on-chain value) <em>without</em> revealing their full transcript or exposing the true CGPA when unmatched.
                            </div>

                            <div className="input-group">
                                <label className="input-label">Candidate Student DID *</label>
                                <div className="search-box">
                                    <IconFingerprint size={18} className="text-primary-light" />
                                    <input
                                        type="text"
                                        className="search-input font-mono"
                                        placeholder="did:academic:67c6... (Student DID)"
                                        value={zkpForm.did}
                                        onChange={(e) => setZkpForm({ ...zkpForm, did: e.target.value })}
                                        required
                                    />
                                </div>
                            </div>

                            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: '1rem' }}>
                                <div className="input-group">
                                    <label className="input-label">Select Available Degree / Credential *</label>
                                    <select
                                        className="input-field"
                                        value={zkpForm.requiredDegree}
                                        onChange={(e) => {
                                            const chosenTitle = e.target.value;
                                            const chosenObj = zkpAvailableDegrees.find((d) => d.title === chosenTitle);
                                            setZkpForm((prev) => ({
                                                ...prev,
                                                requiredDegree: chosenTitle,
                                                exactCgpa: chosenObj && !chosenObj.hasCgpa ? '' : prev.exactCgpa
                                            }));
                                        }}
                                        disabled={zkpDegreesLoading || zkpAvailableDegrees.length === 0}
                                        required
                                    >
                                        <option value="">
                                            {!zkpForm.did.trim()
                                                ? '-- Enter Candidate DID first --'
                                                : zkpDegreesLoading
                                                    ? 'Loading available credentials...'
                                                    : zkpAvailableDegrees.length === 0
                                                        ? 'No verified credentials available'
                                                        : '-- Select Degree / Credential --'}
                                        </option>
                                        {zkpAvailableDegrees.map((deg) => (
                                            <option key={deg.title} value={deg.title}>
                                                {deg.title} ({deg.credentialType}{!deg.hasCgpa ? ' • No CGPA' : ''})
                                            </option>
                                        ))}
                                    </select>
                                    {zkpDegreesStatus && (
                                        <span style={{ fontSize: '0.75rem', color: '#f87171', marginTop: '0.25rem', display: 'block' }}>
                                            {zkpDegreesStatus}
                                        </span>
                                    )}
                                </div>

                                <div className="input-group">
                                    <label className="input-label">
                                        {selectedZkpDegreeObj && !selectedZkpHasCgpa
                                            ? 'CGPA Verification (Award / Co-Curricular)'
                                            : 'Claimed CGPA (Exact Value) *'}
                                    </label>
                                    {selectedZkpDegreeObj && !selectedZkpHasCgpa ? (
                                        <div style={{
                                            padding: '0.68rem 0.9rem',
                                            background: 'rgba(16, 185, 129, 0.08)',
                                            border: '1px solid rgba(16, 185, 129, 0.25)',
                                            borderRadius: 'var(--radius-md)',
                                            fontSize: '0.84rem',
                                            color: '#6ee7b7'
                                        }}>
                                            N/A — Uploaded reward/award has no CGPA grade. ZKP verifies on-chain authenticity &amp; non-revoked status.
                                        </div>
                                    ) : (
                                        <>
                                            <input
                                                type="number"
                                                step="0.01"
                                                min="0"
                                                max="10"
                                                className="input-field"
                                                placeholder="e.g. 9.18"
                                                value={zkpForm.exactCgpa}
                                                onChange={(e) => setZkpForm({ ...zkpForm, exactCgpa: e.target.value })}
                                                required={selectedZkpHasCgpa}
                                            />
                                            <span style={{ fontSize: '0.75rem', color: 'var(--color-text-muted)' }}>
                                                ZK prover checks exact equality (CGPA = entered value, not &gt; or &lt;) without disclosing actual CGPA.
                                            </span>
                                        </>
                                    )}
                                </div>
                            </div>

                            {renderVerifierIdentityFields()}

                            <button
                                type="submit"
                                className="btn btn-primary btn-block btn-lg"
                                disabled={
                                    zkpLoading ||
                                    !zkpForm.did.trim() ||
                                    !zkpForm.requiredDegree ||
                                    (selectedZkpHasCgpa && zkpForm.exactCgpa === '') ||
                                    !verifierComplete
                                }
                            >
                                {zkpLoading ? 'Evaluating Zero-Knowledge Proof...' : 'Evaluate Zero-Knowledge Assertion'}
                            </button>
                        </form>
                    )}

                    {/* MODE 3: LIVE FILE TAMPER-DETECTION ENGINE */}
                    {verifyMode === 'tamper' && (
                        <div className="fade-in">
                            <div style={{
                                padding: '1rem',
                                background: 'rgba(16, 185, 129, 0.05)',
                                border: '1px solid rgba(16, 185, 129, 0.25)',
                                borderRadius: 'var(--radius-md)',
                                marginBottom: '1.25rem',
                                fontSize: '0.85rem',
                                color: 'var(--color-text-secondary)',
                                lineHeight: 1.5
                            }}>
                                ⚡ <strong>Live Multi-Stage Tamper Detection:</strong> Enter your verifier details, then upload any academic diploma, PDC, or transcript (SVG, PDF, PNG) to verify its exact SHA-256 digest against Ganache Ethereum.
                            </div>

                            {renderVerifierIdentityFields()}

                            <div
                                style={{
                                    border: '2px dashed var(--glass-border)',
                                    borderRadius: 'var(--radius-lg)',
                                    padding: '2.5rem 1.5rem',
                                    textAlign: 'center',
                                    background: 'rgba(255, 255, 255, 0.02)',
                                    cursor: verifierComplete ? 'pointer' : 'not-allowed',
                                    opacity: verifierComplete ? 1 : 0.65,
                                    transition: 'all 0.2s ease'
                                }}
                                onClick={() => {
                                    if (!validateVerifierInputs()) return;
                                    document.getElementById('tamperFileInput').click();
                                }}
                                onDragOver={(e) => { e.preventDefault(); e.stopPropagation(); }}
                                onDrop={(e) => {
                                    e.preventDefault();
                                    e.stopPropagation();
                                    if (e.dataTransfer.files?.[0]) {
                                        handleTamperCheck(e.dataTransfer.files[0]);
                                    }
                                }}
                            >
                                <input
                                    id="tamperFileInput"
                                    type="file"
                                    style={{ display: 'none' }}
                                    onChange={(e) => {
                                        const selected = e.target.files?.[0];
                                        e.target.value = '';
                                        if (selected) handleTamperCheck(selected);
                                    }}
                                    accept=".svg,.pdf,.png,.jpg,.jpeg,.doc,.docx"
                                />

                                <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '0.75rem' }}>
                                    <div style={{
                                        width: '56px',
                                        height: '56px',
                                        borderRadius: '50%',
                                        background: 'rgba(16, 185, 129, 0.15)',
                                        display: 'flex',
                                        alignItems: 'center',
                                        justifyContent: 'center',
                                        color: '#34d399'
                                    }}>
                                        <IconUpload size={28} />
                                    </div>
                                    <p style={{ margin: 0, fontSize: '1rem', color: 'var(--color-text-primary)' }}>
                                        <strong>Click to select certificate</strong> or drag &amp; drop document here
                                    </p>
                                    <span style={{ fontSize: '0.8rem', color: 'var(--color-text-muted)' }}>
                                        {verifierComplete
                                            ? 'Supports SVG Diplomas, PDFs, PNG, JPG (Full SHA-256 Cryptographic Hash Check)'
                                            : 'Please fill Company/Institute/University Name, Your Name, and Reason above first'}
                                    </span>
                                </div>
                            </div>
                        </div>
                    )}

                    {/* DIRECT / SHARED CERTIFICATE VERIFICATION GATE */}
                    {verifyMode === 'record' && (
                        <form onSubmit={handleRecordSubmit} className="fade-in">
                            <div style={{
                                padding: '0.95rem 1rem',
                                background: 'rgba(99, 102, 241, 0.08)',
                                border: '1px solid rgba(99, 102, 241, 0.25)',
                                borderRadius: 'var(--radius-md)',
                                marginBottom: '1.15rem',
                                fontSize: '0.86rem',
                                color: 'var(--color-text-secondary)'
                            }}>
                                <strong>
                                    {shareSession?.recordTitle
                                        ? `Shared Certificate: ${shareSession.recordTitle}`
                                        : 'Certificate Verification Access'}
                                </strong>
                                {shareSession?.student?.name ? ` • Student: ${shareSession.student.name}` : ''}
                                <div style={{ marginTop: '0.25rem', fontSize: '0.8rem', color: 'var(--color-text-muted)' }}>
                                    Enter your Company / Institute / University name, full name, and reason below to verify this credential on the blockchain.
                                </div>
                            </div>

                            {renderVerifierIdentityFields()}

                            <button
                                type="submit"
                                className="btn btn-primary btn-block btn-lg"
                                disabled={!lookupId.trim() || !verifierComplete || loading}
                            >
                                <IconShieldCheck size={16} />
                                <span>{loading ? 'Verifying Credential...' : 'Verify Certificate & Log Audit'}</span>
                            </button>
                        </form>
                    )}
                </div>

                {/* Loading indicators */}
                {(loading || zkpLoading || tamperLoading) && (
                    <div className="card loading" style={{ padding: '3.5rem', textAlign: 'center' }}>
                        {zkpLoading ? 'Evaluating Zero-Knowledge cryptographic commitment on chain...' :
                         tamperLoading ? 'Computing 256-bit cryptographic digest and executing blockchain tamper check...' :
                         'Querying Ganache Ethereum smart contract state...'}
                    </div>
                )}

                {/* Error Banner */}
                {error && !loading && !zkpLoading && !tamperLoading && (
                    <div className="card alert-error fade-in" style={{ padding: '2rem', textAlign: 'center' }}>
                        <IconAlertCircle size={36} style={{ margin: '0 auto 1rem', display: 'block' }} />
                        <h3 style={{ color: 'var(--color-danger-light)', marginBottom: '0.5rem' }}>Verification Check Failed</h3>
                        <p style={{ color: 'var(--color-text-secondary)', marginBottom: '1.5rem' }}>{error}</p>
                    </div>
                )}

                {/* RESULT A: ZKP ASSERTION RESULT (ZKBAR-V) */}
                {zkpResult && !zkpLoading && (
                    <div className="card fade-in" style={{
                        padding: '2rem',
                        border: zkpResult.assertionResult
                            ? '1px solid rgba(16, 185, 129, 0.4)'
                            : '1px solid rgba(239, 68, 68, 0.4)',
                        background: 'linear-gradient(135deg, rgba(15, 23, 42, 0.9) 0%, rgba(30, 27, 75, 0.6) 100%)',
                        marginBottom: '2rem'
                    }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '1rem', borderBottom: '1px solid rgba(255,255,255,0.08)', paddingBottom: '1.25rem' }}>
                            <div>
                                <span style={{ fontSize: '0.75rem', textTransform: 'uppercase', letterSpacing: '0.08em', fontWeight: 700, color: zkpResult.assertionResult ? '#34d399' : '#f87171' }}>
                                    {zkpResult.assertionResult ? '✓ Cryptographic Zero-Knowledge Assertion Satisfied' : '✕ Assertion Criteria Not Satisfied'}
                                </span>
                                <h2 style={{ fontSize: '1.5rem', margin: '0.35rem 0 0.15rem', color: '#f8fafc' }}>
                                    {zkpResult.proofProtocol}
                                </h2>
                                <p style={{ fontSize: '0.85rem', color: 'var(--color-text-secondary)', margin: 0 }}>
                                    Audited for: <strong>{zkpResult.verifier?.organization}</strong> • Reason: <em>"{zkpResult.verifier?.reason}"</em>
                                </p>
                            </div>
                            <span className={`badge ${zkpResult.assertionResult ? 'badge-success' : 'badge-danger'}`} style={{ padding: '0.5rem 1rem', fontSize: '0.85rem' }}>
                                {zkpResult.assertionResult ? <IconCheckCircle size={16} /> : <IconAlertCircle size={16} />}
                                <span>{zkpResult.assertionResult ? 'ELIGIBILITY CRITERIA PROVEN' : 'CRITERIA FAILED'}</span>
                            </span>
                        </div>

                        {/* Assertion Statement */}
                        <div style={{ margin: '1.25rem 0', padding: '1rem', background: 'rgba(0,0,0,0.3)', borderRadius: 'var(--radius-md)', borderLeft: `4px solid ${zkpResult.assertionResult ? '#10b981' : '#ef4444'}` }}>
                            <div style={{ fontSize: '0.75rem', color: 'var(--color-text-muted)', marginBottom: '0.25rem', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                                Evaluated Cryptographic Statement
                            </div>
                            <div style={{ fontSize: '0.95rem', color: '#e2e8f0', lineHeight: 1.5 }}>
                                "{zkpResult.statement}"
                            </div>
                        </div>

                        {/* Privacy & Protocol Guarantee Badges */}
                        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '0.75rem', margin: '1.25rem 0' }}>
                            <div style={{ padding: '0.75rem 1rem', background: 'rgba(255,255,255,0.03)', borderRadius: 'var(--radius-md)', border: '1px solid rgba(255,255,255,0.06)' }}>
                                <div style={{ fontSize: '0.7rem', color: 'var(--color-text-muted)' }}>GDPR / FERPA COMPLIANCE</div>
                                <div style={{ fontSize: '0.9rem', fontWeight: 600, color: '#38bdf8', marginTop: '0.2rem' }}>
                                    🔒 Zero PII Exposed
                                </div>
                            </div>
                            <div style={{ padding: '0.75rem 1rem', background: 'rgba(255,255,255,0.03)', borderRadius: 'var(--radius-md)', border: '1px solid rgba(255,255,255,0.06)' }}>
                                <div style={{ fontSize: '0.7rem', color: 'var(--color-text-muted)' }}>
                                    {zkpResult.details?.cgpaApplicable === false ? 'AWARD / CO-CURRICULAR' : 'EXACT CGPA VERIFICATION'}
                                </div>
                                <div style={{ fontSize: '0.9rem', fontWeight: 600, color: zkpResult.details?.cgpaCriterionMet ? '#34d399' : '#f87171', marginTop: '0.2rem' }}>
                                    {zkpResult.details?.cgpaApplicable === false
                                        ? (zkpResult.details?.cgpaCriterionMet ? '✓ No CGPA Required (Authentic Award)' : '✕ Unexpected CGPA Claimed')
                                        : (zkpResult.details?.cgpaCriterionMet ? '✓ Exact CGPA Matched' : '✕ Exact CGPA Mismatch')}
                                </div>
                            </div>
                            <div style={{ padding: '0.75rem 1rem', background: 'rgba(255,255,255,0.03)', borderRadius: 'var(--radius-md)', border: '1px solid rgba(255,255,255,0.06)' }}>
                                <div style={{ fontSize: '0.7rem', color: 'var(--color-text-muted)' }}>DEGREE MATCH CHECK</div>
                                <div style={{ fontSize: '0.9rem', fontWeight: 600, color: zkpResult.details?.degreeCriterionMet ? '#34d399' : '#f87171', marginTop: '0.2rem' }}>
                                    {zkpResult.details?.degreeCriterionMet ? '✓ Degree Verified' : '✕ Degree Mismatch'}
                                </div>
                            </div>
                            <div style={{ padding: '0.75rem 1rem', background: 'rgba(255,255,255,0.03)', borderRadius: 'var(--radius-md)', border: '1px solid rgba(255,255,255,0.06)' }}>
                                <div style={{ fontSize: '0.7rem', color: 'var(--color-text-muted)' }}>BLOCKCHAIN ON-CHAIN STATE</div>
                                <div style={{ fontSize: '0.9rem', fontWeight: 600, color: '#34d399', marginTop: '0.2rem' }}>
                                    {zkpResult.details?.credentialStatus || 'VERIFIED & UNREVOKED'}
                                </div>
                            </div>
                        </div>

                        {/* ZK Proof Commitment Hash */}
                        <div style={{ padding: '0.75rem 1rem', background: 'rgba(0,0,0,0.4)', borderRadius: 'var(--radius-md)', fontFamily: 'var(--font-mono)', fontSize: '0.775rem' }}>
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.25rem' }}>
                                <span style={{ color: 'var(--color-text-muted)' }}>CRYPTOGRAPHIC ZK COMMITMENT HASH:</span>
                                <button className="copy-icon-btn" onClick={() => handleCopy(zkpResult.zkProofHash, 'ZK Proof Hash copied')} title="Copy Proof Commitment">
                                    <IconCopy size={14} />
                                </button>
                            </div>
                            <span style={{ color: '#a78bfa', wordBreak: 'break-all' }}>{zkpResult.zkProofHash}</span>
                        </div>
                    </div>
                )}

                {/* RESULT B: LIVE TAMPER-DETECTION ENGINE RESULT */}
                {tamperResult && !tamperLoading && (
                    <div className="card fade-in" style={{
                        padding: '2rem',
                        border: tamperResult.isAuthentic
                            ? '2px solid rgba(16, 185, 129, 0.5)'
                            : '2px solid rgba(239, 68, 68, 0.5)',
                        background: tamperResult.isAuthentic
                            ? 'linear-gradient(135deg, rgba(16, 185, 129, 0.06) 0%, rgba(15, 23, 42, 0.85) 100%)'
                            : 'linear-gradient(135deg, rgba(239, 68, 68, 0.08) 0%, rgba(15, 23, 42, 0.85) 100%)',
                        marginBottom: '2rem'
                    }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '1rem', marginBottom: '1.25rem', borderBottom: '1px solid rgba(255,255,255,0.08)', paddingBottom: '1rem' }}>
                            <div style={{
                                width: '48px',
                                height: '48px',
                                borderRadius: '50%',
                                background: tamperResult.isAuthentic ? 'rgba(16, 185, 129, 0.2)' : 'rgba(239, 68, 68, 0.2)',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                color: tamperResult.isAuthentic ? '#34d399' : '#f87171'
                            }}>
                                {tamperResult.isAuthentic ? <IconShieldCheck size={28} /> : <IconAlertCircle size={28} />}
                            </div>
                            <div>
                                <span style={{ fontSize: '0.75rem', textTransform: 'uppercase', letterSpacing: '0.08em', fontWeight: 700, color: tamperResult.isAuthentic ? '#34d399' : '#f87171' }}>
                                    Live Tamper-Detection Engine Analysis
                                </span>
                                <h2 style={{ fontSize: '1.4rem', margin: '0.2rem 0 0', color: '#f8fafc' }}>
                                    {tamperResult.isAuthentic ? 'AUTHENTIC & UNALTERED (ZERO BYTES MODIFIED)' :
                                     tamperResult.isRevoked ? 'CERTIFICATE REVOKED BY UNIVERSITY' :
                                     'TAMPERING DETECTED / RECORD UNREGISTERED'}
                                </h2>
                            </div>
                        </div>

                        <p style={{ fontSize: '0.95rem', color: tamperResult.isAuthentic ? '#a7f3d0' : '#fca5a5', lineHeight: 1.5, marginBottom: '1.25rem' }}>
                            {tamperResult.message}
                        </p>

                        {tamperFilePreview && (
                            <div style={{ marginBottom: '1.25rem', textAlign: 'center' }}>
                                <img
                                    src={tamperFilePreview}
                                    alt={tamperResult.fileName || 'Inspected Document Preview'}
                                    style={{ maxWidth: '300px', maxHeight: '180px', borderRadius: 'var(--radius-md)', border: '1px solid rgba(255,255,255,0.15)', boxShadow: '0 4px 12px rgba(0,0,0,0.4)' }}
                                />
                            </div>
                        )}

                        {/* File Details Grid */}
                        <div style={{
                            display: 'grid',
                            gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
                            gap: '0.75rem',
                            marginBottom: '1.25rem',
                            padding: '1rem',
                            background: 'rgba(0,0,0,0.3)',
                            borderRadius: 'var(--radius-md)'
                        }}>
                            <div>
                                <span style={{ fontSize: '0.7rem', color: 'var(--color-text-muted)', display: 'block' }}>TESTED FILE:</span>
                                <strong style={{ color: '#f1f5f9', fontSize: '0.85rem' }}>{tamperResult.fileName}</strong>
                            </div>
                            <div>
                                <span style={{ fontSize: '0.7rem', color: 'var(--color-text-muted)', display: 'block' }}>FILE SIZE:</span>
                                <strong style={{ color: '#f1f5f9', fontSize: '0.85rem' }}>{(tamperResult.fileSize / 1024).toFixed(1)} KB</strong>
                            </div>
                            <div>
                                <span style={{ fontSize: '0.7rem', color: 'var(--color-text-muted)', display: 'block' }}>DIGEST ALGORITHM:</span>
                                <strong style={{ color: '#38bdf8', fontSize: '0.85rem' }}>SHA-256 (256-bit hash)</strong>
                            </div>
                        </div>

                        {/* Computed Hash Box */}
                        <div style={{ padding: '0.75rem 1rem', background: 'rgba(0,0,0,0.5)', borderRadius: 'var(--radius-md)', fontFamily: 'var(--font-mono)', fontSize: '0.775rem', marginBottom: '1.25rem' }}>
                            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '0.25rem' }}>
                                <span style={{ color: 'var(--color-text-muted)' }}>COMPUTED FILE SHA-256 HASH:</span>
                                <button className="copy-icon-btn" onClick={() => handleCopy(tamperResult.computedHash, 'Hash copied')}>
                                    <IconCopy size={14} />
                                </button>
                            </div>
                            <span style={{ color: tamperResult.isAuthentic ? '#34d399' : '#f87171', wordBreak: 'break-all' }}>
                                {tamperResult.computedHash}
                            </span>
                        </div>

                        {/* If Authentic: Display Matched Credential Details */}
                        {tamperResult.matchedRecord && (
                            <div style={{
                                padding: '1.25rem',
                                background: 'rgba(255,255,255,0.03)',
                                borderRadius: 'var(--radius-md)',
                                border: '1px solid rgba(255,255,255,0.08)'
                            }}>
                                <div style={{ fontSize: '0.8rem', textTransform: 'uppercase', letterSpacing: '0.06em', color: '#38bdf8', fontWeight: 600, marginBottom: '0.75rem' }}>
                                    Matching On-Chain Academic Credential
                                </div>
                                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '0.75rem' }}>
                                    <div>
                                        <span style={{ fontSize: '0.7rem', color: 'var(--color-text-muted)', display: 'block' }}>CREDENTIAL TITLE:</span>
                                        <strong style={{ color: '#f8fafc', fontSize: '0.9rem' }}>{tamperResult.matchedRecord.title}</strong>
                                    </div>
                                    <div>
                                        <span style={{ fontSize: '0.7rem', color: 'var(--color-text-muted)', display: 'block' }}>STUDENT NAME / USN:</span>
                                        <strong style={{ color: '#f8fafc', fontSize: '0.9rem' }}>
                                            {tamperResult.matchedRecord.studentName} {tamperResult.matchedRecord.usn && `(${tamperResult.matchedRecord.usn})`}
                                        </strong>
                                    </div>
                                    {tamperResult.matchedRecord.cgpa && (
                                        <div>
                                            <span style={{ fontSize: '0.7rem', color: 'var(--color-text-muted)', display: 'block' }}>CGPA & HONORS:</span>
                                            <strong style={{ color: '#34d399', fontSize: '0.9rem' }}>
                                                {tamperResult.matchedRecord.cgpa} {tamperResult.matchedRecord.gradeClass && `• ${tamperResult.matchedRecord.gradeClass}`}
                                            </strong>
                                        </div>
                                    )}
                                    <div>
                                        <span style={{ fontSize: '0.7rem', color: 'var(--color-text-muted)', display: 'block' }}>BLOCKCHAIN TX:</span>
                                        <span style={{ color: '#a78bfa', fontFamily: 'var(--font-mono)', fontSize: '0.75rem', wordBreak: 'break-all' }}>
                                            {tamperResult.matchedRecord.blockchainTxId || 'Queued'}
                                        </span>
                                    </div>
                                </div>
                            </div>
                        )}
                    </div>
                )}

                {/* RESULT 1: DID VERIFICATION MULTI-CERTIFICATE PORTFOLIO */}
                {didResult && !loading && (
                    <div className="card fade-in" style={{ padding: '2.5rem', border: '1px solid rgba(99, 102, 241, 0.35)' }}>
                        <div style={{
                            display: 'flex',
                            justifyContent: 'space-between',
                            alignItems: 'flex-start',
                            flexWrap: 'wrap',
                            gap: '1rem',
                            paddingBottom: '1.5rem',
                            borderBottom: '1px solid rgba(255, 255, 255, 0.08)'
                        }}>
                            <div>
                                <span style={{
                                    fontSize: '0.75rem',
                                    textTransform: 'uppercase',
                                    letterSpacing: '0.08em',
                                    fontWeight: 700,
                                    color: 'var(--color-primary-light)'
                                }}>
                                    ✓ Verified Student Identity
                                </span>
                                <h1 style={{ fontSize: '1.75rem', margin: '0.4rem 0 0.2rem', color: '#f8fafc' }}>
                                    {didResult.student.name || didResult.student.email}
                                </h1>
                                <div style={{ fontSize: '0.85rem', color: 'var(--color-primary-light)', marginBottom: '0.35rem' }}>
                                    ✉ {didResult.student.email}
                                </div>
                                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.65rem', alignItems: 'center', color: 'var(--color-text-secondary)', fontSize: '0.85rem' }}>
                                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                                        <IconBuilding size={15} />
                                        <span>{didResult.student.organization} • {didResult.student.branch}</span>
                                    </div>
                                    {didResult.student.usn && (
                                        <span style={{ color: '#38bdf8', fontWeight: 600 }}>
                                            🆔 USN: {didResult.student.usn}
                                        </span>
                                    )}
                                    {didResult.student.course && (
                                        <span>🎓 {didResult.student.course}</span>
                                    )}
                                    {didResult.student.batch && (
                                        <span>📅 Batch: {didResult.student.batch}</span>
                                    )}
                                </div>
                            </div>

                            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: '0.5rem' }}>
                                <span className="badge badge-blockchain" style={{ padding: '0.4rem 0.85rem' }}>
                                    <IconFingerprint size={14} />
                                    <span>{didResult.student.did}</span>
                                </span>
                                <span style={{ fontSize: '0.75rem', color: 'var(--color-text-muted)' }}>
                                    {didResult.records.length} Certified Academic Record{didResult.records.length !== 1 ? 's' : ''}
                                </span>
                            </div>
                        </div>

                        {/* Audit Logging Confirmation */}
                        <div style={{
                            margin: '1.25rem 0',
                            padding: '0.85rem 1rem',
                            background: 'rgba(16, 185, 129, 0.08)',
                            border: '1px solid rgba(16, 185, 129, 0.25)',
                            borderRadius: 'var(--radius-md)',
                            fontSize: '0.825rem',
                            color: 'var(--color-success-light)',
                            display: 'flex',
                            alignItems: 'center',
                            gap: '0.5rem'
                        }}>
                            <IconCheck size={16} />
                            <span>
                                <strong>Audit Trail Logged:</strong> Verified by <strong>{didResult.verifier.organization}</strong> ({didResult.verifier.name}) for reason: <em>"{didResult.verifier.reason}"</em>.
                            </span>
                        </div>

                        {/* Certificate Cards Grid */}
                        <h3 style={{ fontSize: '1.25rem', margin: '1.5rem 0 1rem' }}>Certified Academic Credentials</h3>
                        {didResult.records.length === 0 ? (
                            <p style={{ color: 'var(--color-text-muted)' }}>No certificates currently issued to this student.</p>
                        ) : (
                            <div style={{ display: 'grid', gap: '1.25rem' }}>
                                {didResult.records.map(record => {
                                    const b = getVerificationBadge(record.verificationState);

                                    return (
                                        <div key={record.certificateId} style={{
                                            padding: '1.5rem',
                                            background: 'rgba(255, 255, 255, 0.02)',
                                            border: '1px solid var(--glass-border)',
                                            borderRadius: 'var(--radius-lg)',
                                            display: 'flex',
                                            flexDirection: 'column',
                                            gap: '0.85rem'
                                        }}>
                                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '0.5rem' }}>
                                                <div>
                                                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                                                        <h4 style={{ margin: 0, fontSize: '1.15rem' }}>{record.title}</h4>
                                                        {record.credentialType && (
                                                            <span className="badge" style={{ textTransform: 'capitalize', background: 'rgba(99, 102, 241, 0.2)', color: '#a5b4fc', fontSize: '0.75rem' }}>
                                                                {record.credentialType}
                                                            </span>
                                                        )}
                                                        {record.isSoulbound && (
                                                            <span className="badge" style={{ background: 'rgba(217, 70, 239, 0.15)', color: '#f0abfc', fontSize: '0.75rem' }}>
                                                                🔒 Soulbound (ERC-5192)
                                                            </span>
                                                        )}
                                                    </div>

                                                    {/* Academic Specifics (Issuing College, CGPA, Honors, Batch) */}
                                                    {(record.issuingInstitution || record.cgpa || record.gradeClass || record.convocationBatch) && (
                                                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.75rem', marginTop: '0.4rem', fontSize: '0.825rem' }}>
                                                            {record.issuingInstitution && (
                                                                <span style={{ color: '#a5b4fc', fontWeight: 600 }}>
                                                                    🏛️ Issued by: {record.issuingInstitution}
                                                                </span>
                                                            )}
                                                            {record.cgpa && (
                                                                <span style={{ color: '#34d399', fontWeight: 600 }}>
                                                                    🎯 CGPA: {record.cgpa}
                                                                </span>
                                                            )}
                                                            {record.gradeClass && (
                                                                <span style={{ color: '#fde047' }}>
                                                                    🎖️ {record.gradeClass}
                                                                </span>
                                                            )}
                                                            {record.convocationBatch && (
                                                                <span style={{ color: 'var(--color-text-secondary)' }}>
                                                                    🎓 Convocation Batch: {record.convocationBatch}
                                                                </span>
                                                            )}
                                                        </div>
                                                    )}

                                                    {record.description && (
                                                        <p style={{ margin: '0.35rem 0 0', fontSize: '0.85rem', color: 'var(--color-text-secondary)' }}>
                                                            {record.description}
                                                        </p>
                                                    )}
                                                </div>
                                                <span className={`badge ${b.class}`}>
                                                    {b.icon}
                                                    <span>{b.title}</span>
                                                </span>
                                            </div>

                                            {/* Cryptographic Hashes */}
                                            <div style={{
                                                display: 'grid',
                                                gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))',
                                                gap: '0.75rem',
                                                fontSize: '0.75rem',
                                                fontFamily: 'var(--font-mono)',
                                                background: 'rgba(0,0,0,0.3)',
                                                padding: '0.75rem 1rem',
                                                borderRadius: 'var(--radius-md)'
                                            }}>
                                                <div>
                                                    <span style={{ color: 'var(--color-text-muted)', display: 'block', fontSize: '0.7rem' }}>SHA-256 HASH:</span>
                                                    <span style={{ color: 'var(--color-text-primary)', wordBreak: 'break-all' }}>
                                                        {record.fileHash}
                                                    </span>
                                                </div>
                                                <div>
                                                    <span style={{ color: 'var(--color-text-muted)', display: 'block', fontSize: '0.7rem' }}>BLOCKCHAIN TX:</span>
                                                    <span style={{ color: 'var(--color-primary-light)', wordBreak: 'break-all' }}>
                                                        {record.transactionReference || 'Queued'}
                                                    </span>
                                                </div>
                                            </div>

                                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.75rem', marginTop: '0.5rem' }}>
                                                <span style={{ fontSize: '0.8rem', color: 'var(--color-text-muted)' }}>
                                                    Conferred: {new Date(record.createdAt).toLocaleDateString()}
                                                </span>
                                                <div style={{ display: 'flex', gap: '0.5rem' }}>
                                                    <a
                                                        href={getRecordDocumentUrl(record)}
                                                        target="_blank"
                                                        rel="noopener noreferrer"
                                                        className="btn btn-secondary btn-sm"
                                                        title="View certified academic document on IPFS"
                                                    >
                                                        <span>View IPFS Document</span>
                                                        <IconExternalLink size={14} />
                                                    </a>
                                                    <a
                                                        href={`/verify/${record.certificateId}`}
                                                        target="_blank"
                                                        rel="noopener noreferrer"
                                                        className="btn btn-outline btn-sm"
                                                    >
                                                        <span>Audit Trail</span>
                                                        <IconExternalLink size={14} />
                                                    </a>
                                                </div>
                                            </div>
                                        </div>
                                    );
                                })}
                            </div>
                        )}

                        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem', marginTop: '2rem' }}>
                            <button className="btn btn-secondary btn-sm" onClick={() => handleCopy(window.location.href, 'Verification URL copied')}>
                                <IconCopy size={16} />
                                <span>Copy Link</span>
                            </button>
                            <button className="btn btn-primary btn-sm" onClick={handlePrint}>
                                <IconPrinter size={16} />
                                <span>Print Official Verification Report</span>
                            </button>
                        </div>
                    </div>
                )}

                {/* RESULT 2: INDIVIDUAL RECORD RESULT */}
                {recordResult && !loading && !didResult && !zkpResult && !tamperResult && (
                    <div className="card fade-in" style={{
                        padding: '2.5rem',
                        border: (recordResult.verificationState === 'verified')
                            ? '1px solid rgba(16, 185, 129, 0.4)'
                            : '1px solid rgba(245, 158, 11, 0.4)',
                        position: 'relative'
                    }}>
                        {(() => {
                            const res = recordResult;
                            const badge = getVerificationBadge(res.verificationState);

                            return (
                                <>
                                    <div style={{
                                        display: 'flex',
                                        justifyContent: 'space-between',
                                        alignItems: 'flex-start',
                                        flexWrap: 'wrap',
                                        gap: '1rem',
                                        paddingBottom: '1.5rem',
                                        borderBottom: '1px solid rgba(255, 255, 255, 0.08)'
                                    }}>
                                        <div>
                                            <span style={{ fontSize: '0.75rem', textTransform: 'uppercase', letterSpacing: '0.08em', fontWeight: 700, color: 'var(--color-text-muted)' }}>
                                                Official Verification Ledger
                                            </span>
                                            <h1 style={{ fontSize: '1.75rem', margin: '0.4rem 0 0.2rem' }}>{res.title}</h1>
                                            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', color: 'var(--color-primary-light)', fontSize: '0.95rem' }}>
                                                <IconBuilding size={16} />
                                                <span>{res.institution}</span>
                                            </div>
                                            {res.collegeMigrationNotice && (
                                                <div style={{ marginTop: '0.4rem', fontSize: '0.8rem', color: '#fde68a' }}>
                                                    ℹ️ {res.collegeMigrationNotice}
                                                </div>
                                            )}
                                        </div>

                                        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: '0.5rem' }}>
                                            <span className={`badge ${badge.class}`} style={{ padding: '0.45rem 0.95rem', fontSize: '0.85rem' }}>
                                                {badge.icon}
                                                <span>{badge.title}</span>
                                            </span>
                                            <span style={{ fontSize: '0.75rem', color: 'var(--color-text-muted)', fontFamily: 'var(--font-mono)' }}>
                                                ID: {res.certificateId}
                                            </span>
                                        </div>
                                    </div>

                                    {/* Proof details */}
                                    <div style={{
                                        margin: '1.75rem 0',
                                        padding: '1.5rem',
                                        background: 'rgba(255, 255, 255, 0.02)',
                                        border: '1px solid rgba(255, 255, 255, 0.06)',
                                        borderRadius: 'var(--radius-lg)',
                                        display: 'grid',
                                        gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))',
                                        gap: '1.25rem'
                                    }}>
                                        <div>
                                            <span style={{ fontSize: '0.75rem', textTransform: 'uppercase', color: 'var(--color-text-muted)', fontWeight: 600 }}>
                                                Cryptographic SHA-256 Hash
                                            </span>
                                            <div style={{
                                                display: 'flex',
                                                alignItems: 'center',
                                                justifyContent: 'space-between',
                                                gap: '0.5rem',
                                                marginTop: '0.35rem',
                                                fontFamily: 'var(--font-mono)',
                                                fontSize: '0.8rem',
                                                background: 'rgba(0, 0, 0, 0.3)',
                                                padding: '0.5rem 0.75rem',
                                                borderRadius: 'var(--radius-md)',
                                                wordBreak: 'break-all'
                                            }}>
                                                <span>{res.fileHash}</span>
                                                <button className="copy-icon-btn" onClick={() => handleCopy(res.fileHash, 'File hash copied')}>
                                                    <IconCopy size={16} />
                                                </button>
                                            </div>
                                        </div>

                                        <div>
                                            <span style={{ fontSize: '0.75rem', textTransform: 'uppercase', color: 'var(--color-text-muted)', fontWeight: 600 }}>
                                                Blockchain Transaction Reference
                                            </span>
                                            <div style={{
                                                display: 'flex',
                                                alignItems: 'center',
                                                justifyContent: 'space-between',
                                                gap: '0.5rem',
                                                marginTop: '0.35rem',
                                                fontFamily: 'var(--font-mono)',
                                                fontSize: '0.8rem',
                                                background: 'rgba(0, 0, 0, 0.3)',
                                                padding: '0.5rem 0.75rem',
                                                borderRadius: 'var(--radius-md)',
                                                wordBreak: 'break-all'
                                            }}>
                                                <span>{res.transactionReference || 'Queued in miner queue'}</span>
                                                {res.transactionReference && (
                                                    <button className="copy-icon-btn" onClick={() => handleCopy(res.transactionReference, 'Transaction hash copied')}>
                                                        <IconCopy size={16} />
                                                    </button>
                                                )}
                                            </div>
                                        </div>
                                    </div>

                                    {/* Audit Events if available */}
                                    {events && events.length > 0 && (
                                        <div style={{ marginTop: '2rem' }}>
                                            <h3 style={{ fontSize: '1.15rem', display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '1.25rem' }}>
                                                <IconBlockchain size={18} className="text-primary-light" />
                                                <span>Cryptographic Audit Trail</span>
                                            </h3>
                                            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                                                {events.map((event, index) => (
                                                    <div key={index} style={{
                                                        display: 'flex',
                                                        alignItems: 'center',
                                                        gap: '1rem',
                                                        padding: '0.75rem 1rem',
                                                        background: 'rgba(255, 255, 255, 0.02)',
                                                        borderRadius: 'var(--radius-md)'
                                                    }}>
                                                        <span style={{ fontWeight: 600, fontSize: '0.875rem' }}>
                                                            {event.eventType?.replaceAll('_', ' ').toUpperCase()}
                                                        </span>
                                                        <span style={{ fontSize: '0.775rem', color: 'var(--color-text-muted)', marginLeft: 'auto' }}>
                                                            {new Date(event.createdAt).toLocaleString()}
                                                        </span>
                                                    </div>
                                                ))}
                                            </div>
                                        </div>
                                    )}

                                    {/* QR Code and Actions */}
                                    <div style={{
                                        display: 'flex',
                                        justifyContent: 'space-between',
                                        alignItems: 'center',
                                        flexWrap: 'wrap',
                                        gap: '1.5rem',
                                        marginTop: '2.5rem',
                                        paddingTop: '1.75rem',
                                        borderTop: '1px solid rgba(255, 255, 255, 0.08)'
                                    }}>
                                        <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
                                            <div className="qr-code-container">
                                                <QRCodeSVG value={getMobileReachableUrl(window.location.pathname + window.location.search)} size={84} level="M" />
                                            </div>
                                            <div style={{ fontSize: '0.8rem', color: 'var(--color-text-muted)', maxWidth: '240px' }}>
                                                Scan with any mobile camera on Wi-Fi to verify this certificate.
                                            </div>
                                        </div>

                                        <div style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap' }}>
                                            <a
                                                href={getRecordDocumentUrl(res)}
                                                target="_blank"
                                                rel="noopener noreferrer"
                                                className="btn btn-secondary btn-sm"
                                                title="View official digital document from IPFS in new tab"
                                            >
                                                <IconExternalLink size={15} />
                                                <span>View IPFS Document</span>
                                            </a>
                                            <button className="btn btn-secondary btn-sm" onClick={() => handleCopy(getMobileReachableUrl(window.location.pathname + window.location.search), 'Verification URL copied')}>
                                                <IconCopy size={16} />
                                                <span>Copy Link</span>
                                            </button>
                                            <button className="btn btn-secondary btn-sm" onClick={handlePrint}>
                                                <IconPrinter size={16} />
                                                <span>Print Certificate</span>
                                            </button>
                                        </div>
                                    </div>
                                </>
                            );
                        })()}
                    </div>
                )}
                    </>
                )}
            </main>
        </div>
    );
};

export default PublicVerification;