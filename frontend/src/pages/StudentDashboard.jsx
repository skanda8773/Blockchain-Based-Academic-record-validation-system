import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import api, {
    getDocumentUrl,
    getRecordDocumentUrl,
    getRecordDownloadUrl,
    getMobileReachableUrl
} from '../utils/api';
import { getRemainingMs, formatCountdown, formatDurationLabel } from '../utils/countdown';
import Navbar from '../components/Navbar';
import FileUpload from '../components/FileUpload';
import ApprovalProgress from '../components/ApprovalProgress';
import MigrationStatus from '../components/MigrationStatus';
import {
    IconUpload,
    IconDownload,
    IconSearch,
    IconCopy,
    IconExternalLink,
    IconShieldCheck,
    IconBlockchain,
    IconFingerprint,
    IconFileText,
    IconRefresh,
    IconBuilding,
    IconShare,
    IconClock,
    IconPrinter
} from '../components/Icons';
import { QRCodeSVG } from 'qrcode.react';
import './Dashboard.css';

const StudentDashboard = () => {
    const { user } = useAuth();
    const { success, error: toastError, info } = useToast();
    const [records, setRecords] = useState([]);
    const [showUpload, setShowUpload] = useState(false);
    const [showMigration, setShowMigration] = useState(false);
    const [showDidModal, setShowDidModal] = useState(false);
    const [didData, setDidData] = useState(null);
    const [didLoading, setDidLoading] = useState(false);
    const [loading, setLoading] = useState(true);
    const [organizations, setOrganizations] = useState([]);
    const [migrationStatus, setMigrationStatus] = useState(null);
    const [activeTab, setActiveTab] = useState('records');
    const [statusFilter, setStatusFilter] = useState('all');
    const [searchQuery, setSearchQuery] = useState('');
    const [migrationData, setMigrationData] = useState({
        destinationOrganizationId: '',
        transferCategory: 'mid_degree',
        newDepartment: '',
        newUsn: '',
        reason: ''
    });
    const [verificationStatus, setVerificationStatus] = useState({});
    const [verifyingRecords, setVerifyingRecords] = useState({});
    const [auditActivities, setAuditActivities] = useState([]);
    const [auditLoading, setAuditLoading] = useState(false);
    const [proofModalRecord, setProofModalRecord] = useState(null);
    const [viewerRecord, setViewerRecord] = useState(null);
    const [downloadingId, setDownloadingId] = useState(null);

    // Timed Verification Share Links
    const [shareLinks, setShareLinks] = useState([]);
    const [shareLoading, setShareLoading] = useState(false);
    const [shareClockOffsetMs, setShareClockOffsetMs] = useState(0);
    const [nowTick, setNowTick] = useState(() => Date.now());
    const [showShareModal, setShowShareModal] = useState(false);
    const [shareSubmitting, setShareSubmitting] = useState(false);
    const [latestCreatedLink, setLatestCreatedLink] = useState(null);
    const [shareForm, setShareForm] = useState({
        shareType: 'did',
        recordId: '',
        recordTitle: '',
        label: '',
        presetMinutes: '1440', // Default 24 hours
        customHours: '24',
        customMinutes: '0'
    });

    const studentDid = didData?.did || user?.did || (user?.id ? `did:academic:${user.id}` : (user?._id ? `did:academic:${user._id}` : ''));
    const publicVerificationDidUrl = studentDid ? getMobileReachableUrl(`/verify?did=${encodeURIComponent(studentDid)}`) : getMobileReachableUrl('/verify');

    const fetchShareLinks = useCallback(async () => {
        setShareLoading(true);
        try {
            const response = await api.get('/student/share-links');
            if (response.data?.serverNow) {
                setShareClockOffsetMs(new Date(response.data.serverNow).getTime() - Date.now());
            }
            setShareLinks(response.data.data || []);
        } catch (error) {
            console.error('Error fetching share links:', error);
        } finally {
            setShareLoading(false);
        }
    }, []);

    const fetchVerificationActivity = useCallback(async () => {
        setAuditLoading(true);
        try {
            const response = await api.get('/student/verification-activity');
            setAuditActivities(response.data.data || []);
        } catch (error) {
            console.error('Error fetching verification activity:', error);
        } finally {
            setAuditLoading(false);
        }
    }, []);

    const fetchRecords = useCallback(async () => {
        setLoading(true);
        try {
            const response = await api.get('/student/records');
            setRecords(response.data.data || []);
        } catch (error) {
            console.error('Error fetching records:', error);
            toastError('Failed to load academic records');
        } finally {
            setLoading(false);
        }
    }, [toastError]);

    const fetchMigrationStatus = useCallback(async () => {
        try {
            const response = await api.get('/student/my-migration-status');
            setMigrationStatus(response.data.data);
        } catch (error) {
            console.error('Error fetching migration status:', error);
        }
    }, []);

    const fetchOrganizations = useCallback(async () => {
        try {
            const response = await api.get('/organizations');
            setOrganizations(response.data.data || []);
        } catch (error) {
            console.error('Error fetching organizations:', error);
        }
    }, []);

    useEffect(() => {
        fetchRecords();
        fetchOrganizations();
        fetchMigrationStatus();
        fetchVerificationActivity();
        fetchShareLinks();
    }, [fetchRecords, fetchOrganizations, fetchMigrationStatus, fetchVerificationActivity, fetchShareLinks]);

    useEffect(() => {
        const hasActiveLinks = shareLinks.some(
            (link) => !link.revoked && getRemainingMs(link.expiresAt, shareClockOffsetMs) > 0
        );
        if (!hasActiveLinks && !latestCreatedLink && !showShareModal) {
            return undefined;
        }
        const timer = setInterval(() => {
            setNowTick(Date.now());
        }, 1000);
        return () => clearInterval(timer);
    }, [shareLinks, shareClockOffsetMs, latestCreatedLink, showShareModal]);

    const openShareModal = (type = 'did', record = null) => {
        setLatestCreatedLink(null);
        setShareForm({
            shareType: type,
            recordId: record?._id || '',
            recordTitle: record?.title || '',
            label: '',
            presetMinutes: '1440',
            customHours: '24',
            customMinutes: '0'
        });
        setShowShareModal(true);
    };

    const getShareUrl = (token) => getMobileReachableUrl(`/verify/share/${token}`);

    const handleCreateShareLink = async (e) => {
        e.preventDefault();
        let durationMinutes = 1440;
        if (shareForm.presetMinutes === 'custom') {
            const hrs = parseInt(shareForm.customHours || '0', 10) || 0;
            const mins = parseInt(shareForm.customMinutes || '0', 10) || 0;
            durationMinutes = hrs * 60 + mins;
        } else {
            durationMinutes = parseInt(shareForm.presetMinutes, 10) || 1440;
        }

        if (durationMinutes < 1 || durationMinutes > 43200) {
            toastError('Time limit must be between 1 minute and 30 days (720 hours).');
            return;
        }

        setShareSubmitting(true);
        try {
            const response = await api.post('/student/share-links', {
                shareType: shareForm.shareType,
                recordId: shareForm.shareType === 'record' ? shareForm.recordId : null,
                durationMinutes,
                label: shareForm.label
            });

            if (response.data?.serverNow) {
                setShareClockOffsetMs(new Date(response.data.serverNow).getTime() - Date.now());
            }

            const created = response.data.data;
            const url = getShareUrl(created.token);
            setLatestCreatedLink({ ...created, url });
            setNowTick(Date.now());
            navigator.clipboard.writeText(url);
            success(`Timed link created (${formatDurationLabel(created.durationMinutes)}) & copied! Countdown started.`);
            fetchShareLinks();
        } catch (error) {
            toastError(error.response?.data?.message || 'Failed to create timed verification link');
        } finally {
            setShareSubmitting(false);
        }
    };

    const handleRevokeShareLink = async (linkId) => {
        try {
            await api.delete(`/student/share-links/${linkId}`);
            success('Shared verification link deactivated immediately.');
            if (latestCreatedLink?._id === linkId) {
                setLatestCreatedLink(null);
            }
            fetchShareLinks();
        } catch (error) {
            toastError(error.response?.data?.message || 'Unable to deactivate link');
        }
    };

    const handleUploadSuccess = () => {
        setShowUpload(false);
        fetchRecords();
    };

    const handleOpenDid = async () => {
        setShowDidModal(true);
        if (!didData) {
            setDidLoading(true);
            try {
                const response = await api.get('/student/identity');
                setDidData(response.data.data);
            } catch (error) {
                toastError(error.response?.data?.message || 'Unable to load DID');
            } finally {
                setDidLoading(false);
            }
        }
    };

    const handleCopyText = (text, label = 'Copied to clipboard') => {
        navigator.clipboard.writeText(text);
        success(label);
    };

    const handleDownloadDocument = async (record) => {
        if (!record) return;
        const recordId = record.certificateId || record._id;
        const downloadUrl = getRecordDownloadUrl(record);
        const fileName = record.fileName || `${(record.title || 'certificate').replace(/[^a-zA-Z0-9_-]/g, '_')}.svg`;

        setDownloadingId(recordId);
        try {
            const response = await fetch(downloadUrl);
            if (!response.ok) {
                throw new Error(`HTTP ${response.status}`);
            }
            const blob = await response.blob();
            const blobUrl = window.URL.createObjectURL(blob);
            const anchor = document.createElement('a');
            anchor.href = blobUrl;
            anchor.download = fileName;
            document.body.appendChild(anchor);
            anchor.click();
            anchor.remove();
            window.URL.revokeObjectURL(blobUrl);
            success(`Downloaded ${fileName}`);
        } catch (err) {
            window.open(downloadUrl, '_blank', 'noopener,noreferrer');
        } finally {
            setDownloadingId(null);
        }
    };

    const handleMigrationSubmit = async (e) => {
        e.preventDefault();
        try {
            const res = await api.post('/student/request-migration', migrationData);
            success(res.data?.message || 'College transfer request submitted! Awaiting destination college approval.');
            setShowMigration(false);
            setMigrationData({
                destinationOrganizationId: '',
                transferCategory: 'mid_degree',
                newDepartment: '',
                newUsn: '',
                reason: ''
            });
            fetchMigrationStatus();
        } catch (error) {
            toastError(error.response?.data?.message || 'Failed to submit college transfer request');
        }
    };

    const handleVerifyBlockchain = async (recordId, txHash) => {
        if (!txHash || txHash.startsWith('queued_') || txHash.startsWith('tx_')) {
            setVerificationStatus(prev => ({
                ...prev,
                [recordId]: {
                    verified: false,
                    message: '⏳ Blockchain registration is pending mining confirmation.'
                }
            }));
            info('Smart contract transaction is queued for Ganache block confirmation.');
            return;
        }

        setVerifyingRecords(prev => ({ ...prev, [recordId]: true }));

        try {
            const response = await api.post(`/student/verify-blockchain/${recordId}`, {
                transactionHash: txHash
            });

            if (response.data.verified) {
                setVerificationStatus(prev => ({
                    ...prev,
                    [recordId]: {
                        verified: true,
                        data: response.data.data,
                        message: 'Cryptographically verified on Ethereum blockchain ✅'
                    }
                }));
                success('Certificate successfully verified on Ganache ledger!');
            } else {
                setVerificationStatus(prev => ({
                    ...prev,
                    [recordId]: {
                        verified: false,
                        message: 'Verification check did not succeed.'
                    }
                }));
            }
        } catch (error) {
            const errMsg = error.response?.data?.message || error.message || 'Verification failed';
            setVerificationStatus(prev => ({
                ...prev,
                [recordId]: {
                    verified: false,
                    message: `⚠️ ${errMsg}`
                }
            }));
            toastError(errMsg);
        } finally {
            setVerifyingRecords(prev => ({ ...prev, [recordId]: false }));
        }
    };

    const filteredRecords = useMemo(() => {
        return records.filter(record => {
            const matchesStatus =
                statusFilter === 'all' ? true : record.status === statusFilter;
            const matchesSearch =
                !searchQuery ||
                record.title?.toLowerCase().includes(searchQuery.toLowerCase()) ||
                record.description?.toLowerCase().includes(searchQuery.toLowerCase()) ||
                record.blockchainTxId?.toLowerCase().includes(searchQuery.toLowerCase());
            return matchesStatus && matchesSearch;
        });
    }, [records, statusFilter, searchQuery]);

    const approvedCount = records.filter(r => r.status === 'approved').length;
    const pendingCount = records.filter(r => r.status === 'pending').length;
    const rejectedCount = records.filter(r => r.status === 'rejected').length;

    if (loading) {
        return (
            <div>
                <Navbar />
                <div className="container" style={{ padding: '4rem 1.5rem' }}>
                    <div className="loading">Loading student academic ledger...</div>
                </div>
            </div>
        );
    }

    return (
        <div>
            <Navbar />
            <div className="dashboard-container">
                {/* Clean Unified Academic Wallet Hero */}
                {(() => {
                    const activeLinks = shareLinks.filter(
                        (l) => !l.revoked && getRemainingMs(l.expiresAt, shareClockOffsetMs, nowTick) > 0
                    );
                    const latestActiveLink = activeLinks[0] || null;
                    const latestRemaining = latestActiveLink
                        ? getRemainingMs(latestActiveLink.expiresAt, shareClockOffsetMs, nowTick)
                        : 0;
                    const shortDid = studentDid && studentDid.length > 26
                        ? `${studentDid.slice(0, 18)}…${studentDid.slice(-6)}`
                        : studentDid;

                    return (
                        <section className="student-wallet-hero fade-in">
                            <div className="student-hero-top">
                                <div>
                                    <div className="student-eyebrow">VTU Blockchain Academic Wallet</div>
                                    <h1 className="student-hero-title">
                                        Welcome, {user?.name || user?.email?.split('@')[0]}
                                    </h1>
                                    <div className="student-subline">
                                        {user?.organization?.name && (
                                            <span>
                                                {user.organization.name}
                                                {user.organization.code ? ` (${user.organization.code})` : ''}
                                            </span>
                                        )}
                                        {user?.usn && (
                                            <>
                                                <span className="student-subline-sep">•</span>
                                                <span>USN: <strong style={{ color: '#e2e8f0' }}>{user.usn}</strong></span>
                                            </>
                                        )}
                                        {user?.course && (
                                            <>
                                                <span className="student-subline-sep">•</span>
                                                <span>{user.course}</span>
                                            </>
                                        )}
                                    </div>
                                </div>

                                <div className="header-actions">
                                    <button
                                        type="button"
                                        className="btn btn-outline btn-sm"
                                        onClick={() => openShareModal('did')}
                                        title="Create a 24-hour or custom timed verification link"
                                    >
                                        <IconClock size={15} />
                                        <span>Share Timed Link</span>
                                    </button>
                                    <button
                                        type="button"
                                        className="btn btn-secondary btn-sm"
                                        onClick={handleOpenDid}
                                        title="Inspect Decentralized ID & QR Code"
                                    >
                                        <IconFingerprint size={15} />
                                        <span>DID &amp; QR</span>
                                    </button>
                                    <button
                                        type="button"
                                        className="btn btn-primary btn-sm"
                                        onClick={() => setShowUpload(true)}
                                    >
                                        <IconUpload size={15} />
                                        <span>Upload Award</span>
                                    </button>
                                </div>
                            </div>

                            <div className="student-hero-footer">
                                <div style={{ display: 'flex', alignItems: 'center', gap: '0.55rem', flexWrap: 'wrap' }}>
                                    {studentDid && (
                                        <div className="student-did-pill">
                                            <IconFingerprint size={14} className="text-primary-light" />
                                            <span className="student-did-code" title={studentDid}>{shortDid}</span>
                                            <button
                                                type="button"
                                                className="copy-icon-btn"
                                                onClick={() => handleCopyText(studentDid, 'Student DID copied!')}
                                                title="Copy Full DID"
                                            >
                                                <IconCopy size={13} />
                                            </button>
                                        </div>
                                    )}
                                    {latestActiveLink && (
                                        <button
                                            type="button"
                                            onClick={() => setActiveTab('shared-links')}
                                            className="badge"
                                            style={{
                                                fontSize: '0.74rem',
                                                padding: '0.32rem 0.65rem',
                                                background: 'rgba(16, 185, 129, 0.12)',
                                                color: '#34d399',
                                                border: '1px solid rgba(16, 185, 129, 0.35)',
                                                fontVariantNumeric: 'tabular-nums',
                                                cursor: 'pointer'
                                            }}
                                            title="View active timed links"
                                        >
                                            ⏳ {formatCountdown(latestRemaining)}
                                        </button>
                                    )}
                                </div>

                                <div className="student-kpi-strip">
                                    <button
                                        type="button"
                                        className={`student-kpi-chip ${activeTab === 'records' && statusFilter === 'all' ? 'active' : ''}`}
                                        onClick={() => { setActiveTab('records'); setStatusFilter('all'); }}
                                    >
                                        <span>All</span>
                                        <strong>{records.length}</strong>
                                    </button>
                                    <button
                                        type="button"
                                        className={`student-kpi-chip ${activeTab === 'records' && statusFilter === 'approved' ? 'active' : ''}`}
                                        onClick={() => { setActiveTab('records'); setStatusFilter('approved'); }}
                                    >
                                        <span style={{ color: '#34d399' }}>●</span>
                                        <span>Verified</span>
                                        <strong>{approvedCount}</strong>
                                    </button>
                                    <button
                                        type="button"
                                        className={`student-kpi-chip ${activeTab === 'records' && statusFilter === 'pending' ? 'active' : ''}`}
                                        onClick={() => { setActiveTab('records'); setStatusFilter('pending'); }}
                                    >
                                        <span style={{ color: '#fbbf24' }}>●</span>
                                        <span>In Review</span>
                                        <strong>{pendingCount}</strong>
                                    </button>
                                    {rejectedCount > 0 && (
                                        <button
                                            type="button"
                                            className={`student-kpi-chip ${activeTab === 'records' && statusFilter === 'rejected' ? 'active' : ''}`}
                                            onClick={() => { setActiveTab('records'); setStatusFilter('rejected'); }}
                                        >
                                            <span style={{ color: '#f87171' }}>●</span>
                                            <span>Rejected</span>
                                            <strong>{rejectedCount}</strong>
                                        </button>
                                    )}
                                </div>
                            </div>
                        </section>
                    );
                })()}

                {/* Navigation Tabs */}
                <div className="tabs">
                    <button
                        className={`tab ${activeTab === 'records' ? 'active' : ''}`}
                        onClick={() => setActiveTab('records')}
                    >
                        <IconFileText size={18} />
                        <span>Academic Records</span>
                        <span className="tab-badge" style={{ background: 'rgba(99, 102, 241, 0.2)', color: 'var(--color-primary-light)' }}>
                            {records.length}
                        </span>
                    </button>
                    <button
                        className={`tab ${activeTab === 'migration' ? 'active' : ''}`}
                        onClick={() => setActiveTab('migration')}
                    >
                        <IconBuilding size={18} />
                        <span>Migration Status</span>
                        {migrationStatus && migrationStatus.status === 'pending' && (
                            <span className="tab-badge">Active</span>
                        )}
                    </button>
                    <button
                        className={`tab ${activeTab === 'audit-trail' ? 'active' : ''}`}
                        onClick={() => { setActiveTab('audit-trail'); fetchVerificationActivity(); }}
                    >
                        <IconShieldCheck size={18} />
                        <span>Verifier Audit Trail</span>
                        {auditActivities.length > 0 && (
                            <span className="tab-badge" style={{ background: 'rgba(16, 185, 129, 0.2)', color: 'var(--color-success)' }}>
                                {auditActivities.length}
                            </span>
                        )}
                    </button>
                    <button
                        className={`tab ${activeTab === 'shared-links' ? 'active' : ''}`}
                        onClick={() => { setActiveTab('shared-links'); fetchShareLinks(); }}
                    >
                        <IconClock size={18} />
                        <span>Timed Share Links</span>
                        {(() => {
                            const activeCount = shareLinks.filter(
                                (l) => !l.revoked && getRemainingMs(l.expiresAt, shareClockOffsetMs, nowTick) > 0
                            ).length;
                            return activeCount > 0 ? (
                                <span className="tab-badge" style={{ background: 'rgba(99, 102, 241, 0.25)', color: '#a5b4fc' }}>
                                    {activeCount}
                                </span>
                            ) : null;
                        })()}
                    </button>
                </div>

                {/* Tab: Academic Records */}
                {activeTab === 'records' && (
                    <div className="tab-content fade-in">
                        {/* Toolbar: Search and Filter */}
                        <div className="toolbar-section">
                            <div className="search-box">
                                <IconSearch size={18} className="text-muted" />
                                <input
                                    type="text"
                                    className="search-input"
                                    placeholder="Search certificate title, description, or TX hash..."
                                    value={searchQuery}
                                    onChange={(e) => setSearchQuery(e.target.value)}
                                />
                                {searchQuery && (
                                    <button
                                        onClick={() => setSearchQuery('')}
                                        style={{ background: 'none', border: 'none', color: 'var(--color-text-muted)', cursor: 'pointer' }}
                                    >
                                        ✕
                                    </button>
                                )}
                            </div>

                            <div className="filter-pills">
                                <button
                                    className={`filter-pill ${statusFilter === 'all' ? 'active' : ''}`}
                                    onClick={() => setStatusFilter('all')}
                                >
                                    All ({records.length})
                                </button>
                                <button
                                    className={`filter-pill ${statusFilter === 'approved' ? 'active' : ''}`}
                                    onClick={() => setStatusFilter('approved')}
                                >
                                    Verified ({approvedCount})
                                </button>
                                <button
                                    className={`filter-pill ${statusFilter === 'pending' ? 'active' : ''}`}
                                    onClick={() => setStatusFilter('pending')}
                                >
                                    In Review ({pendingCount})
                                </button>
                                <button
                                    className={`filter-pill ${statusFilter === 'rejected' ? 'active' : ''}`}
                                    onClick={() => setStatusFilter('rejected')}
                                >
                                    Rejected ({rejectedCount})
                                </button>
                            </div>
                        </div>

                        {filteredRecords.length === 0 ? (
                            <div className="empty-state">
                                <div className="empty-state-icon">
                                    <IconFileText size={32} />
                                </div>
                                <h3>No Academic Records Found</h3>
                                <p>
                                    {records.length === 0
                                        ? "You haven't uploaded any academic credentials yet. Get started by uploading your first certificate."
                                        : "No certificates match your current search or filter query."}
                                </p>
                                {records.length === 0 && (
                                    <button
                                        className="btn btn-primary"
                                        onClick={() => setShowUpload(true)}
                                    >
                                        <IconUpload size={18} />
                                        Upload First Certificate
                                    </button>
                                )}
                            </div>
                        ) : (
                            <div className="records-grid">
                                {filteredRecords.map(record => {
                                    const isApproved = record.status === 'approved';
                                    const isPending = record.status === 'pending';
                                    const isRejected = record.status === 'rejected';
                                    const typeLabel = (record.credentialType || 'degree').replace('_', ' ').toUpperCase();

                                    return (
                                        <div key={record._id} className="student-record-card">
                                            <div>
                                                <div className="student-record-top">
                                                    <span className="student-type-tag">{typeLabel}</span>
                                                    <span className={`badge ${
                                                        isApproved ? 'badge-success' : isPending ? 'badge-warning' : 'badge-danger'
                                                    }`}>
                                                        {isApproved && '✓ '}
                                                        {isPending && '⏳ '}
                                                        {isRejected && '✕ '}
                                                        {record.status === 'approved' ? 'Verified' : record.status === 'pending' ? 'In Review' : record.status}
                                                    </span>
                                                </div>

                                                <h3 className="student-record-title">{record.title}</h3>

                                                {record.description && (
                                                    <p className="student-record-desc">{record.description}</p>
                                                )}

                                                <div className="student-record-specs">
                                                    <span>{new Date(record.createdAt).toLocaleDateString()}</span>
                                                    {record.cgpa && <span>• CGPA <strong>{record.cgpa}</strong></span>}
                                                    {record.gradeClass && <span>• {record.gradeClass}</span>}
                                                    {record.issuingOrganizationName && <span>• {record.issuingOrganizationName}</span>}
                                                </div>

                                                {isPending && (
                                                    <div style={{ marginTop: '0.75rem' }}>
                                                        <ApprovalProgress
                                                            approvals={record.approvals}
                                                            totalAdmins={record.totalAdmins}
                                                            requiredApprovals={record.requiredApprovals}
                                                        />
                                                    </div>
                                                )}

                                                {isApproved && record.blockchainTxId && (
                                                    <div style={{ marginTop: '0.85rem', display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                                                        <div className="student-chain-strip">
                                                            <div className="student-chain-left">
                                                                <IconBlockchain size={15} className="text-primary-light" />
                                                                <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                                                    {record.blockchainTxId.substring(0, 12)}…{record.blockchainTxId.substring(record.blockchainTxId.length - 6)}
                                                                </span>
                                                                <button
                                                                    type="button"
                                                                    className="copy-icon-btn"
                                                                    onClick={() => handleCopyText(record.blockchainTxId, 'Transaction Hash copied')}
                                                                    title="Copy Full Transaction Hash"
                                                                >
                                                                    <IconCopy size={13} />
                                                                </button>
                                                            </div>
                                                            <button
                                                                type="button"
                                                                onClick={() => handleVerifyBlockchain(record._id, record.blockchainTxId)}
                                                                disabled={verifyingRecords[record._id] || record.blockchainTxId.startsWith('queued_')}
                                                                className="btn btn-ghost btn-sm"
                                                                style={{ padding: '0.25rem 0.55rem', fontSize: '0.75rem', color: '#a5b4fc' }}
                                                                title="Verify cryptographic proof on Ethereum"
                                                            >
                                                                <IconShieldCheck size={13} />
                                                                <span>{verifyingRecords[record._id] ? 'Checking…' : 'Verify Chain'}</span>
                                                            </button>
                                                        </div>

                                                        {verificationStatus[record._id] && (
                                                            <div className={`verification-status-panel ${
                                                                verificationStatus[record._id].verified
                                                                    ? 'verification-status-verified'
                                                                    : 'verification-status-unverified'
                                                            }`}>
                                                                <div style={{ fontWeight: 600 }}>
                                                                    {verificationStatus[record._id].message}
                                                                    {verificationStatus[record._id].verified && verificationStatus[record._id].data?.blockNumber
                                                                        ? ` (Block #${verificationStatus[record._id].data.blockNumber})`
                                                                        : ''}
                                                                </div>
                                                            </div>
                                                        )}
                                                    </div>
                                                )}
                                            </div>

                                            <div className="student-card-footer">
                                                {isApproved ? (
                                                    <>
                                                        <button
                                                            type="button"
                                                            className="btn btn-primary btn-sm"
                                                            style={{ flex: 1 }}
                                                            onClick={() => setViewerRecord(record)}
                                                            title="Preview & download certified academic document"
                                                        >
                                                            <IconFileText size={14} />
                                                            <span>View Document</span>
                                                        </button>
                                                        <button
                                                            type="button"
                                                            className="btn btn-secondary btn-sm"
                                                            onClick={() => handleDownloadDocument(record)}
                                                            disabled={downloadingId === record._id}
                                                            title="Download certificate file"
                                                        >
                                                            <IconDownload size={14} />
                                                            <span>{downloadingId === record._id ? 'Saving…' : 'Download'}</span>
                                                        </button>
                                                    </>
                                                ) : (
                                                    <button
                                                        type="button"
                                                        className="btn btn-secondary btn-sm"
                                                        disabled
                                                        style={{ flex: 1 }}
                                                    >
                                                        {isPending ? 'Awaiting Approval' : 'Inactive'}
                                                    </button>
                                                )}

                                                {isApproved && (
                                                    <>
                                                        <button
                                                            type="button"
                                                            className="btn btn-outline btn-sm"
                                                            onClick={() => openShareModal('record', record)}
                                                            title="Create a 24h or custom timed employer verification link"
                                                        >
                                                            <IconClock size={14} />
                                                            <span>Share</span>
                                                        </button>
                                                        <button
                                                            type="button"
                                                            className="btn btn-secondary btn-sm"
                                                            onClick={() => setProofModalRecord(record)}
                                                            title="Inspect QR code & blockchain proof"
                                                        >
                                                            <span>QR</span>
                                                        </button>
                                                    </>
                                                )}
                                            </div>
                                        </div>
                                    );
                                })}
                            </div>
                        )}
                    </div>
                )}

                {/* Tab: Migration Status */}
                {activeTab === 'migration' && (
                    <div className="tab-content fade-in">
                        {migrationStatus ? (
                            <MigrationStatus migration={migrationStatus} userType="student" />
                        ) : (
                            <div className="empty-state">
                                <div className="empty-state-icon">
                                    <IconBuilding size={32} />
                                </div>
                                <h3>No College Transfer In Progress</h3>
                                <p>Transfer to another VTU-affiliated college either mid-degree or after completing your program for higher studies, keeping all your verified credentials intact.</p>
                                <button
                                    className="btn btn-secondary"
                                    onClick={() => setShowMigration(true)}
                                >
                                    Request College Transfer
                                </button>
                            </div>
                        )}
                    </div>
                )}

                {/* Tab: Verifier Audit Trail */}
                {activeTab === 'audit-trail' && (
                    <div className="tab-content fade-in">
                        <div style={{
                            padding: '1.25rem',
                            background: 'rgba(99, 102, 241, 0.06)',
                            border: '1px solid rgba(99, 102, 241, 0.2)',
                            borderRadius: 'var(--radius-lg)',
                            marginBottom: '1.5rem',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            flexWrap: 'wrap',
                            gap: '1rem'
                        }}>
                            <div>
                                <h3 style={{ margin: 0, fontSize: '1.1rem', display: 'flex', alignItems: 'center', gap: '8px' }}>
                                    <IconShieldCheck size={20} className="text-primary-light" />
                                    <span>Third-Party Verifier Activity Feed</span>
                                </h3>
                                <p style={{ margin: '0.25rem 0 0', fontSize: '0.85rem', color: 'var(--color-text-secondary)' }}>
                                    Tamper-proof audit trail of every employer, university, or background checker that inspected your credentials via your DID.
                                </p>
                            </div>
                            <button
                                className="btn btn-secondary btn-sm"
                                onClick={fetchVerificationActivity}
                                disabled={auditLoading}
                            >
                                <span>{auditLoading ? 'Refreshing...' : '🔄 Refresh Log'}</span>
                            </button>
                        </div>

                        {auditActivities.length === 0 ? (
                            <div className="empty-state">
                                <div className="empty-state-icon">
                                    <IconShieldCheck size={32} />
                                </div>
                                <h3>No External Verifications Yet</h3>
                                <p>When an employer, recruiter, or university verifies your credentials using your DID, a tamper-proof verification receipt will appear here.</p>
                                <button className="btn btn-primary" onClick={() => openShareModal('did')}>
                                    Share Timed Verification Link
                                </button>
                            </div>
                        ) : (
                            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
                                {auditActivities.map(activity => (
                                    <div key={activity.id} className="card" style={{ padding: '1.25rem', display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '1rem' }}>
                                        <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
                                            <div style={{
                                                width: '42px',
                                                height: '42px',
                                                borderRadius: '50%',
                                                background: activity.source === 'zero_knowledge_proof_assertion' ? 'rgba(16, 185, 129, 0.15)' : 'rgba(99, 102, 241, 0.15)',
                                                display: 'flex',
                                                alignItems: 'center',
                                                justifyContent: 'center',
                                                color: activity.source === 'zero_knowledge_proof_assertion' ? '#10b981' : '#818cf8',
                                                fontWeight: 700,
                                                fontSize: '0.85rem',
                                                flexShrink: 0
                                            }}>
                                                {activity.source === 'zero_knowledge_proof_assertion'
                                                    ? 'ZKP'
                                                    : activity.source === 'timed_share_link'
                                                        ? 'TIMED'
                                                        : activity.source === 'live_tamper_detection_tool'
                                                            ? 'FILE'
                                                            : activity.source === 'public_record_verification'
                                                                ? 'CERT'
                                                                : 'DID'}
                                            </div>
                                            <div>
                                                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                                                    <h4 style={{ margin: 0, fontSize: '1rem' }}>{activity.verifierOrg}</h4>
                                                    <span className={`badge ${activity.source === 'zero_knowledge_proof_assertion' ? 'badge-success' : 'badge-primary'}`}>
                                                        {activity.source === 'zero_knowledge_proof_assertion'
                                                            ? '🛡️ Zero-Knowledge Proof'
                                                            : activity.source === 'timed_share_link'
                                                                ? '⏱️ Timed Share Link'
                                                                : activity.source === 'live_tamper_detection_tool'
                                                                    ? '⚡ Tamper Check'
                                                                    : activity.source === 'public_record_verification'
                                                                        ? '📄 Certificate Link'
                                                                        : '🔗 DID Public Verification'}
                                                    </span>
                                                </div>
                                                <p style={{ margin: '0.2rem 0', fontSize: '0.825rem', color: 'var(--color-primary-light)' }}>
                                                    Credential Inspected: <strong>{activity.credentialTitle}</strong>
                                                </p>
                                                <p style={{ margin: '0.15rem 0', fontSize: '0.775rem', color: 'var(--color-text-muted)' }}>
                                                    Auditor Reason: <em>"{activity.reason}"</em> {activity.verifierName ? `• Auditor: ${activity.verifierName}` : ''}
                                                </p>
                                            </div>
                                        </div>
                                        <div style={{ textAlign: 'right', fontSize: '0.775rem', color: 'var(--color-text-muted)' }}>
                                            <div>📅 {new Date(activity.timestamp).toLocaleString()}</div>
                                            <div style={{ color: '#10b981', marginTop: '0.2rem', fontWeight: 600 }}>✓ Anchored on Ethereum</div>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        )}
                    </div>
                )}

                {/* Tab: Timed Share Links */}
                {activeTab === 'shared-links' && (
                    <div className="tab-content fade-in">
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem', flexWrap: 'wrap', gap: '0.75rem' }}>
                            <div>
                                <h3 style={{ margin: 0, fontSize: '1.1rem' }}>Timed Employer &amp; Verifier Links</h3>
                                <p style={{ margin: '0.25rem 0 0', fontSize: '0.85rem', color: 'var(--color-text-muted)' }}>
                                    Every shared link counts down accurately in real time (default 24 hours, or custom duration) and automatically locks once expired.
                                </p>
                            </div>
                            <div style={{ display: 'flex', gap: '0.5rem' }}>
                                <button
                                    className="btn btn-primary btn-sm"
                                    onClick={() => openShareModal('did')}
                                >
                                    <IconClock size={15} />
                                    <span>New Timed Link</span>
                                </button>
                                <button
                                    className="btn btn-secondary btn-sm"
                                    onClick={fetchShareLinks}
                                    disabled={shareLoading}
                                >
                                    <IconRefresh size={15} />
                                    <span>{shareLoading ? 'Refreshing...' : 'Refresh'}</span>
                                </button>
                            </div>
                        </div>

                        {shareLinks.length === 0 ? (
                            <div className="empty-state">
                                <div className="empty-state-icon">
                                    <IconClock size={32} />
                                </div>
                                <h3>No Timed Share Links Yet</h3>
                                <p>Generate a 24-hour (or custom duration) verification link to share with recruiters. You can track when they open it and watch the live countdown.</p>
                                <button className="btn btn-primary" onClick={() => openShareModal('did')}>
                                    Create 24-Hour Timed Link
                                </button>
                            </div>
                        ) : (
                            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.9rem' }}>
                                {shareLinks.map((link) => {
                                    const remainingMs = getRemainingMs(link.expiresAt, shareClockOffsetMs, nowTick);
                                    const isExpired = !link.revoked && remainingMs <= 0;
                                    const isActive = !link.revoked && remainingMs > 0;
                                    const shareUrl = getShareUrl(link.token);

                                    return (
                                        <div
                                            key={link._id}
                                            className="card"
                                            style={{
                                                padding: '1.2rem',
                                                borderColor: isActive
                                                    ? 'rgba(16, 185, 129, 0.3)'
                                                    : 'rgba(255, 255, 255, 0.08)',
                                                opacity: isActive ? 1 : 0.78
                                            }}
                                        >
                                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '1rem' }}>
                                                <div style={{ flex: '1 1 320px' }}>
                                                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap', marginBottom: '0.35rem' }}>
                                                        <strong style={{ fontSize: '0.98rem' }}>
                                                            {link.label || (link.shareType === 'record' ? (link.recordId?.title || 'Certificate Verification') : 'Full Student DID Verification')}
                                                        </strong>
                                                        <span className="badge badge-primary" style={{ fontSize: '0.7rem' }}>
                                                            {link.shareType === 'record' ? 'Single Certificate' : 'Student DID'}
                                                        </span>
                                                        {isActive && (
                                                            <span className="badge badge-success" style={{ fontSize: '0.7rem' }}>
                                                                Active ({formatDurationLabel(link.durationMinutes)})
                                                            </span>
                                                        )}
                                                        {isExpired && (
                                                            <span className="badge badge-warning" style={{ fontSize: '0.7rem' }}>
                                                                Expired
                                                            </span>
                                                        )}
                                                        {link.revoked && (
                                                            <span className="badge badge-danger" style={{ fontSize: '0.7rem' }}>
                                                                Revoked
                                                            </span>
                                                        )}
                                                        {link.firstOpenedAt ? (
                                                            <span className="badge" style={{ fontSize: '0.7rem', background: 'rgba(56, 189, 248, 0.14)', color: '#38bdf8', border: '1px solid rgba(56, 189, 248, 0.3)' }}>
                                                                Activated by Employer • {link.openCount || 1} view{(link.openCount || 1) === 1 ? '' : 's'}
                                                            </span>
                                                        ) : (
                                                            <span style={{ fontSize: '0.75rem', color: 'var(--color-text-muted)' }}>
                                                                Awaiting first open
                                                            </span>
                                                        )}
                                                    </div>

                                                    {link.shareType === 'record' && link.recordId?.title && link.label && (
                                                        <div style={{ fontSize: '0.82rem', color: 'var(--color-text-secondary)', marginBottom: '0.35rem' }}>
                                                            Certificate: {link.recordId.title}
                                                        </div>
                                                    )}

                                                    <div style={{
                                                        fontFamily: 'var(--font-mono)',
                                                        fontSize: '0.78rem',
                                                        color: 'var(--color-text-muted)',
                                                        background: 'rgba(0, 0, 0, 0.25)',
                                                        padding: '0.45rem 0.65rem',
                                                        borderRadius: 'var(--radius-sm)',
                                                        wordBreak: 'break-all',
                                                        marginTop: '0.35rem'
                                                    }}>
                                                        {shareUrl}
                                                    </div>
                                                </div>

                                                <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: '0.55rem' }}>
                                                    <div style={{
                                                        padding: '0.45rem 0.75rem',
                                                        borderRadius: 'var(--radius-md)',
                                                        background: isActive ? 'rgba(16, 185, 129, 0.12)' : 'rgba(239, 68, 68, 0.1)',
                                                        border: `1px solid ${isActive ? 'rgba(16, 185, 129, 0.35)' : 'rgba(239, 68, 68, 0.28)'}`,
                                                        color: isActive ? '#34d399' : '#fca5a5',
                                                        fontWeight: 700,
                                                        fontVariantNumeric: 'tabular-nums',
                                                        fontSize: '0.88rem',
                                                        display: 'flex',
                                                        alignItems: 'center',
                                                        gap: '0.4rem'
                                                    }}>
                                                        <IconClock size={15} />
                                                        <span>{isActive ? formatCountdown(remainingMs) : (link.revoked ? 'Revoked' : '00h 00m 00s (Expired)')}</span>
                                                    </div>

                                                    <div style={{ display: 'flex', gap: '0.4rem' }}>
                                                        {isActive && (
                                                            <>
                                                                <button
                                                                    type="button"
                                                                    className="btn btn-secondary btn-sm"
                                                                    onClick={() => handleCopyText(shareUrl, 'Timed verification link copied!')}
                                                                >
                                                                    <IconCopy size={14} />
                                                                    <span>Copy Link</span>
                                                                </button>
                                                                <a
                                                                    href={shareUrl}
                                                                    target="_blank"
                                                                    rel="noopener noreferrer"
                                                                    className="btn btn-outline btn-sm"
                                                                    title="Preview timed link"
                                                                >
                                                                    <IconExternalLink size={14} />
                                                                </a>
                                                                <button
                                                                    type="button"
                                                                    className="btn btn-danger btn-sm"
                                                                    onClick={() => handleRevokeShareLink(link._id)}
                                                                >
                                                                    Revoke
                                                                </button>
                                                            </>
                                                        )}
                                                    </div>
                                                </div>
                                            </div>
                                        </div>
                                    );
                                })}
                            </div>
                        )}
                    </div>
                )}
            </div>

            {/* Upload Modal */}
            {showUpload && (
                <div className="modal-overlay" onClick={() => setShowUpload(false)}>
                    <div className="modal-content card" onClick={(e) => e.stopPropagation()}>
                        <div className="modal-header">
                            <h2>Upload Co-Curricular / Achievement Award</h2>
                            <button className="modal-close" onClick={() => setShowUpload(false)}>
                                ✕
                            </button>
                        </div>
                        <FileUpload onSuccess={handleUploadSuccess} />
                    </div>
                </div>
            )}

            {/* College Transfer Request Modal */}
            {showMigration && (
                <div className="modal-overlay" onClick={() => setShowMigration(false)}>
                    <div className="modal-content card" onClick={(e) => e.stopPropagation()} style={{ maxWidth: '560px' }}>
                        <div className="modal-header">
                            <h2>Request College-to-College Transfer</h2>
                            <button className="modal-close" onClick={() => setShowMigration(false)}>
                                ✕
                            </button>
                        </div>
                        <form onSubmit={handleMigrationSubmit}>
                            <div className="input-group">
                                <label className="input-label">Transfer Type *</label>
                                <select
                                    className="input-field"
                                    value={migrationData.transferCategory}
                                    onChange={(e) => setMigrationData({ ...migrationData, transferCategory: e.target.value })}
                                    required
                                >
                                    <option value="mid_degree">🔄 Mid-Degree / Lateral College Transfer</option>
                                    <option value="higher_studies">🎓 Completed Degree / Joining New College (Higher Studies)</option>
                                </select>
                            </div>

                            <div className="input-group">
                                <label className="input-label">Destination VTU-Approved College *</label>
                                <select
                                    className="input-field"
                                    value={migrationData.destinationOrganizationId}
                                    onChange={(e) => setMigrationData({
                                        ...migrationData,
                                        destinationOrganizationId: e.target.value
                                    })}
                                    required
                                >
                                    <option value="">-- Select Target College --</option>
                                    {organizations
                                        .filter(org => org._id !== user?.organization?._id && org._id !== user?.organization?.id)
                                        .map(org => (
                                            <option key={org._id} value={org._id}>
                                                {org.name} ({org.code})
                                            </option>
                                        ))}
                                </select>
                            </div>

                            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
                                <div className="input-group">
                                    <label className="input-label">New Department / Program (Optional)</label>
                                    <input
                                        type="text"
                                        className="input-field"
                                        placeholder="e.g. M.Tech AI / CSE"
                                        value={migrationData.newDepartment}
                                        onChange={(e) => setMigrationData({ ...migrationData, newDepartment: e.target.value })}
                                    />
                                </div>

                                <div className="input-group">
                                    <label className="input-label">New USN (Optional)</label>
                                    <input
                                        type="text"
                                        className="input-field font-mono"
                                        placeholder="e.g. 1RV26CS001"
                                        value={migrationData.newUsn}
                                        onChange={(e) => setMigrationData({ ...migrationData, newUsn: e.target.value.toUpperCase() })}
                                    />
                                </div>
                            </div>

                            <div className="input-group">
                                <label className="input-label">Reason for Transfer *</label>
                                <textarea
                                    className="input-field"
                                    rows="3"
                                    value={migrationData.reason}
                                    onChange={(e) => setMigrationData({ ...migrationData, reason: e.target.value })}
                                    placeholder="e.g. Completed B.E. and joining M.Tech, or mid-degree VTU inter-college transfer..."
                                    required
                                />
                            </div>

                            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem', marginTop: '1.5rem' }}>
                                <button
                                    type="button"
                                    className="btn btn-secondary"
                                    onClick={() => setShowMigration(false)}
                                >
                                    Cancel
                                </button>
                                <button type="submit" className="btn btn-primary">
                                    Submit College Transfer Request
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            {/* DID Inspection Modal */}
            {showDidModal && (
                <div className="modal-overlay" onClick={() => setShowDidModal(false)}>
                    <div className="modal-content card" onClick={(e) => e.stopPropagation()} style={{ maxWidth: '560px' }}>
                        <div className="modal-header">
                            <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
                                <IconFingerprint size={22} className="text-primary-light" />
                                <h3>Student Decentralized Identity & Verification</h3>
                            </div>
                            <button className="modal-close" onClick={() => setShowDidModal(false)}>
                                ✕
                            </button>
                        </div>

                        {didLoading ? (
                            <div className="loading">Resolving decentralized identity...</div>
                        ) : (didData || studentDid) ? (
                            <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
                                {/* W3C DID Identifier */}
                                <div style={{
                                    padding: '1rem',
                                    background: 'rgba(99, 102, 241, 0.08)',
                                    border: '1px solid rgba(99, 102, 241, 0.25)',
                                    borderRadius: 'var(--radius-lg)'
                                }}>
                                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                                        <span style={{ fontSize: '0.75rem', color: 'var(--color-text-muted)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                                            W3C Compliant DID Identifier
                                        </span>
                                        <span className="badge badge-success" style={{ fontSize: '0.68rem' }}>Active</span>
                                    </div>
                                    <div style={{
                                        display: 'flex',
                                        alignItems: 'center',
                                        justifyContent: 'space-between',
                                        gap: '0.5rem',
                                        marginTop: '0.4rem',
                                        background: 'rgba(0, 0, 0, 0.3)',
                                        padding: '0.6rem 0.85rem',
                                        borderRadius: 'var(--radius-md)',
                                        fontFamily: 'var(--font-mono)',
                                        fontSize: '0.85rem',
                                        wordBreak: 'break-all'
                                    }}>
                                        <span>{didData?.did || studentDid}</span>
                                        <button
                                            className="copy-icon-btn"
                                            onClick={() => handleCopyText(didData?.did || studentDid, 'Student DID copied to clipboard')}
                                            title="Copy DID"
                                        >
                                            <IconCopy size={16} />
                                        </button>
                                    </div>
                                </div>

                                {/* Shareable Public Verification URL */}
                                <div style={{
                                    padding: '1rem',
                                    background: 'rgba(16, 185, 129, 0.08)',
                                    border: '1px solid rgba(16, 185, 129, 0.25)',
                                    borderRadius: 'var(--radius-lg)'
                                }}>
                                    <span style={{ fontSize: '0.75rem', color: 'var(--color-text-muted)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                                        Direct Verification URL for Employers & Institutes
                                    </span>
                                    <div style={{
                                        display: 'flex',
                                        alignItems: 'center',
                                        justifyContent: 'space-between',
                                        gap: '0.5rem',
                                        marginTop: '0.4rem',
                                        background: 'rgba(0, 0, 0, 0.3)',
                                        padding: '0.6rem 0.85rem',
                                        borderRadius: 'var(--radius-md)',
                                        fontFamily: 'var(--font-mono)',
                                        fontSize: '0.78rem',
                                        wordBreak: 'break-all'
                                    }}>
                                        <span>{publicVerificationDidUrl}</span>
                                        <div style={{ display: 'flex', gap: '0.25rem' }}>
                                            <button
                                                className="copy-icon-btn"
                                                onClick={() => handleCopyText(publicVerificationDidUrl, 'Public verification URL copied to clipboard')}
                                                title="Copy Shareable Link"
                                            >
                                                <IconCopy size={16} />
                                            </button>
                                            <a
                                                href={publicVerificationDidUrl}
                                                target="_blank"
                                                rel="noopener noreferrer"
                                                className="copy-icon-btn"
                                                title="Open Public Portal"
                                            >
                                                <IconExternalLink size={16} />
                                            </a>
                                        </div>
                                    </div>
                                </div>

                                {/* QR Code with direct verification link */}
                                <div style={{
                                    display: 'flex',
                                    flexDirection: 'column',
                                    alignItems: 'center',
                                    gap: '0.6rem',
                                    padding: '1.25rem',
                                    background: 'rgba(255,255,255,0.02)',
                                    border: '1px solid var(--border-color)',
                                    borderRadius: 'var(--radius-md)'
                                }}>
                                    <div className="qr-code-container">
                                        <QRCodeSVG value={publicVerificationDidUrl} size={150} level="M" />
                                    </div>
                                    <span style={{ fontSize: '0.78rem', color: 'var(--color-text-muted)', textAlign: 'center' }}>
                                        Scan with mobile camera to open your instant public credential verification page
                                    </span>
                                </div>

                                {/* Privacy & Protocol Information */}
                                <div style={{
                                    padding: '0.85rem 1rem',
                                    background: 'rgba(255, 255, 255, 0.03)',
                                    border: '1px solid var(--border-color)',
                                    borderRadius: 'var(--radius-md)',
                                    fontSize: '0.82rem',
                                    color: 'var(--color-text-secondary)',
                                    lineHeight: 1.5
                                }}>
                                    <strong style={{ color: 'var(--color-text-main)', display: 'block', marginBottom: '0.35rem' }}>
                                        🛡️ Public Verification Guardrails:
                                    </strong>
                                    <ul style={{ margin: 0, paddingLeft: '1.2rem', display: 'flex', flexDirection: 'column', gap: '0.3rem' }}>
                                        <li><strong>No Student Credentials Leaked:</strong> Verifiers only see verified cryptographic proofs and certificates.</li>
                                        <li><strong>Verification Audit:</strong> Verifiers are required to identify their company/institute and declare their verification reason.</li>
                                        <li><strong>Tamper Proof:</strong> File hashes and blockchain timestamps are checked live on Ganache Ethereum.</li>
                                    </ul>
                                </div>

                                <div style={{ display: 'flex', gap: '0.75rem' }}>
                                    <button
                                        type="button"
                                        className="btn btn-primary"
                                        style={{ flex: 1 }}
                                        onClick={() => { setShowDidModal(false); openShareModal('did'); }}
                                    >
                                        <IconClock size={16} />
                                        <span>Create Timed Share Link</span>
                                    </button>
                                    <button
                                        type="button"
                                        className="btn btn-secondary"
                                        onClick={() => setShowDidModal(false)}
                                    >
                                        Close
                                    </button>
                                </div>
                            </div>
                        ) : (
                            <p>Unable to retrieve DID. Please try again later.</p>
                        )}
                    </div>
                </div>
            )}

            {/* Timed Verifier Share Link Modal */}
            {showShareModal && (
                <div className="modal-overlay" onClick={() => setShowShareModal(false)}>
                    <div className="modal-content card" onClick={(e) => e.stopPropagation()} style={{ maxWidth: '540px' }}>
                        <div className="modal-header">
                            <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
                                <IconClock size={22} className="text-primary-light" />
                                <h3>Share Timed Verification Link</h3>
                            </div>
                            <button className="modal-close" onClick={() => setShowShareModal(false)}>
                                ✕
                            </button>
                        </div>

                        {latestCreatedLink ? (
                            <div style={{ display: 'flex', flexDirection: 'column', gap: '1.1rem' }}>
                                <div style={{
                                    padding: '1rem',
                                    borderRadius: 'var(--radius-lg)',
                                    background: 'rgba(16, 185, 129, 0.1)',
                                    border: '1px solid rgba(16, 185, 129, 0.35)',
                                    display: 'flex',
                                    alignItems: 'center',
                                    justifyContent: 'space-between',
                                    gap: '1rem',
                                    flexWrap: 'wrap'
                                }}>
                                    <div>
                                        <div style={{ fontSize: '0.75rem', textTransform: 'uppercase', letterSpacing: '0.05em', color: '#34d399', fontWeight: 700 }}>
                                            Countdown Active ({formatDurationLabel(latestCreatedLink.durationMinutes)})
                                        </div>
                                        <div style={{ fontSize: '1.35rem', fontWeight: 800, fontVariantNumeric: 'tabular-nums', color: '#ecfdf5', marginTop: '0.2rem' }}>
                                            {formatCountdown(getRemainingMs(latestCreatedLink.expiresAt, shareClockOffsetMs, nowTick))}
                                        </div>
                                    </div>
                                    <span className="badge badge-success">Copied to Clipboard</span>
                                </div>

                                <div>
                                    <label className="input-label">Employer Verification URL</label>
                                    <div style={{
                                        display: 'flex',
                                        alignItems: 'center',
                                        justifyContent: 'space-between',
                                        gap: '0.5rem',
                                        background: 'rgba(0, 0, 0, 0.3)',
                                        padding: '0.65rem 0.85rem',
                                        borderRadius: 'var(--radius-md)',
                                        fontFamily: 'var(--font-mono)',
                                        fontSize: '0.8rem',
                                        wordBreak: 'break-all'
                                    }}>
                                        <span>{latestCreatedLink.url}</span>
                                        <button
                                            type="button"
                                            className="copy-icon-btn"
                                            onClick={() => handleCopyText(latestCreatedLink.url, 'Timed link copied!')}
                                        >
                                            <IconCopy size={16} />
                                        </button>
                                    </div>
                                </div>

                                <div style={{ display: 'flex', justifyContent: 'center', padding: '0.75rem', background: 'rgba(255,255,255,0.02)', borderRadius: 'var(--radius-md)' }}>
                                    <div className="qr-code-container">
                                        <QRCodeSVG value={latestCreatedLink.url} size={132} level="M" />
                                    </div>
                                </div>

                                <div style={{ display: 'flex', gap: '0.75rem' }}>
                                    <button
                                        type="button"
                                        className="btn btn-primary"
                                        style={{ flex: 1 }}
                                        onClick={() => handleCopyText(latestCreatedLink.url, 'Timed verification link copied!')}
                                    >
                                        <IconCopy size={16} />
                                        <span>Copy Timed Link</span>
                                    </button>
                                    <button
                                        type="button"
                                        className="btn btn-secondary"
                                        onClick={() => { setShowShareModal(false); setActiveTab('shared-links'); }}
                                    >
                                        View All Shared Links
                                    </button>
                                </div>
                            </div>
                        ) : (
                            <form onSubmit={handleCreateShareLink} style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                                <div style={{
                                    padding: '0.85rem 1rem',
                                    background: 'rgba(99, 102, 241, 0.08)',
                                    border: '1px solid rgba(99, 102, 241, 0.22)',
                                    borderRadius: 'var(--radius-md)',
                                    fontSize: '0.86rem'
                                }}>
                                    <strong>Target: </strong>
                                    {shareForm.shareType === 'record'
                                        ? `Certificate "${shareForm.recordTitle}"`
                                        : 'Full Student DID Verification Profile'}
                                </div>

                                <div className="input-group" style={{ marginBottom: 0 }}>
                                    <label className="input-label">Employer / Purpose Label (Optional)</label>
                                    <input
                                        type="text"
                                        className="input-field"
                                        placeholder="e.g. Infosys Campus Hiring or M.Tech Admissions"
                                        value={shareForm.label}
                                        onChange={(e) => setShareForm((prev) => ({ ...prev, label: e.target.value }))}
                                    />
                                </div>

                                <div className="input-group" style={{ marginBottom: 0 }}>
                                    <label className="input-label">Link Expiration Timer</label>
                                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(110px, 1fr))', gap: '0.5rem' }}>
                                        {[
                                            { label: '1 Hour', value: '60' },
                                            { label: '6 Hours', value: '360' },
                                            { label: '12 Hours', value: '720' },
                                            { label: '24 Hours', value: '1440' },
                                            { label: '48 Hours', value: '2880' },
                                            { label: '7 Days', value: '10080' },
                                            { label: 'Custom', value: 'custom' }
                                        ].map((opt) => (
                                            <button
                                                key={opt.value}
                                                type="button"
                                                className={`btn btn-sm ${shareForm.presetMinutes === opt.value ? 'btn-primary' : 'btn-outline'}`}
                                                onClick={() => setShareForm((prev) => ({ ...prev, presetMinutes: opt.value }))}
                                            >
                                                {opt.label}
                                            </button>
                                        ))}
                                    </div>
                                </div>

                                {shareForm.presetMinutes === 'custom' && (
                                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
                                        <div className="input-group" style={{ marginBottom: 0 }}>
                                            <label className="input-label">Custom Hours</label>
                                            <input
                                                type="number"
                                                min="0"
                                                max="720"
                                                className="input-field"
                                                value={shareForm.customHours}
                                                onChange={(e) => setShareForm((prev) => ({ ...prev, customHours: e.target.value }))}
                                            />
                                        </div>
                                        <div className="input-group" style={{ marginBottom: 0 }}>
                                            <label className="input-label">Custom Minutes</label>
                                            <input
                                                type="number"
                                                min="0"
                                                max="59"
                                                className="input-field"
                                                value={shareForm.customMinutes}
                                                onChange={(e) => setShareForm((prev) => ({ ...prev, customMinutes: e.target.value }))}
                                            />
                                        </div>
                                    </div>
                                )}

                                <p style={{ fontSize: '0.8rem', color: 'var(--color-text-muted)', margin: 0 }}>
                                    The countdown begins as soon as the link is created and continues reducing accurately whenever the employer opens or refreshes it.
                                </p>

                                <div style={{ display: 'flex', gap: '0.75rem', marginTop: '0.25rem' }}>
                                    <button
                                        type="submit"
                                        className="btn btn-primary"
                                        style={{ flex: 1 }}
                                        disabled={shareSubmitting}
                                    >
                                        <IconShare size={16} />
                                        <span>{shareSubmitting ? 'Generating Link...' : 'Start Timer & Copy Link'}</span>
                                    </button>
                                    <button
                                        type="button"
                                        className="btn btn-secondary"
                                        onClick={() => setShowShareModal(false)}
                                    >
                                        Cancel
                                    </button>
                                </div>
                            </form>
                        )}
                    </div>
                </div>
            )}

            {/* Certificate QR & Blockchain Proof Modal */}
            {proofModalRecord && (
                <div className="modal-overlay" onClick={() => setProofModalRecord(null)}>
                    <div className="modal-content card" onClick={(e) => e.stopPropagation()} style={{ maxWidth: '500px' }}>
                        <div className="modal-header">
                            <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
                                <IconBlockchain size={22} className="text-primary-light" />
                                <h3>Blockchain Proof &amp; QR Code</h3>
                            </div>
                            <button type="button" className="modal-close" onClick={() => setProofModalRecord(null)}>
                                ✕
                            </button>
                        </div>

                        <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                            <div>
                                <h4 style={{ margin: '0 0 0.2rem' }}>{proofModalRecord.title}</h4>
                                <p style={{ margin: 0, fontSize: '0.82rem', color: 'var(--color-text-muted)' }}>
                                    {proofModalRecord.issuingOrganizationName || user?.organization?.name || 'Accredited Institution'}
                                    {proofModalRecord.cgpa ? ` • CGPA ${proofModalRecord.cgpa}` : ''}
                                </p>
                            </div>

                            <div style={{
                                display: 'flex',
                                flexDirection: 'column',
                                alignItems: 'center',
                                gap: '0.5rem',
                                padding: '1.15rem',
                                background: 'rgba(255, 255, 255, 0.025)',
                                borderRadius: 'var(--radius-md)',
                                border: '1px solid var(--glass-border)'
                            }}>
                                <div className="qr-code-container">
                                    <QRCodeSVG
                                        value={getMobileReachableUrl(`/verify/${proofModalRecord._id}`)}
                                        size={148}
                                        level="M"
                                    />
                                </div>
                                <span style={{ fontSize: '0.78rem', color: 'var(--color-text-muted)', textAlign: 'center' }}>
                                    Scan to inspect public blockchain verification &amp; audit trail
                                </span>
                            </div>

                            {proofModalRecord.blockchainTxId && (
                                <div style={{
                                    padding: '0.75rem',
                                    borderRadius: 'var(--radius-md)',
                                    background: 'rgba(0, 0, 0, 0.25)',
                                    fontFamily: 'var(--font-mono)',
                                    fontSize: '0.75rem',
                                    wordBreak: 'break-all'
                                }}>
                                    <div style={{ color: 'var(--color-text-muted)', marginBottom: '0.25rem' }}>Ethereum TX Hash</div>
                                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.5rem' }}>
                                        <span>{proofModalRecord.blockchainTxId}</span>
                                        <button
                                            type="button"
                                            className="copy-icon-btn"
                                            onClick={() => handleCopyText(proofModalRecord.blockchainTxId, 'TX hash copied')}
                                        >
                                            <IconCopy size={15} />
                                        </button>
                                    </div>
                                </div>
                            )}

                            <div style={{ display: 'flex', gap: '0.65rem', flexWrap: 'wrap' }}>
                                <button
                                    type="button"
                                    className="btn btn-primary btn-sm"
                                    style={{ flex: 1 }}
                                    onClick={() => {
                                        const rec = proofModalRecord;
                                        setProofModalRecord(null);
                                        openShareModal('record', rec);
                                    }}
                                >
                                    <IconClock size={14} />
                                    <span>Create Timed Share Link</span>
                                </button>
                                <a
                                    href={`/verify/${proofModalRecord._id}`}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="btn btn-outline btn-sm"
                                >
                                    <span>Public Ledger</span>
                                    <IconExternalLink size={14} />
                                </a>
                            </div>
                        </div>
                    </div>
                </div>
            )}

            {/* Certificate Document Viewer Modal */}
            {viewerRecord && (
                <div className="modal-overlay" onClick={() => setViewerRecord(null)}>
                    <div
                        className="modal-content card"
                        onClick={(e) => e.stopPropagation()}
                        style={{ maxWidth: '880px', padding: '1.35rem 1.5rem' }}
                    >
                        <div className="modal-header" style={{ marginBottom: '1rem', paddingBottom: '0.85rem' }}>
                            <div>
                                <h3 style={{ margin: 0, fontSize: '1.15rem', color: '#f8fafc' }}>{viewerRecord.title}</h3>
                                <p style={{ margin: '0.2rem 0 0', fontSize: '0.8rem', color: 'var(--color-text-muted)' }}>
                                    {viewerRecord.issuingOrganizationName || user?.organization?.name || 'Affiliated Institution'}
                                    {viewerRecord.cgpa ? ` • CGPA ${viewerRecord.cgpa}` : ''}
                                    {viewerRecord.fileName ? ` • ${viewerRecord.fileName}` : ''}
                                </p>
                            </div>
                            <button type="button" className="modal-close" onClick={() => setViewerRecord(null)}>
                                ✕
                            </button>
                        </div>

                        <div style={{
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            flexWrap: 'wrap',
                            gap: '0.6rem',
                            marginBottom: '1rem'
                        }}>
                            <div style={{ display: 'flex', gap: '0.55rem', flexWrap: 'wrap' }}>
                                <button
                                    type="button"
                                    className="btn btn-primary btn-sm"
                                    onClick={() => handleDownloadDocument(viewerRecord)}
                                    disabled={downloadingId === viewerRecord._id}
                                >
                                    <IconDownload size={15} />
                                    <span>{downloadingId === viewerRecord._id ? 'Downloading…' : 'Download Certificate'}</span>
                                </button>
                                <a
                                    href={getRecordDocumentUrl(viewerRecord)}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="btn btn-secondary btn-sm"
                                >
                                    <span>Open Original Tab</span>
                                    <IconExternalLink size={14} />
                                </a>
                                <button
                                    type="button"
                                    className="btn btn-outline btn-sm"
                                    onClick={() => {
                                        const docUrl = getDocumentUrl(viewerRecord._id);
                                        const printWin = window.open(docUrl, '_blank', 'noopener,noreferrer');
                                        if (printWin) {
                                            printWin.addEventListener('load', () => printWin.print(), { once: true });
                                        }
                                    }}
                                >
                                    <IconPrinter size={14} />
                                    <span>Print / Save PDF</span>
                                </button>
                            </div>

                            <button
                                type="button"
                                className="btn btn-outline btn-sm"
                                onClick={() => {
                                    const rec = viewerRecord;
                                    setViewerRecord(null);
                                    openShareModal('record', rec);
                                }}
                            >
                                <IconClock size={14} />
                                <span>Share Timed Link</span>
                            </button>
                        </div>

                        <div style={{
                            borderRadius: 'var(--radius-lg)',
                            border: '1px solid var(--glass-border)',
                            background: '#070b14',
                            overflow: 'hidden',
                            minHeight: '420px',
                            maxHeight: '68vh',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center'
                        }}>
                            {viewerRecord.fileType === 'application/pdf' || viewerRecord.fileName?.toLowerCase().endsWith('.pdf') ? (
                                <iframe
                                    title={viewerRecord.title}
                                    src={getDocumentUrl(viewerRecord._id)}
                                    style={{ width: '100%', height: '65vh', border: 'none' }}
                                />
                            ) : (
                                <img
                                    src={getDocumentUrl(viewerRecord._id)}
                                    alt={viewerRecord.title}
                                    style={{
                                        maxWidth: '100%',
                                        maxHeight: '65vh',
                                        objectFit: 'contain',
                                        display: 'block'
                                    }}
                                />
                            )}
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
};

export default StudentDashboard;
