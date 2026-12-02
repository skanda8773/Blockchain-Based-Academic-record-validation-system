import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { useToast } from '../context/ToastContext';
import api from '../utils/api';
import Navbar from '../components/Navbar';
import ActionModal from '../components/ActionModal';
import {
    IconBuilding,
    IconUsers,
    IconClock,
    IconSearch,
    IconShieldCheck,
    IconCheck,
    IconX,
    IconArrowRight
} from '../components/Icons';
import './Dashboard.css';

const SuperAdminDashboard = () => {
    const { success, error: toastError } = useToast();
    const [dashboardData, setDashboardData] = useState(null);
    const [adminRequests, setAdminRequests] = useState([]);
    const [migrationRequests, setMigrationRequests] = useState([]);
    const [loading, setLoading] = useState(true);
    const [activeTab, setActiveTab] = useState('overview');
    const [statusFilter, setStatusFilter] = useState('all');
    const [searchQuery, setSearchQuery] = useState('');

    // VTU Direct Whole-College Migration Modal State
    const [showMigrateCollegeModal, setShowMigrateCollegeModal] = useState(false);
    const [collegeMigrateForm, setCollegeMigrateForm] = useState({
        sourceOrganizationId: '',
        destinationOrganizationId: '',
        reason: '',
        migrateAdmins: false
    });
    const [migratingCollege, setMigratingCollege] = useState(false);

    // Action Modal State
    const [modalConfig, setModalConfig] = useState({
        isOpen: false,
        title: '',
        message: '',
        confirmText: 'Confirm',
        isDanger: false,
        inputLabel: null,
        inputPlaceholder: '',
        inputRequired: false,
        loading: false,
        onConfirm: () => {}
    });

    const closeModal = () => {
        setModalConfig(prev => ({ ...prev, isOpen: false }));
    };

    const fetchDashboardData = useCallback(async () => {
        try {
            const response = await api.get('/super-admin/dashboard');
            setDashboardData(response.data.data);
        } catch (error) {
            console.error('Error fetching dashboard:', error);
            toastError('Failed to load VTU command center');
        } finally {
            setLoading(false);
        }
    }, [toastError]);

    const fetchAdminRequests = useCallback(async () => {
        try {
            const response = await api.get('/super-admin/admin-requests');
            setAdminRequests(response.data.data || []);
        } catch (error) {
            console.error('Error fetching college registration requests:', error);
        }
    }, []);

    const fetchMigrationRequests = useCallback(async () => {
        try {
            const response = await api.get('/super-admin/org-admin-migration-requests');
            setMigrationRequests(response.data.data || []);
        } catch (error) {
            console.error('Error fetching migration requests:', error);
        }
    }, []);

    useEffect(() => {
        fetchDashboardData();
        fetchAdminRequests();
        fetchMigrationRequests();
    }, [fetchDashboardData, fetchAdminRequests, fetchMigrationRequests]);

    const handleApproveAdmin = async (userId) => {
        try {
            await api.post(`/super-admin/approve-admin/${userId}`);
            fetchAdminRequests();
            fetchDashboardData();
            success('College & Admin approved under VTU!');
        } catch (error) {
            toastError(error.response?.data?.message || 'Failed to approve college registration');
        }
    };

    const handleRejectAdminPrompt = (userId, email) => {
        setModalConfig({
            isOpen: true,
            title: 'Reject College Registration',
            message: `Are you sure you want to reject the college/admin registration for ${email}?`,
            confirmText: 'Reject Application',
            isDanger: true,
            inputLabel: null,
            onConfirm: async () => {
                setModalConfig(prev => ({ ...prev, loading: true }));
                try {
                    await api.post(`/super-admin/reject-admin/${userId}`);
                    fetchAdminRequests();
                    fetchDashboardData();
                    success('College registration rejected.');
                    closeModal();
                } catch (error) {
                    toastError(error.response?.data?.message || 'Failed to reject registration');
                    setModalConfig(prev => ({ ...prev, loading: false }));
                }
            }
        });
    };

    const handleApproveMigrationPrompt = (request) => {
        const isMerger = request.migrationType === 'college_merger';
        const srcName = request.sourceOrganizationId?.name || 'Source College';
        const dstName = request.destinationOrganizationId?.name || 'Destination College';

        setModalConfig({
            isOpen: true,
            title: isMerger ? 'Approve Whole-College Migration' : 'Approve Admin College Transfer',
            message: isMerger
                ? `Approve merging ${srcName} into ${dstName}? All ${request.impactPreview?.studentCount ?? ''} students and ${request.impactPreview?.recordCount ?? ''} academic records will be shifted to ${dstName} while preserving original certificate provenance.`
                : `Approve transferring admin ${request.userId?.name || request.userId?.email} from ${srcName} to ${dstName}?`,
            confirmText: isMerger ? 'Execute College Data Migration' : 'Approve Transfer',
            isDanger: false,
            inputLabel: null,
            onConfirm: async () => {
                setModalConfig(prev => ({ ...prev, loading: true }));
                try {
                    const res = await api.post(`/super-admin/approve-org-admin-migration/${request._id}`, {
                        migrateAdmins: request.migrateAdmins
                    });
                    fetchMigrationRequests();
                    fetchDashboardData();
                    success(res.data?.message || 'College migration executed under VTU!');
                    closeModal();
                } catch (error) {
                    toastError(error.response?.data?.message || 'Failed to approve migration');
                    setModalConfig(prev => ({ ...prev, loading: false }));
                }
            }
        });
    };

    const handleRejectMigrationPrompt = (requestId, label) => {
        setModalConfig({
            isOpen: true,
            title: 'Reject Migration Request',
            message: `Provide rejection reason for ${label}'s migration request.`,
            confirmText: 'Reject Migration',
            isDanger: true,
            inputLabel: 'Reason for Rejection (Optional)',
            inputPlaceholder: 'e.g. Incomplete handover documentation...',
            inputRequired: false,
            onConfirm: async (reason) => {
                setModalConfig(prev => ({ ...prev, loading: true }));
                try {
                    await api.post(`/super-admin/reject-org-admin-migration/${requestId}`, { reason });
                    fetchMigrationRequests();
                    success('Migration request rejected.');
                    closeModal();
                } catch (error) {
                    toastError(error.response?.data?.message || 'Failed to reject migration');
                    setModalConfig(prev => ({ ...prev, loading: false }));
                }
            }
        });
    };

    const handleDirectCollegeMigrateSubmit = async (e) => {
        e.preventDefault();
        if (!collegeMigrateForm.sourceOrganizationId || !collegeMigrateForm.destinationOrganizationId || !collegeMigrateForm.reason.trim()) {
            toastError('Please choose both source and destination colleges and provide a reason.');
            return;
        }
        setMigratingCollege(true);
        try {
            const res = await api.post('/super-admin/migrate-college', collegeMigrateForm);
            success(res.data?.message || 'College data migrated successfully!');
            setShowMigrateCollegeModal(false);
            setCollegeMigrateForm({ sourceOrganizationId: '', destinationOrganizationId: '', reason: '', migrateAdmins: false });
            fetchDashboardData();
            fetchMigrationRequests();
        } catch (err) {
            toastError(err.response?.data?.message || 'Failed to execute whole-college migration');
        } finally {
            setMigratingCollege(false);
        }
    };

    const activeCollegesList = useMemo(() => {
        if (!dashboardData?.organizations) return [];
        return dashboardData.organizations.filter(o => (o.status || 'active') === 'active');
    }, [dashboardData]);

    const filteredOrganizations = useMemo(() => {
        if (!dashboardData?.organizations) return [];
        const q = searchQuery.toLowerCase();
        return dashboardData.organizations.filter(org => {
            const orgStatus = org.status || 'active';
            const matchesStatus = statusFilter === 'all' ? true : orgStatus === statusFilter;
            const matchesSearch = !q ||
                org.name?.toLowerCase().includes(q) ||
                org.code?.toLowerCase().includes(q) ||
                orgStatus.toLowerCase().includes(q);
            return matchesStatus && matchesSearch;
        });
    }, [dashboardData, searchQuery, statusFilter]);

    if (loading) {
        return (
            <div>
                <Navbar />
                <div className="container" style={{ padding: '4rem 1.5rem' }}>
                    <div className="loading">Loading VTU University Command Center...</div>
                </div>
            </div>
        );
    }

    const totalPendingApprovals = dashboardData?.statistics?.pendingAdmins ?? adminRequests.length;

    return (
        <div>
            <Navbar />
            <div className="dashboard-container">
                {/* Unified VTU Authority Hero */}
                <section className="student-wallet-hero fade-in">
                    <div className="student-hero-top">
                        <div>
                            <div className="student-eyebrow">Visvesvaraya Technological University</div>
                            <h1 className="student-hero-title">VTU Governance Portal</h1>
                            <p className="student-subline" style={{ marginTop: '0.35rem' }}>
                                Manage affiliated engineering colleges, institutional approvals, and whole-college data migrations.
                            </p>
                        </div>

                        <div className="header-actions">
                            <button
                                type="button"
                                className="btn btn-primary btn-sm"
                                onClick={() => setShowMigrateCollegeModal(true)}
                                disabled={activeCollegesList.length < 2}
                                title="Execute a Whole-College Closure or Merger Migration"
                            >
                                <IconBuilding size={16} />
                                <span>Merge / Migrate College</span>
                            </button>
                        </div>
                    </div>

                    {dashboardData && (
                        <div className="student-hero-footer">
                            <div className="student-did-pill">
                                <IconShieldCheck size={14} className="text-primary-light" />
                                <span>Authority Role: <strong style={{ color: '#e2e8f0' }}>Super Admin Oversight</strong></span>
                            </div>

                            <div className="student-kpi-strip">
                                <button
                                    type="button"
                                    className={`student-kpi-chip ${activeTab === 'overview' && statusFilter === 'all' ? 'active' : ''}`}
                                    onClick={() => { setActiveTab('overview'); setStatusFilter('all'); }}
                                >
                                    <IconBuilding size={13} className="text-primary-light" />
                                    <span>Active Colleges</span>
                                    <strong>{dashboardData.statistics.totalOrgs}</strong>
                                </button>

                                <button
                                    type="button"
                                    className={`student-kpi-chip ${activeTab === 'requests' ? 'active' : ''}`}
                                    onClick={() => setActiveTab('requests')}
                                >
                                    <span style={{ color: '#fbbf24' }}>●</span>
                                    <span>Pending Approvals</span>
                                    <strong>{totalPendingApprovals}</strong>
                                </button>

                                <div className="student-kpi-chip" style={{ cursor: 'default' }}>
                                    <span style={{ color: '#34d399' }}>●</span>
                                    <span>College Admins</span>
                                    <strong>{dashboardData.statistics.totalAdmins}</strong>
                                </div>

                                <div className="student-kpi-chip" style={{ cursor: 'default' }}>
                                    <IconUsers size={13} style={{ color: '#38bdf8' }} />
                                    <span>Students</span>
                                    <strong>{dashboardData.statistics.totalStudents}</strong>
                                </div>
                            </div>
                        </div>
                    )}
                </section>

                {/* Navigation Tabs */}
                <div className="tabs">
                    <button
                        className={`tab ${activeTab === 'overview' ? 'active' : ''}`}
                        onClick={() => { setActiveTab('overview'); setSearchQuery(''); }}
                    >
                        <IconBuilding size={18} />
                        <span>Affiliated Colleges</span>
                        {dashboardData && (
                            <span className="tab-badge" style={{ background: 'rgba(99, 102, 241, 0.2)', color: 'var(--color-primary-light)' }}>
                                {dashboardData.organizations.length}
                            </span>
                        )}
                    </button>

                    <button
                        className={`tab ${activeTab === 'requests' ? 'active' : ''}`}
                        onClick={() => { setActiveTab('requests'); setSearchQuery(''); }}
                    >
                        <IconClock size={18} />
                        <span>New College Approvals</span>
                        {adminRequests.length > 0 && (
                            <span className="tab-badge">{adminRequests.length}</span>
                        )}
                    </button>

                    <button
                        className={`tab ${activeTab === 'migrations' ? 'active' : ''}`}
                        onClick={() => { setActiveTab('migrations'); setSearchQuery(''); }}
                    >
                        <span>College Migration Requests</span>
                        {migrationRequests.length > 0 && (
                            <span className="tab-badge">{migrationRequests.length}</span>
                        )}
                    </button>
                </div>

                {/* Tab: Affiliated Colleges */}
                {activeTab === 'overview' && dashboardData && (
                    <div className="tab-content fade-in">
                        <div className="toolbar-section">
                            <div className="search-box">
                                <IconSearch size={18} className="text-muted" />
                                <input
                                    type="text"
                                    className="search-input"
                                    placeholder="Search college name or code..."
                                    value={searchQuery}
                                    onChange={(e) => setSearchQuery(e.target.value)}
                                />
                                {searchQuery && (
                                    <button
                                        type="button"
                                        onClick={() => setSearchQuery('')}
                                        style={{ background: 'none', border: 'none', color: 'var(--color-text-muted)', cursor: 'pointer' }}
                                    >
                                        ✕
                                    </button>
                                )}
                            </div>

                            <div className="filter-pills">
                                {[
                                    { key: 'all', label: `All (${dashboardData.organizations.length})` },
                                    { key: 'active', label: 'Active' },
                                    { key: 'pending', label: 'Pending' },
                                    { key: 'migrated', label: 'Migrated' }
                                ].map((f) => (
                                    <button
                                        key={f.key}
                                        type="button"
                                        className={`filter-pill ${statusFilter === f.key ? 'active' : ''}`}
                                        onClick={() => setStatusFilter(f.key)}
                                    >
                                        {f.label}
                                    </button>
                                ))}
                            </div>
                        </div>

                        {filteredOrganizations.length === 0 ? (
                            <div className="empty-state">
                                <div className="empty-state-icon">
                                    <IconBuilding size={32} />
                                </div>
                                <h3>No Colleges Found</h3>
                                <p>No registered VTU-affiliated colleges match your current search or filter.</p>
                            </div>
                        ) : (
                            <div className="vtu-colleges-grid">
                                {filteredOrganizations.map(org => {
                                    const status = org.status || 'active';
                                    return (
                                        <div key={org._id} className="vtu-college-card">
                                            <div>
                                                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.5rem', marginBottom: '0.6rem' }}>
                                                    <span className="student-type-tag font-mono">{org.code}</span>
                                                    <span className={`badge ${
                                                        status === 'active' ? 'badge-success' :
                                                        status === 'pending' ? 'badge-warning' :
                                                        'badge-danger'
                                                    }`}>
                                                        {status === 'active' ? 'Approved' :
                                                         status === 'pending' ? 'Pending Approval' :
                                                         status === 'migrated' ? `Merged → ${org.migratedTo?.code || 'Target'}` : status}
                                                    </span>
                                                </div>

                                                <h3 style={{ margin: 0, fontSize: '1.08rem', fontWeight: 650, color: '#f8fafc', lineHeight: 1.35 }}>
                                                    {org.name}
                                                </h3>
                                            </div>

                                            <div className="vtu-college-metrics">
                                                <div className="vtu-college-metric">
                                                    <strong>{org.adminCount ?? 0}</strong>
                                                    <span>Admins</span>
                                                </div>
                                                <div className="vtu-college-metric">
                                                    <strong>{org.studentCount ?? 0}</strong>
                                                    <span>Students</span>
                                                </div>
                                                <div className="vtu-college-metric">
                                                    <strong>{org.recordCount ?? 0}</strong>
                                                    <span>Records</span>
                                                </div>
                                            </div>

                                            {status === 'migrated' && org.migratedTo && (
                                                <div style={{
                                                    padding: '0.6rem 0.8rem',
                                                    background: 'rgba(245, 158, 11, 0.08)',
                                                    border: '1px solid rgba(245, 158, 11, 0.25)',
                                                    borderRadius: 'var(--radius-md)',
                                                    fontSize: '0.8rem',
                                                    color: '#fde68a'
                                                }}>
                                                    Data shifted to <strong>{org.migratedTo.name} ({org.migratedTo.code})</strong>
                                                    {org.migratedAt ? ` • ${new Date(org.migratedAt).toLocaleDateString()}` : ''}
                                                </div>
                                            )}

                                            {org.admins && org.admins.length > 0 && (
                                                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
                                                    {org.admins.map(admin => (
                                                        <div key={admin._id} className="vtu-admin-row">
                                                            <div style={{ minWidth: 0 }}>
                                                                <div style={{ fontWeight: 600, color: '#e2e8f0', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                                                                    {admin.name || admin.email}
                                                                </div>
                                                                <div style={{ fontSize: '0.73rem', color: 'var(--color-text-muted)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                                                                    {admin.email}
                                                                </div>
                                                            </div>
                                                            <span style={{ fontSize: '0.7rem', color: '#a5b4fc', fontWeight: 600, flexShrink: 0 }}>
                                                                Admin
                                                            </span>
                                                        </div>
                                                    ))}
                                                </div>
                                            )}
                                        </div>
                                    );
                                })}
                            </div>
                        )}
                    </div>
                )}

                {/* Tab: New College / Admin Requests */}
                {activeTab === 'requests' && (
                    <div className="tab-content fade-in">
                        {adminRequests.length === 0 ? (
                            <div className="empty-state">
                                <div className="empty-state-icon">
                                    <IconCheck size={32} />
                                </div>
                                <h3>No Pending College Registrations</h3>
                                <p>All newly registered colleges and admins have been reviewed by VTU.</p>
                            </div>
                        ) : (
                            <div className="requests-list">
                                {adminRequests.map(request => (
                                    <div key={request._id} className="request-card">
                                        <div className="request-info">
                                            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                                                <h4 style={{ margin: 0 }}>{request.organizationId?.name || 'New College'}</h4>
                                                <span className="badge badge-primary font-mono">{request.organizationId?.code}</span>
                                                {request.organizationId?.status === 'pending' && (
                                                    <span className="badge badge-warning" style={{ fontSize: '0.7rem' }}>New College Affiliation</span>
                                                )}
                                            </div>
                                            <p style={{ color: 'var(--color-primary-light)', fontSize: '0.85rem', margin: '0.3rem 0 0.15rem' }}>
                                                Applicant Admin: <strong>{request.name || request.email}</strong> ({request.email})
                                            </p>
                                            <span className="request-date">
                                                Submitted: {new Date(request.createdAt).toLocaleDateString(undefined, {
                                                    month: 'short',
                                                    day: 'numeric',
                                                    year: 'numeric'
                                                })}
                                            </span>
                                        </div>
                                        <div className="request-actions">
                                            <button
                                                className="btn btn-success btn-sm"
                                                onClick={() => handleApproveAdmin(request._id)}
                                            >
                                                <IconCheck size={16} />
                                                <span>Approve College &amp; Admin</span>
                                            </button>
                                            <button
                                                className="btn btn-danger btn-sm"
                                                onClick={() => handleRejectAdminPrompt(request._id, request.email)}
                                            >
                                                <IconX size={16} />
                                                <span>Reject</span>
                                            </button>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        )}
                    </div>
                )}

                {/* Tab: College Migration & Merger Requests */}
                {activeTab === 'migrations' && (
                    <div className="tab-content fade-in">
                        {migrationRequests.length === 0 ? (
                            <div className="empty-state">
                                <div className="empty-state-icon">
                                    <IconBuilding size={32} />
                                </div>
                                <h3>No Pending College Migrations</h3>
                                <p>There are no whole-college closure/merger or admin transfer requests awaiting VTU approval.</p>
                            </div>
                        ) : (
                            <div className="requests-list">
                                {migrationRequests.map(request => {
                                    const isMerger = request.migrationType === 'college_merger';
                                    return (
                                        <div key={request._id} className="record-card">
                                            <div className="record-header">
                                                <div>
                                                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                                                        <h3 style={{ margin: 0 }}>
                                                            {isMerger
                                                                ? `Whole-College Migration: ${request.sourceOrganizationId?.name}`
                                                                : `Admin Transfer: ${request.userId?.name || request.userId?.email}`}
                                                        </h3>
                                                        <span className={`badge ${isMerger ? 'badge-danger' : 'badge-warning'}`}>
                                                            {isMerger ? 'College Closure / Merger' : 'Admin Relocation'}
                                                        </span>
                                                    </div>
                                                    <p style={{ fontSize: '0.8rem', color: 'var(--color-text-muted)', margin: '0.2rem 0 0' }}>
                                                        Requested by: {request.userId?.name || request.userId?.email} ({request.userId?.email})
                                                    </p>
                                                </div>
                                                <span className="badge badge-warning">Awaiting VTU Decision</span>
                                            </div>

                                            <div className="migration-route-box" style={{ margin: '1rem 0' }}>
                                                <div className="route-node">
                                                    <span className="route-node-label">Source College</span>
                                                    <h4 className="route-org-name">{request.sourceOrganizationId?.name}</h4>
                                                    <span className="route-branch-tag">
                                                        Code: {request.sourceOrganizationId?.code}
                                                    </span>
                                                </div>

                                                <div className="route-connector">
                                                    <div className="route-connector-line"></div>
                                                    <div className="route-connector-icon">
                                                        <IconArrowRight size={20} />
                                                    </div>
                                                </div>

                                                <div className="route-node">
                                                    <span className="route-node-label">Target Migrated College</span>
                                                    <h4 className="route-org-name">{request.destinationOrganizationId?.name}</h4>
                                                    <span className="route-branch-tag route-destination-tag">
                                                        Code: {request.destinationOrganizationId?.code}
                                                    </span>
                                                </div>
                                            </div>

                                            {isMerger && request.impactPreview && (
                                                <div style={{
                                                    padding: '0.75rem 1rem',
                                                    background: 'rgba(99, 102, 241, 0.08)',
                                                    border: '1px solid rgba(99, 102, 241, 0.25)',
                                                    borderRadius: 'var(--radius-md)',
                                                    fontSize: '0.825rem',
                                                    color: '#c7d2fe',
                                                    marginBottom: '0.85rem'
                                                }}>
                                                    <strong>Data Shift Preview:</strong> {request.impactPreview.studentCount} student(s), {request.impactPreview.recordCount} academic record(s), and {request.impactPreview.adminCount} admin(s) ({request.migrateAdmins ? 'Admins will transfer to target college' : 'Source admins will be archived'}).
                                                </div>
                                            )}

                                            <div style={{
                                                padding: '0.85rem 1rem',
                                                background: 'rgba(255, 255, 255, 0.02)',
                                                borderRadius: 'var(--radius-md)',
                                                fontSize: '0.85rem',
                                                color: 'var(--color-text-secondary)',
                                                marginBottom: '1.25rem'
                                            }}>
                                                <strong>Justification:</strong> "{request.reason}"
                                                <div style={{ marginTop: '0.35rem', fontSize: '0.75rem', color: 'var(--color-text-muted)' }}>
                                                    Submitted on: {new Date(request.createdAt).toLocaleDateString()}
                                                </div>
                                            </div>

                                            <div className="record-actions" style={{ justifyContent: 'flex-end' }}>
                                                <button
                                                    className="btn btn-success btn-sm"
                                                    onClick={() => handleApproveMigrationPrompt(request)}
                                                >
                                                    <IconCheck size={16} />
                                                    <span>{isMerger ? 'Approve & Shift All College Data' : 'Approve Transfer'}</span>
                                                </button>
                                                <button
                                                    className="btn btn-danger btn-sm"
                                                    onClick={() => handleRejectMigrationPrompt(request._id, request.sourceOrganizationId?.name || request.userId?.email)}
                                                >
                                                    <IconX size={16} />
                                                    <span>Reject</span>
                                                </button>
                                            </div>
                                        </div>
                                    );
                                })}
                            </div>
                        )}
                    </div>
                )}
            </div>

            {/* VTU Direct Whole-College Migration Modal */}
            {showMigrateCollegeModal && (
                <div className="modal-overlay" onClick={() => setShowMigrateCollegeModal(false)}>
                    <div className="modal-content card" onClick={(e) => e.stopPropagation()} style={{ maxWidth: '560px' }}>
                        <div className="modal-header">
                            <h2>VTU Whole-College Data Migration</h2>
                            <button className="modal-close" onClick={() => setShowMigrateCollegeModal(false)}>✕</button>
                        </div>
                        <form onSubmit={handleDirectCollegeMigrateSubmit}>
                            <div style={{
                                padding: '0.85rem 1rem',
                                background: 'rgba(245, 158, 11, 0.08)',
                                border: '1px solid rgba(245, 158, 11, 0.25)',
                                borderRadius: 'var(--radius-md)',
                                fontSize: '0.825rem',
                                color: '#fde68a',
                                marginBottom: '1rem'
                            }}>
                                Use this when an affiliated college closes or merges with another college. All students and academic records shift to the target college while past credentials keep their original conferring college name.
                            </div>

                            <div className="input-group">
                                <label className="input-label">Closing / Merging Source College *</label>
                                <select
                                    className="input-field"
                                    value={collegeMigrateForm.sourceOrganizationId}
                                    onChange={(e) => setCollegeMigrateForm({ ...collegeMigrateForm, sourceOrganizationId: e.target.value })}
                                    required
                                >
                                    <option value="">-- Select Source College --</option>
                                    {activeCollegesList.map(col => (
                                        <option key={col._id} value={col._id}>
                                            {col.name} ({col.code}) — {col.studentCount} students
                                        </option>
                                    ))}
                                </select>
                            </div>

                            <div className="input-group">
                                <label className="input-label">Target Receiving College *</label>
                                <select
                                    className="input-field"
                                    value={collegeMigrateForm.destinationOrganizationId}
                                    onChange={(e) => setCollegeMigrateForm({ ...collegeMigrateForm, destinationOrganizationId: e.target.value })}
                                    required
                                >
                                    <option value="">-- Select Target College --</option>
                                    {activeCollegesList
                                        .filter(col => col._id !== collegeMigrateForm.sourceOrganizationId)
                                        .map(col => (
                                            <option key={col._id} value={col._id}>
                                                {col.name} ({col.code})
                                            </option>
                                        ))}
                                </select>
                            </div>

                            <div className="input-group">
                                <label className="input-label">VTU Resolution / Merger Reason *</label>
                                <textarea
                                    className="input-field"
                                    rows="3"
                                    placeholder="e.g. VTU Academic Council Order #2026-14: Institutional merger / campus closure..."
                                    value={collegeMigrateForm.reason}
                                    onChange={(e) => setCollegeMigrateForm({ ...collegeMigrateForm, reason: e.target.value })}
                                    required
                                />
                            </div>

                            <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.85rem', marginBottom: '1rem', cursor: 'pointer' }}>
                                <input
                                    type="checkbox"
                                    checked={collegeMigrateForm.migrateAdmins}
                                    onChange={(e) => setCollegeMigrateForm({ ...collegeMigrateForm, migrateAdmins: e.target.checked })}
                                />
                                <span>Also transfer source college admins to the target college (uncheck to archive them)</span>
                            </label>

                            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem' }}>
                                <button type="button" className="btn btn-secondary" onClick={() => setShowMigrateCollegeModal(false)} disabled={migratingCollege}>
                                    Cancel
                                </button>
                                <button type="submit" className="btn btn-primary" disabled={migratingCollege}>
                                    {migratingCollege ? 'Shifting College Data...' : 'Execute College Migration'}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            {/* Custom Interactive Action Modal */}
            <ActionModal
                isOpen={modalConfig.isOpen}
                onClose={closeModal}
                onConfirm={modalConfig.onConfirm}
                title={modalConfig.title}
                message={modalConfig.message}
                confirmText={modalConfig.confirmText}
                isDanger={modalConfig.isDanger}
                inputLabel={modalConfig.inputLabel}
                inputPlaceholder={modalConfig.inputPlaceholder}
                inputRequired={modalConfig.inputRequired}
                loading={modalConfig.loading}
            />
        </div>
    );
};

export default SuperAdminDashboard;
