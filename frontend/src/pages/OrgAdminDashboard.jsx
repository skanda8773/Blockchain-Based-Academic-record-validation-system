import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import api, { getRecordDocumentUrl, getPendingFileUrl } from '../utils/api';
import Navbar from '../components/Navbar';
import ApprovalProgress from '../components/ApprovalProgress';
import MigrationStatus from '../components/MigrationStatus';
import ActionModal from '../components/ActionModal';
import {
    IconUsers,
    IconClock,
    IconFileText,
    IconShieldCheck,
    IconSearch,
    IconBuilding,
    IconExternalLink,
    IconCheck,
    IconX,
    IconUpload,
    IconCopy,
    IconFingerprint
} from '../components/Icons';
import './Dashboard.css';

const getStudentName = (s) => {
    if (!s) return 'Student';
    if (s.name && s.name.trim()) return s.name.trim();
    if (s.email) {
        const prefix = s.email.split('@')[0];
        return prefix.charAt(0).toUpperCase() + prefix.slice(1);
    }
    return 'Student';
};

const OrgAdminDashboard = () => {
    const { user } = useAuth();
    const { success, error: toastError } = useToast();
    const [studentRequests, setStudentRequests] = useState([]);
    const [students, setStudents] = useState([]);
    const [pendingRecords, setPendingRecords] = useState([]);
    const [branchRecords, setBranchRecords] = useState([]);
    const [migrationRequests, setMigrationRequests] = useState([]);
    const [activeTab, setActiveTab] = useState('students');
    const [loading, setLoading] = useState(true);
    const [searchQuery, setSearchQuery] = useState('');
    const [migrationStatus, setMigrationStatus] = useState(null);
    const [showMigrationForm, setShowMigrationForm] = useState(false);
    const [organizations, setOrganizations] = useState([]);

    // Student Management Modals
    const [showAddStudentModal, setShowAddStudentModal] = useState(false);
    const [newStudentData, setNewStudentData] = useState({
        name: '',
        email: '',
        usn: '',
        course: '',
        batch: '',
        phoneNumber: '',
        password: 'Student@123'
    });
    const [showEditStudentModal, setShowEditStudentModal] = useState(false);
    const [editStudentData, setEditStudentData] = useState({
        _id: '',
        name: '',
        email: '',
        usn: '',
        course: '',
        batch: '',
        phoneNumber: '',
        password: '',
        isApproved: true
    });

    // Certificate Generation Modal
    const [showGenerateCertModal, setShowGenerateCertModal] = useState(false);
    const [generatingCert, setGeneratingCert] = useState(false);
    const [certForm, setCertForm] = useState({
        studentId: '',
        title: 'Bachelor of Engineering in Computer Science',
        credentialType: 'degree',
        usn: '',
        cgpa: '9.18',
        gradeClass: 'First Class with Distinction',
        convocationBatch: '2026',
        semester: 'Cumulative (Semesters 1-8)',
        description: 'Conferred upon fulfilling all curriculum, examinations, and project requirements.',
        file: null
    });

    // SHA-256 Hash Verification Inspection Modal
    const [showHashModal, setShowHashModal] = useState(false);
    const [selectedHashRecord, setSelectedHashRecord] = useState(null);

    const [migrationFormData, setMigrationFormData] = useState({
        destinationOrganizationId: '',
        migrationType: 'college_merger',
        migrateAdmins: false,
        reason: ''
    });

    // Generic Action / Confirmation Modal State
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

    const fetchStudentRequests = useCallback(async () => {
        try {
            const response = await api.get('/org-admin/student-requests');
            setStudentRequests(response.data.data || []);
        } catch (error) {
            console.error('Error fetching student requests:', error);
        }
    }, []);

    const fetchStudents = useCallback(async () => {
        try {
            const response = await api.get('/org-admin/students');
            setStudents(response.data.data || []);
        } catch (error) {
            console.error('Error fetching students:', error);
        }
    }, []);

    const fetchPendingRecords = useCallback(async () => {
        try {
            const response = await api.get('/org-admin/pending-records');
            setPendingRecords(response.data.data || []);
        } catch (error) {
            console.error('Error fetching pending records:', error);
        }
    }, []);

    const fetchBranchRecords = useCallback(async () => {
        try {
            const response = await api.get('/org-admin/records');
            setBranchRecords(response.data.data || []);
        } catch (error) {
            console.error('Error fetching branch records:', error);
        }
    }, []);

    const fetchMigrationRequests = useCallback(async () => {
        try {
            const response = await api.get('/org-admin/migration-requests');
            setMigrationRequests(response.data.data || []);
        } catch (error) {
            console.error('Error fetching migration requests:', error);
        }
    }, []);

    const fetchData = useCallback(async () => {
        setLoading(true);
        try {
            await Promise.all([
                fetchStudentRequests(),
                fetchStudents(),
                fetchPendingRecords(),
                fetchBranchRecords(),
                fetchMigrationRequests()
            ]);
        } finally {
            setLoading(false);
        }
    }, [fetchStudentRequests, fetchStudents, fetchPendingRecords, fetchBranchRecords, fetchMigrationRequests]);

    const fetchMigrationStatus = useCallback(async () => {
        try {
            const response = await api.get('/org-admin/my-migration-status');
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
        fetchData();
        fetchMigrationStatus();
        fetchOrganizations();
    }, [fetchData, fetchMigrationStatus, fetchOrganizations]);

    const handleCopy = (text, label = 'Copied to clipboard') => {
        navigator.clipboard.writeText(text);
        success(label);
    };

    // ----------------------------------------------------
    // STUDENT CRUD ACTIONS
    // ----------------------------------------------------

    const getNextUsnInSeries = (studentList = students, prefix = '1BM25CS') => {
        const usedNumbers = new Set();
        const pattern = new RegExp(`^${prefix}(\\d+)$`, 'i');
        for (const s of studentList) {
            const match = s.usn && s.usn.match(pattern);
            if (match) {
                const num = parseInt(match[1], 10);
                if (!Number.isNaN(num) && num > 0) usedNumbers.add(num);
            }
        }
        let nextNum = 1;
        while (usedNumbers.has(nextNum)) nextNum += 1;
        return `${prefix}${String(nextNum).padStart(3, '0')}`;
    };

    const handleOpenAddStudentModal = () => {
        setNewStudentData({
            name: '',
            email: '',
            usn: getNextUsnInSeries(students),
            course: '',
            batch: '',
            phoneNumber: '',
            password: 'Student@123'
        });
        setShowAddStudentModal(true);
    };

    const handleAddStudentSubmit = async (e) => {
        e.preventDefault();
        try {
            await api.post('/org-admin/students', newStudentData);
            const displayName = newStudentData.name || newStudentData.email;
            success(`Student "${displayName}" added successfully to branch!`);
            setShowAddStudentModal(false);
            setNewStudentData({
                name: '',
                email: '',
                usn: '',
                course: '',
                batch: '',
                phoneNumber: '',
                password: 'Student@123'
            });
            fetchStudents();
        } catch (error) {
            toastError(error.response?.data?.message || 'Failed to add student');
        }
    };

    const handleOpenEditStudent = (student) => {
        setEditStudentData({
            _id: student._id,
            name: student.name || getStudentName(student),
            email: student.email || '',
            usn: student.usn || '',
            course: student.course || '',
            batch: student.batch || '',
            phoneNumber: student.phoneNumber || '',
            password: '',
            isApproved: student.isApproved !== undefined ? student.isApproved : true
        });
        setShowEditStudentModal(true);
    };

    const handleEditStudentSubmit = async (e) => {
        e.preventDefault();
        try {
            await api.put(`/org-admin/students/${editStudentData._id}`, editStudentData);
            success('Student details updated successfully!');
            setShowEditStudentModal(false);
            fetchStudents();
        } catch (error) {
            toastError(error.response?.data?.message || 'Failed to update student');
        }
    };

    const handleRemoveStudentPrompt = (student) => {
        const studentName = getStudentName(student);
        setModalConfig({
            isOpen: true,
            title: 'Remove Student from Branch',
            message: `Are you sure you want to remove student "${studentName}" (${student.email})? This will detach the student account from this department.`,
            confirmText: 'Remove Student',
            isDanger: true,
            inputLabel: null,
            onConfirm: async () => {
                setModalConfig(prev => ({ ...prev, loading: true }));
                try {
                    await api.delete(`/org-admin/students/${student._id}`);
                    fetchStudents();
                    success(`Student "${studentName}" removed from branch.`);
                    closeModal();
                } catch (error) {
                    toastError(error.response?.data?.message || 'Failed to remove student');
                    setModalConfig(prev => ({ ...prev, loading: false }));
                }
            }
        });
    };

    // ----------------------------------------------------
    // CERTIFICATE GENERATION & ISSUANCE
    // ----------------------------------------------------

    const handleOpenGenerateCert = (preselectedStudentId = '') => {
        const targetStudent = students.find(s => s._id === preselectedStudentId) || students[0];
        setCertForm({
            studentId: targetStudent?._id || '',
            title: targetStudent?.course ? `Bachelor of Engineering in ${targetStudent.course}` : 'Bachelor of Engineering in Computer Science',
            credentialType: 'degree',
            usn: targetStudent?.usn || '',
            cgpa: '9.18',
            gradeClass: 'First Class with Distinction',
            convocationBatch: targetStudent?.batch || `${new Date().getFullYear()}`,
            semester: 'Cumulative (Semesters 1-8)',
            description: 'Conferred for successfully meeting all academic requirements for the Bachelor of Engineering Degree.',
            file: null
        });
        setShowGenerateCertModal(true);
    };

    const handleGenerateCertSubmit = async (e) => {
        e.preventDefault();
        if (!certForm.studentId) {
            toastError('Please select a student');
            return;
        }
        if (!certForm.title.trim()) {
            toastError('Please enter certificate title');
            return;
        }

        setGeneratingCert(true);
        const data = new FormData();
        data.append('studentId', certForm.studentId);
        data.append('title', certForm.title.trim());
        data.append('credentialType', certForm.credentialType);
        data.append('usn', certForm.usn ? certForm.usn.trim() : '');
        data.append('cgpa', certForm.cgpa ? certForm.cgpa.trim() : '');
        data.append('gradeClass', certForm.gradeClass ? certForm.gradeClass.trim() : '');
        data.append('convocationBatch', certForm.convocationBatch ? certForm.convocationBatch.trim() : '');
        data.append('semester', certForm.semester ? certForm.semester.trim() : '');
        data.append('description', certForm.description.trim());
        data.append('grade', certForm.gradeClass || 'First Class Honors');
        if (certForm.file) {
            data.append('file', certForm.file);
        }

        try {
            const response = await api.post('/org-admin/generate-certificate', data, {
                headers: { 'Content-Type': 'multipart/form-data' }
            });
            success(response.data.message || 'Academic credential generated and registered on blockchain!');
            setShowGenerateCertModal(false);
            fetchBranchRecords();
            fetchPendingRecords();
        } catch (error) {
            toastError(error.response?.data?.message || 'Failed to generate certificate');
        } finally {
            setGeneratingCert(false);
        }
    };

    // ----------------------------------------------------
    // RECORD APPROVAL / REJECTION / REVOCATION
    // ----------------------------------------------------

    const handleApproveStudent = async (userId) => {
        try {
            await api.post(`/org-admin/approve-student/${userId}`);
            fetchStudentRequests();
            fetchStudents();
            success('Student enrollment verified & approved!');
        } catch (error) {
            toastError(error.response?.data?.message || 'Failed to approve student');
        }
    };

    const handleRejectStudentPrompt = (userId, email) => {
        setModalConfig({
            isOpen: true,
            title: 'Reject Student Application',
            message: `Are you sure you want to reject the student application for ${email}?`,
            confirmText: 'Reject Student',
            isDanger: true,
            inputLabel: null,
            onConfirm: async () => {
                setModalConfig(prev => ({ ...prev, loading: true }));
                try {
                    await api.post(`/org-admin/reject-student/${userId}`);
                    fetchStudentRequests();
                    success('Student application rejected.');
                    closeModal();
                } catch (error) {
                    toastError(error.response?.data?.message || 'Failed to reject student');
                    setModalConfig(prev => ({ ...prev, loading: false }));
                }
            }
        });
    };

    const handleApproveRecordPrompt = (recordId, title) => {
        setModalConfig({
            isOpen: true,
            title: 'Cast Quorum Approval Vote',
            message: `Cast your administrative verification vote for "${title}". Your digital signature will count toward the majority quorum.`,
            confirmText: 'Cast Vote & Approve',
            isDanger: false,
            inputLabel: 'Verification Comments (Optional)',
            inputPlaceholder: 'e.g. Verified against registrar transcripts...',
            inputRequired: false,
            onConfirm: async (comments) => {
                setModalConfig(prev => ({ ...prev, loading: true }));
                try {
                    await api.post(`/org-admin/approve-record/${recordId}`, { comments });
                    fetchPendingRecords();
                    fetchBranchRecords();
                    success('Approval vote recorded on consensus quorum!');
                    closeModal();
                } catch (error) {
                    toastError(error.response?.data?.message || 'Failed to approve record');
                    setModalConfig(prev => ({ ...prev, loading: false }));
                }
            }
        });
    };

    const handleRejectRecordPrompt = (recordId, title) => {
        setModalConfig({
            isOpen: true,
            title: 'Reject Academic Record',
            message: `Rejecting "${title}" will log your disapproval and halt quorum consensus for this file.`,
            confirmText: 'Reject Submission',
            isDanger: true,
            inputLabel: 'Reason for Rejection *',
            inputPlaceholder: 'e.g. Seal is missing or degree title does not match records...',
            inputRequired: true,
            onConfirm: async (comments) => {
                setModalConfig(prev => ({ ...prev, loading: true }));
                try {
                    await api.post(`/org-admin/reject-record/${recordId}`, { comments });
                    fetchPendingRecords();
                    success('Academic record rejection registered.');
                    closeModal();
                } catch (error) {
                    toastError(error.response?.data?.message || 'Failed to reject record');
                    setModalConfig(prev => ({ ...prev, loading: false }));
                }
            }
        });
    };

    const handleRevokeRecordPrompt = (recordId, title) => {
        setModalConfig({
            isOpen: true,
            title: 'Revoke Blockchain Certificate',
            message: `Revoking "${title}" will commit an immutable revocation transaction on the Ganache Ethereum blockchain.`,
            confirmText: 'Revoke On-Chain',
            isDanger: true,
            inputLabel: 'Reason for Revocation *',
            inputPlaceholder: 'e.g. Awarded in clerical error or degree invalidated...',
            inputRequired: true,
            onConfirm: async (reason) => {
                setModalConfig(prev => ({ ...prev, loading: true }));
                try {
                    await api.post(`/org-admin/revoke-record/${recordId}`, { reason });
                    await fetchData();
                    success('Certificate revoked! Revocation state anchored to blockchain.');
                    closeModal();
                } catch (error) {
                    toastError(error.response?.data?.message || 'Failed to revoke certificate');
                    setModalConfig(prev => ({ ...prev, loading: false }));
                }
            }
        });
    };

    const handleApproveMigration = async (requestId) => {
        try {
            await api.post(`/org-admin/approve-migration/${requestId}`);
            fetchMigrationRequests();
            success('Migration request approved on branch consensus!');
        } catch (error) {
            toastError(error.response?.data?.message || 'Failed to approve migration');
        }
    };

    const handleRejectMigrationPrompt = (requestId, email) => {
        setModalConfig({
            isOpen: true,
            title: 'Reject Migration Request',
            message: `Are you sure you want to reject migration for ${email}?`,
            confirmText: 'Reject Migration',
            isDanger: true,
            inputLabel: null,
            onConfirm: async () => {
                setModalConfig(prev => ({ ...prev, loading: true }));
                try {
                    await api.post(`/org-admin/reject-migration/${requestId}`);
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

    const handleMigrationSubmit = async (e) => {
        e.preventDefault();
        try {
            const res = await api.post('/org-admin/request-own-migration', migrationFormData);
            success(res.data?.message || 'Migration request submitted! Awaiting VTU Super Admin approval.');
            setShowMigrationForm(false);
            setMigrationFormData({
                destinationOrganizationId: '',
                migrationType: 'college_merger',
                migrateAdmins: false,
                reason: ''
            });
            fetchMigrationStatus();
        } catch (error) {
            toastError(error.response?.data?.message || 'Failed to submit migration request');
        }
    };

    // Filtering
    const filteredStudents = useMemo(() => {
        if (!searchQuery) return students;
        const q = searchQuery.toLowerCase();
        return students.filter(s =>
            s.email?.toLowerCase().includes(q) ||
            s.name?.toLowerCase().includes(q) ||
            s.usn?.toLowerCase().includes(q) ||
            s.course?.toLowerCase().includes(q) ||
            s.batch?.toLowerCase().includes(q) ||
            s.phoneNumber?.toLowerCase().includes(q) ||
            s.did?.toLowerCase().includes(q)
        );
    }, [students, searchQuery]);

    const filteredPendingRecords = useMemo(() => {
        if (!searchQuery) return pendingRecords;
        const q = searchQuery.toLowerCase();
        return pendingRecords.filter(r =>
            r.title?.toLowerCase().includes(q) ||
            r.usn?.toLowerCase().includes(q) ||
            r.studentId?.usn?.toLowerCase().includes(q) ||
            r.studentId?.email?.toLowerCase().includes(q) ||
            r.studentId?.name?.toLowerCase().includes(q)
        );
    }, [pendingRecords, searchQuery]);

    const filteredBranchRecords = useMemo(() => {
        if (!searchQuery) return branchRecords;
        const q = searchQuery.toLowerCase();
        return branchRecords.filter(r =>
            r.title?.toLowerCase().includes(q) ||
            r.usn?.toLowerCase().includes(q) ||
            r.studentId?.usn?.toLowerCase().includes(q) ||
            r.studentId?.email?.toLowerCase().includes(q) ||
            r.studentId?.name?.toLowerCase().includes(q)
        );
    }, [branchRecords, searchQuery]);

    if (loading) {
        return (
            <div>
                <Navbar />
                <div className="container" style={{ padding: '4rem 1.5rem' }}>
                    <div className="loading">Loading organisation administration portal...</div>
                </div>
            </div>
        );
    }

    return (
        <div>
            <Navbar />
            <div className="dashboard-container">
                {/* Header */}
                <div className="dashboard-header fade-in">
                    <div className="dashboard-title-group">
                        <h1>College Admin Portal</h1>
                        <p className="welcome-text">
                            Affiliated College: <strong>{user.organization?.name}</strong> ({user.organization?.code}) • VTU Network
                        </p>
                    </div>

                    <div className="header-actions">
                        <button
                            className="btn btn-primary"
                            onClick={() => handleOpenGenerateCert()}
                        >
                            <IconShieldCheck size={18} />
                            <span>Issue / Generate Certificate</span>
                        </button>
                        <button
                            className="btn btn-secondary"
                            onClick={handleOpenAddStudentModal}
                        >
                            <IconUsers size={18} />
                            <span>Add Student</span>
                        </button>
                    </div>
                </div>

                {/* Statistics Grid */}
                <div className="stats-grid fade-in">
                    <div className="stat-card">
                        <div className="stat-icon stat-icon-primary">
                            <IconUsers size={22} />
                        </div>
                        <div className="stat-content">
                            <h3>{students.length}</h3>
                            <p>Enrolled Students</p>
                        </div>
                    </div>

                    <div className="stat-card">
                        <div className="stat-icon stat-icon-warning">
                            <IconClock size={22} />
                        </div>
                        <div className="stat-content">
                            <h3>{studentRequests.length}</h3>
                            <p>Account Requests</p>
                        </div>
                    </div>

                    <div className="stat-card">
                        <div className="stat-icon stat-icon-info">
                            <IconFileText size={22} />
                        </div>
                        <div className="stat-content">
                            <h3>{pendingRecords.length}</h3>
                            <p>Quorum Reviews</p>
                        </div>
                    </div>

                    <div className="stat-card">
                        <div className="stat-icon stat-icon-success">
                            <IconShieldCheck size={22} />
                        </div>
                        <div className="stat-content">
                            <h3>{branchRecords.length}</h3>
                            <p>Issued Certificates</p>
                        </div>
                    </div>
                </div>

                {/* Navigation Tabs */}
                <div className="tabs">
                    <button
                        className={`tab ${activeTab === 'students' ? 'active' : ''}`}
                        onClick={() => { setActiveTab('students'); setSearchQuery(''); }}
                    >
                        <IconUsers size={18} />
                        <span>Students ({students.length})</span>
                    </button>

                    <button
                        className={`tab ${activeTab === 'requests' ? 'active' : ''}`}
                        onClick={() => { setActiveTab('requests'); setSearchQuery(''); }}
                    >
                        <span>Student Requests</span>
                        {studentRequests.length > 0 && (
                            <span className="tab-badge">{studentRequests.length}</span>
                        )}
                    </button>

                    <button
                        className={`tab ${activeTab === 'records' ? 'active' : ''}`}
                        onClick={() => { setActiveTab('records'); setSearchQuery(''); }}
                    >
                        <span>Pending Quorum Reviews</span>
                        {pendingRecords.length > 0 && (
                            <span className="tab-badge">{pendingRecords.length}</span>
                        )}
                    </button>

                    <button
                        className={`tab ${activeTab === 'certificates' ? 'active' : ''}`}
                        onClick={() => { setActiveTab('certificates'); setSearchQuery(''); }}
                    >
                        <IconShieldCheck size={18} />
                        <span>Issued Certificates ({branchRecords.length})</span>
                    </button>

                    <button
                        className={`tab ${activeTab === 'migrations' ? 'active' : ''}`}
                        onClick={() => { setActiveTab('migrations'); setSearchQuery(''); }}
                    >
                        <span>Incoming Student Transfers</span>
                        {migrationRequests.length > 0 && (
                            <span className="tab-badge">{migrationRequests.length}</span>
                        )}
                    </button>

                    <button
                        className={`tab ${activeTab === 'my-migration' ? 'active' : ''}`}
                        onClick={() => { setActiveTab('my-migration'); setSearchQuery(''); }}
                    >
                        <span>College Migration</span>
                    </button>
                </div>

                {/* TAB 1: STUDENTS MANAGEMENT */}
                {activeTab === 'students' && (
                    <div className="tab-content fade-in">
                        <div className="toolbar-section">
                            <div className="search-box">
                                <IconSearch size={18} className="text-muted" />
                                <input
                                    type="text"
                                    className="search-input"
                                    placeholder="Search student by name, USN, email, course..."
                                    value={searchQuery}
                                    onChange={(e) => setSearchQuery(e.target.value)}
                                />
                            </div>
                        </div>

                        {filteredStudents.length === 0 ? (
                            <div className="empty-state">
                                <div className="empty-state-icon">
                                    <IconUsers size={32} />
                                </div>
                                <h3>No Students Enrolled</h3>
                                <p>No active students found in this branch. Click "Add Student" above to enroll students directly.</p>
                                <button className="btn btn-primary" onClick={handleOpenAddStudentModal}>
                                    Enroll First Student
                                </button>
                            </div>
                        ) : (
                            <div className="records-grid" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(320px, 1fr))' }}>
                                {filteredStudents.map(student => {
                                    const studentName = getStudentName(student);
                                    return (
                                        <div key={student._id} className="card card-interactive" style={{ padding: '1.25rem', display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
                                            <div>
                                                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.75rem' }}>
                                                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                                                        <div style={{
                                                            width: '42px',
                                                            height: '42px',
                                                            borderRadius: '50%',
                                                            background: 'linear-gradient(135deg, rgba(99, 102, 241, 0.25) 0%, rgba(168, 85, 247, 0.25) 100%)',
                                                            border: '1px solid rgba(168, 85, 247, 0.3)',
                                                            display: 'flex',
                                                            alignItems: 'center',
                                                            justifyContent: 'center',
                                                            color: '#e0e7ff',
                                                            fontSize: '1.1rem',
                                                            fontWeight: 700,
                                                            flexShrink: 0
                                                        }}>
                                                            {(studentName[0] || 'S').toUpperCase()}
                                                        </div>
                                                        <div>
                                                            <h4 style={{ margin: 0, fontSize: '1rem', fontWeight: 600, color: '#f8fafc' }}>
                                                                {studentName}
                                                            </h4>
                                                            <div style={{ fontSize: '0.775rem', color: 'var(--color-primary-light)', marginTop: '0.15rem' }}>
                                                                ✉ {student.email}
                                                            </div>
                                                            <div style={{ fontSize: '0.75rem', color: 'var(--color-text-muted)', marginTop: '0.2rem', display: 'flex', flexWrap: 'wrap', gap: '0.5rem' }}>
                                                                {student.usn && <span style={{ color: '#38bdf8', fontWeight: 600 }}>🆔 USN: {student.usn}</span>}
                                                                {student.course && <span>🎓 {student.course}</span>}
                                                                {student.batch && <span>📅 Batch: {student.batch}</span>}
                                                                {student.phoneNumber && <span>📞 {student.phoneNumber}</span>}
                                                            </div>
                                                        </div>
                                                    </div>
                                                    <span className="badge badge-success">Active</span>
                                                </div>

                                            {/* Student DID Box */}
                                            <div style={{
                                                padding: '0.5rem 0.75rem',
                                                background: 'rgba(0,0,0,0.3)',
                                                borderRadius: 'var(--radius-sm)',
                                                display: 'flex',
                                                alignItems: 'center',
                                                justifyContent: 'space-between',
                                                fontFamily: 'var(--font-mono)',
                                                fontSize: '0.75rem',
                                                color: 'var(--color-text-secondary)',
                                                marginBottom: '0.85rem'
                                            }}>
                                                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', maxWidth: '210px' }}>
                                                    <IconFingerprint size={13} className="text-primary-light" />
                                                    DID: {student.did || `did:academic:${student._id}`}
                                                </span>
                                                <button
                                                    className="copy-icon-btn"
                                                    onClick={() => handleCopy(student.did || `did:academic:${student._id}`, 'Student DID copied')}
                                                    title="Copy Student DID"
                                                >
                                                    <IconCopy size={14} />
                                                </button>
                                            </div>
                                        </div>

                                        <div style={{ display: 'flex', gap: '0.5rem', borderTop: '1px solid rgba(255,255,255,0.06)', paddingTop: '0.75rem', flexWrap: 'wrap' }}>
                                            <button
                                                className="btn btn-primary btn-sm"
                                                onClick={() => handleOpenGenerateCert(student._id)}
                                                style={{ flex: 1 }}
                                            >
                                                <span>Issue Cert</span>
                                            </button>
                                            <button
                                                className="btn btn-secondary btn-sm"
                                                onClick={() => handleOpenEditStudent(student)}
                                            >
                                                <span>Edit</span>
                                            </button>
                                            <button
                                                className="btn btn-danger btn-sm"
                                                onClick={() => handleRemoveStudentPrompt(student)}
                                            >
                                                <IconX size={14} />
                                            </button>
                                        </div>
                                    </div>
                                );
                            })}
                            </div>
                        )}
                    </div>
                )}

                {/* TAB 2: STUDENT REGISTRATION REQUESTS */}
                {activeTab === 'requests' && (
                    <div className="tab-content fade-in">
                        {studentRequests.length === 0 ? (
                            <div className="empty-state">
                                <div className="empty-state-icon">
                                    <IconCheck size={32} />
                                </div>
                                <h3>No Pending Enrollment Requests</h3>
                                <p>All self-registered student accounts in this branch have been reviewed.</p>
                            </div>
                        ) : (
                            <div className="requests-list">
                                {studentRequests.map(request => (
                                    <div key={request._id} className="request-card">
                                        <div className="request-info">
                                            <h4>{getStudentName(request)}</h4>
                                            <div style={{ fontSize: '0.8rem', color: 'var(--color-primary-light)', marginTop: '0.15rem' }}>
                                                ✉ {request.email}
                                            </div>
                                            <div style={{ fontSize: '0.75rem', color: 'var(--color-text-muted)', marginTop: '0.2rem', display: 'flex', flexWrap: 'wrap', gap: '0.5rem' }}>
                                                {request.course && <span>🎓 {request.course}</span>}
                                                {request.phoneNumber && <span>📞 {request.phoneNumber}</span>}
                                                <span>Self-Registration: {new Date(request.createdAt).toLocaleDateString()}</span>
                                            </div>
                                        </div>
                                        <div className="request-actions">
                                            <button
                                                className="btn btn-success btn-sm"
                                                onClick={() => handleApproveStudent(request._id)}
                                            >
                                                <IconCheck size={16} />
                                                <span>Approve Student</span>
                                            </button>
                                            <button
                                                className="btn btn-danger btn-sm"
                                                onClick={() => handleRejectStudentPrompt(request._id, request.email)}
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

                {/* TAB 3: PENDING QUORUM RECORDS */}
                {activeTab === 'records' && (
                    <div className="tab-content fade-in">
                        <div className="toolbar-section">
                            <div className="search-box">
                                <IconSearch size={18} className="text-muted" />
                                <input
                                    type="text"
                                    className="search-input"
                                    placeholder="Search by title, student name, USN, or email..."
                                    value={searchQuery}
                                    onChange={(e) => setSearchQuery(e.target.value)}
                                />
                            </div>
                        </div>

                        {filteredPendingRecords.length === 0 ? (
                            <div className="empty-state">
                                <div className="empty-state-icon">
                                    <IconShieldCheck size={32} />
                                </div>
                                <h3>No Pending Quorum Reviews</h3>
                                <p>There are no academic certificates currently awaiting branch admin review.</p>
                            </div>
                        ) : (
                            <div className="requests-list">
                                {filteredPendingRecords.map(record => (
                                    <div key={record._id} className="record-card">
                                        <div className="record-header">
                                            <div>
                                                <h3>{record.title}</h3>
                                                <p style={{ margin: '0.2rem 0', color: 'var(--color-primary-light)', fontSize: '0.85rem' }}>
                                                    Student: <strong>{getStudentName(record.studentId)}</strong> {record.studentId?.email ? `(${record.studentId.email})` : ''}
                                                </p>
                                            </div>
                                            <span className="badge badge-warning">Awaiting Majority Quorum</span>
                                        </div>

                                        {record.description && (
                                            <p className="record-description">{record.description}</p>
                                        )}

                                        {/* SHA-256 Hash Display Bar */}
                                        <div style={{
                                            padding: '0.65rem 0.85rem',
                                            background: 'rgba(0,0,0,0.3)',
                                            borderRadius: 'var(--radius-md)',
                                            display: 'flex',
                                            alignItems: 'center',
                                            justifyContent: 'space-between',
                                            gap: '0.75rem',
                                            fontFamily: 'var(--font-mono)',
                                            fontSize: '0.775rem',
                                            margin: '0.5rem 0'
                                        }}>
                                            <span style={{ color: 'var(--color-text-secondary)', wordBreak: 'break-all' }}>
                                                SHA-256: <strong>{record.fileHash}</strong>
                                            </span>
                                            <div style={{ display: 'flex', gap: '0.35rem', flexShrink: 0 }}>
                                                <button
                                                    className="copy-icon-btn"
                                                    onClick={() => handleCopy(record.fileHash, 'SHA-256 hash copied')}
                                                    title="Copy Hash"
                                                >
                                                    <IconCopy size={14} />
                                                </button>
                                                <button
                                                    className="btn btn-outline btn-sm"
                                                    style={{ padding: '0.15rem 0.5rem', fontSize: '0.7rem' }}
                                                    onClick={() => { setSelectedHashRecord(record); setShowHashModal(true); }}
                                                >
                                                    Inspect Hash
                                                </button>
                                            </div>
                                        </div>

                                        <ApprovalProgress
                                            approvals={record.approvals}
                                            totalAdmins={record.totalAdmins}
                                            requiredApprovals={record.requiredApprovals}
                                        />

                                        <div className="record-actions" style={{ alignItems: 'center' }}>
                                            <a
                                                href={record.tempFilePath ? getPendingFileUrl(record.tempFilePath) : getRecordDocumentUrl(record)}
                                                target="_blank"
                                                rel="noopener noreferrer"
                                                className="btn btn-secondary btn-sm"
                                                title="Review uploaded student document"
                                            >
                                                <span>Review Document</span>
                                                <IconExternalLink size={14} />
                                            </a>

                                            <div style={{ marginLeft: 'auto', display: 'flex', gap: '0.5rem' }}>
                                                <button
                                                    className="btn btn-success btn-sm"
                                                    onClick={() => handleApproveRecordPrompt(record._id, record.title)}
                                                >
                                                    <IconCheck size={16} />
                                                    <span>Approve & Sign Quorum</span>
                                                </button>
                                                <button
                                                    className="btn btn-danger btn-sm"
                                                    onClick={() => handleRejectRecordPrompt(record._id, record.title)}
                                                >
                                                    <IconX size={16} />
                                                    <span>Reject</span>
                                                </button>
                                            </div>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        )}
                    </div>
                )}

                {/* TAB 4: ISSUED CERTIFICATES */}
                {activeTab === 'certificates' && (
                    <div className="tab-content fade-in">
                        <div className="toolbar-section">
                            <div className="search-box">
                                <IconSearch size={18} className="text-muted" />
                                <input
                                    type="text"
                                    className="search-input"
                                    placeholder="Search by title, student name, USN, or email..."
                                    value={searchQuery}
                                    onChange={(e) => setSearchQuery(e.target.value)}
                                />
                            </div>
                        </div>

                        {filteredBranchRecords.length === 0 ? (
                            <div className="empty-state">
                                <div className="empty-state-icon">
                                    <IconFileText size={32} />
                                </div>
                                <h3>No Issued Certificates</h3>
                                <p>No completed academic records found in this branch. Click "Issue / Generate Certificate" above to issue one for an enrolled student.</p>
                                <button className="btn btn-primary" onClick={() => handleOpenGenerateCert()}>
                                    Generate First Certificate
                                </button>
                            </div>
                        ) : (
                            <div className="records-grid">
                                {filteredBranchRecords.map(record => {
                                    const isRevoked = record.status === 'revoked';

                                    return (
                                        <div key={record._id} className="record-card">
                                            <div>
                                                <div className="record-header">
                                                    <h3>{record.title}</h3>
                                                    <span className={`badge ${isRevoked ? 'badge-danger' : 'badge-success'}`}>
                                                        {isRevoked ? '✕ REVOKED' : '✓ ON-CHAIN CERTIFIED'}
                                                    </span>
                                                </div>

                                                <p style={{ margin: '0.2rem 0', color: 'var(--color-primary-light)', fontSize: '0.85rem' }}>
                                                    Student: <strong>{getStudentName(record.studentId)}</strong> {record.studentId?.email ? `(${record.studentId.email})` : ''}
                                                </p>

                                                {/* SHA-256 Hash Pill */}
                                                <div style={{
                                                    padding: '0.5rem 0.75rem',
                                                    background: 'rgba(0,0,0,0.3)',
                                                    borderRadius: 'var(--radius-sm)',
                                                    display: 'flex',
                                                    alignItems: 'center',
                                                    justifyContent: 'space-between',
                                                    fontFamily: 'var(--font-mono)',
                                                    fontSize: '0.725rem',
                                                    margin: '0.65rem 0'
                                                }}>
                                                    <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', maxWidth: '240px' }}>
                                                        HASH: {record.fileHash}
                                                    </span>
                                                    <button
                                                        className="copy-icon-btn"
                                                        onClick={() => handleCopy(record.fileHash, 'SHA-256 hash copied')}
                                                        title="Copy SHA-256 Hash"
                                                    >
                                                        <IconCopy size={13} />
                                                    </button>
                                                </div>

                                                {record.revocationReason && (
                                                    <div className="alert alert-error" style={{ margin: '0.75rem 0', padding: '0.6rem 0.85rem' }}>
                                                        <span>Revocation Reason: {record.revocationReason}</span>
                                                    </div>
                                                )}
                                            </div>

                                            <div className="record-actions" style={{ marginTop: '1.25rem' }}>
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

                                                <button
                                                    className="btn btn-outline btn-sm"
                                                    onClick={() => { setSelectedHashRecord(record); setShowHashModal(true); }}
                                                >
                                                    Hash Details
                                                </button>

                                                {record.status === 'approved' && (
                                                    <button
                                                        className="btn btn-danger btn-sm"
                                                        onClick={() => handleRevokeRecordPrompt(record._id, record.title)}
                                                    >
                                                        Revoke
                                                    </button>
                                                )}
                                            </div>
                                        </div>
                                    );
                                })}
                            </div>
                        )}
                    </div>
                )}

                {/* TAB 5: MIGRATION REQUESTS */}
                {activeTab === 'migrations' && (
                    <div className="tab-content fade-in">
                        {migrationRequests.length === 0 ? (
                            <div className="empty-state">
                                <div className="empty-state-icon">
                                    <IconBuilding size={32} />
                                </div>
                                <h3>No Incoming Student Transfers</h3>
                                <p>There are no students requesting transfer into your college right now.</p>
                            </div>
                        ) : (
                            <div className="requests-list">
                                {migrationRequests.map(request => (
                                    <div key={request._id} className="record-card">
                                        <div className="record-header">
                                            <div>
                                                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                                                    <h3 style={{ margin: 0 }}>Student: {getStudentName(request.userId)}</h3>
                                                    <span className="badge badge-primary" style={{ fontSize: '0.72rem' }}>
                                                        {request.transferCategory === 'higher_studies' ? '🎓 Higher Studies / Completed Degree' : '🔄 Mid-Degree Transfer'}
                                                    </span>
                                                </div>
                                                {request.userId?.email && (
                                                    <p style={{ color: 'var(--color-primary-light)', fontSize: '0.8rem', margin: '0.2rem 0' }}>
                                                        ✉ {request.userId.email} {request.userId?.usn ? `• Current USN: ${request.userId.usn}` : ''}
                                                    </p>
                                                )}
                                                <p style={{ color: 'var(--color-text-secondary)', fontSize: '0.85rem', margin: '0.15rem 0' }}>
                                                    From College: <strong>{request.sourceOrganizationId?.name} ({request.sourceOrganizationId?.code})</strong>
                                                </p>
                                                {(request.newDepartment || request.newUsn) && (
                                                    <p style={{ color: '#38bdf8', fontSize: '0.8rem', margin: '0.15rem 0' }}>
                                                        {request.newDepartment ? `Target Dept: ${request.newDepartment}` : ''} {request.newUsn ? `• Requested USN: ${request.newUsn}` : ''}
                                                    </p>
                                                )}
                                                <p style={{ color: 'var(--color-text-muted)', fontSize: '0.825rem' }}>
                                                    Reason: "{request.reason}"
                                                </p>
                                            </div>
                                            <span className="badge badge-warning">Awaiting College Approval</span>
                                        </div>

                                        <ApprovalProgress
                                            approvals={request.approvals}
                                            totalAdmins={request.totalAdmins}
                                            requiredApprovals={request.requiredApprovals}
                                        />

                                        <div className="record-actions" style={{ justifyContent: 'flex-end' }}>
                                            <button
                                                className="btn btn-success btn-sm"
                                                onClick={() => handleApproveMigration(request._id)}
                                            >
                                                <IconCheck size={16} />
                                                <span>Approve &amp; Accept Student Data</span>
                                            </button>
                                            <button
                                                className="btn btn-danger btn-sm"
                                                onClick={() => handleRejectMigrationPrompt(request._id, request.userId?.email)}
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

                {/* TAB 6: COLLEGE MIGRATION */}
                {activeTab === 'my-migration' && (
                    <div className="tab-content fade-in">
                        {migrationStatus ? (
                            <MigrationStatus migration={migrationStatus} userType="org_admin" />
                        ) : (
                            <div className="empty-state">
                                <div className="empty-state-icon">
                                    <IconBuilding size={32} />
                                </div>
                                <h3>No College Migration In Progress</h3>
                                <p>If your college is merging with another VTU college or closing, submit a Whole-College Data Migration request for VTU Super Admin approval.</p>
                                <button
                                    className="btn btn-secondary"
                                    onClick={() => setShowMigrationForm(true)}
                                >
                                    Request College / Admin Migration
                                </button>
                            </div>
                        )}
                    </div>
                )}
            </div>

            {/* MODAL: ADD STUDENT */}
            {showAddStudentModal && (
                <div className="modal-overlay" onClick={() => setShowAddStudentModal(false)}>
                    <div className="modal-content card" onClick={(e) => e.stopPropagation()} style={{ maxWidth: '560px' }}>
                        <div className="modal-header">
                            <h2>Enroll New Student in Branch</h2>
                            <button className="modal-close" onClick={() => setShowAddStudentModal(false)}>✕</button>
                        </div>
                        <form onSubmit={handleAddStudentSubmit}>
                            <div className="input-group">
                                <label className="input-label">Student Full Name *</label>
                                <input
                                    type="text"
                                    className="input-field"
                                    placeholder="e.g. John Doe"
                                    value={newStudentData.name}
                                    onChange={(e) => setNewStudentData({ ...newStudentData, name: e.target.value })}
                                    required
                                    autoFocus
                                />
                            </div>

                            <div className="input-group">
                                <label className="input-label">Student Email *</label>
                                <input
                                    type="email"
                                    className="input-field"
                                    placeholder="student@university.edu"
                                    value={newStudentData.email}
                                    onChange={(e) => setNewStudentData({ ...newStudentData, email: e.target.value })}
                                    required
                                />
                            </div>

                            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '0.75rem' }}>
                                <div className="input-group">
                                    <label className="input-label">University Seat No (USN / Roll No)</label>
                                    <input
                                        type="text"
                                        className="input-field"
                                        placeholder="e.g. 1BM25CS002 (auto if blank)"
                                        value={newStudentData.usn}
                                        onChange={(e) => setNewStudentData({ ...newStudentData, usn: e.target.value.toUpperCase() })}
                                    />
                                </div>

                                <div className="input-group">
                                    <label className="input-label">Batch (e.g. 2022-2026) *</label>
                                    <input
                                        type="text"
                                        className="input-field"
                                        placeholder="e.g. 2022-2026"
                                        value={newStudentData.batch}
                                        onChange={(e) => setNewStudentData({ ...newStudentData, batch: e.target.value })}
                                        required
                                    />
                                </div>
                            </div>

                            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '0.75rem' }}>
                                <div className="input-group">
                                    <label className="input-label">Course / Program *</label>
                                    <input
                                        type="text"
                                        className="input-field"
                                        placeholder="e.g. B.Tech Computer Science"
                                        value={newStudentData.course}
                                        onChange={(e) => setNewStudentData({ ...newStudentData, course: e.target.value })}
                                        required
                                    />
                                </div>

                                <div className="input-group">
                                    <label className="input-label">Phone Number *</label>
                                    <input
                                        type="tel"
                                        className="input-field"
                                        placeholder="e.g. +91 9876543210"
                                        value={newStudentData.phoneNumber}
                                        onChange={(e) => setNewStudentData({ ...newStudentData, phoneNumber: e.target.value })}
                                        required
                                    />
                                </div>
                            </div>

                            <div className="input-group">
                                <label className="input-label">Initial Password * (Default: Student@123)</label>
                                <input
                                    type="text"
                                    className="input-field"
                                    placeholder="Student@123"
                                    value={newStudentData.password}
                                    onChange={(e) => setNewStudentData({ ...newStudentData, password: e.target.value })}
                                    required
                                />
                                <span style={{ fontSize: '0.75rem', color: 'var(--color-text-muted)', marginTop: '0.35rem' }}>
                                    Password must have 8+ characters, 1 uppercase, 1 number, 1 special symbol.
                                </span>
                            </div>

                            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem', marginTop: '1.5rem' }}>
                                <button type="button" className="btn btn-secondary" onClick={() => setShowAddStudentModal(false)}>
                                    Cancel
                                </button>
                                <button type="submit" className="btn btn-primary">
                                    Enroll Student
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            {/* MODAL: EDIT STUDENT */}
            {showEditStudentModal && (
                <div className="modal-overlay" onClick={() => setShowEditStudentModal(false)}>
                    <div className="modal-content card" onClick={(e) => e.stopPropagation()} style={{ maxWidth: '560px' }}>
                        <div className="modal-header">
                            <h2>Edit Student Profile</h2>
                            <button className="modal-close" onClick={() => setShowEditStudentModal(false)}>✕</button>
                        </div>
                        <form onSubmit={handleEditStudentSubmit}>
                            <div className="input-group">
                                <label className="input-label">Student Full Name</label>
                                <input
                                    type="text"
                                    className="input-field"
                                    placeholder="e.g. John Doe"
                                    value={editStudentData.name}
                                    onChange={(e) => setEditStudentData({ ...editStudentData, name: e.target.value })}
                                />
                            </div>

                            <div className="input-group">
                                <label className="input-label">Student Email Address</label>
                                <input
                                    type="email"
                                    className="input-field"
                                    value={editStudentData.email}
                                    onChange={(e) => setEditStudentData({ ...editStudentData, email: e.target.value })}
                                    required
                                />
                            </div>

                            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '0.75rem' }}>
                                <div className="input-group">
                                    <label className="input-label">University Seat No (USN / Roll No)</label>
                                    <input
                                        type="text"
                                        className="input-field"
                                        placeholder="e.g. 1BM25CS001"
                                        value={editStudentData.usn}
                                        onChange={(e) => setEditStudentData({ ...editStudentData, usn: e.target.value.toUpperCase() })}
                                    />
                                </div>

                                <div className="input-group">
                                    <label className="input-label">Batch (e.g. 2022-2026)</label>
                                    <input
                                        type="text"
                                        className="input-field"
                                        placeholder="e.g. 2022-2026"
                                        value={editStudentData.batch}
                                        onChange={(e) => setEditStudentData({ ...editStudentData, batch: e.target.value })}
                                    />
                                </div>
                            </div>

                            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '0.75rem' }}>
                                <div className="input-group">
                                    <label className="input-label">Course / Program</label>
                                    <input
                                        type="text"
                                        className="input-field"
                                        placeholder="e.g. B.Tech Computer Science"
                                        value={editStudentData.course}
                                        onChange={(e) => setEditStudentData({ ...editStudentData, course: e.target.value })}
                                    />
                                </div>

                                <div className="input-group">
                                    <label className="input-label">Phone Number</label>
                                    <input
                                        type="tel"
                                        className="input-field"
                                        placeholder="e.g. +91 9876543210"
                                        value={editStudentData.phoneNumber}
                                        onChange={(e) => setEditStudentData({ ...editStudentData, phoneNumber: e.target.value })}
                                    />
                                </div>
                            </div>

                            <div className="input-group">
                                <label className="input-label">Reset Password (Leave blank to keep existing)</label>
                                <input
                                    type="password"
                                    className="input-field"
                                    placeholder="Enter new password (optional)"
                                    value={editStudentData.password}
                                    onChange={(e) => setEditStudentData({ ...editStudentData, password: e.target.value })}
                                />
                            </div>

                            <div className="input-group">
                                <label className="input-label">Account Active Status</label>
                                <select
                                    className="input-field"
                                    value={editStudentData.isApproved ? 'true' : 'false'}
                                    onChange={(e) => setEditStudentData({ ...editStudentData, isApproved: e.target.value === 'true' })}
                                >
                                    <option value="true">Active & Approved</option>
                                    <option value="false">Suspended / Pending</option>
                                </select>
                            </div>

                            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem', marginTop: '1.5rem' }}>
                                <button type="button" className="btn btn-secondary" onClick={() => setShowEditStudentModal(false)}>
                                    Cancel
                                </button>
                                <button type="submit" className="btn btn-primary">
                                    Save Changes
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            {/* MODAL: GENERATE / ISSUE CERTIFICATE */}
            {showGenerateCertModal && (
                <div className="modal-overlay" onClick={() => setShowGenerateCertModal(false)}>
                    <div className="modal-content card" onClick={(e) => e.stopPropagation()} style={{ maxWidth: '680px' }}>
                        <div className="modal-header">
                            <div>
                                <h2 style={{ margin: 0 }}>Issue Official Academic Credential</h2>
                                <p style={{ margin: '0.2rem 0 0', fontSize: '0.8rem', color: 'var(--color-primary-light)' }}>
                                    ZKBAR-V Compliant • ERC-5192 Soulbound Token • Ethereum Ledger
                                </p>
                            </div>
                            <button className="modal-close" onClick={() => setShowGenerateCertModal(false)}>✕</button>
                        </div>
                        <form onSubmit={handleGenerateCertSubmit}>
                            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: '0.75rem' }}>
                                <div className="input-group">
                                    <label className="input-label">Select Student *</label>
                                    <select
                                        className="input-field"
                                        value={certForm.studentId}
                                        onChange={(e) => {
                                            const selectedId = e.target.value;
                                            const selectedStudent = students.find(s => s._id === selectedId);
                                            setCertForm(prev => ({
                                                ...prev,
                                                studentId: selectedId,
                                                usn: selectedStudent?.usn || prev.usn,
                                                convocationBatch: selectedStudent?.batch || prev.convocationBatch,
                                                title: selectedStudent?.course ? `Bachelor of Engineering in ${selectedStudent.course}` : prev.title
                                            }));
                                        }}
                                        required
                                    >
                                        <option value="">-- Choose student from this branch --</option>
                                        {students.map(s => (
                                            <option key={s._id} value={s._id}>
                                                {getStudentName(s)} {s.usn ? `[${s.usn}]` : ''} ({s.email})
                                            </option>
                                        ))}
                                    </select>
                                </div>

                                <div className="input-group">
                                    <label className="input-label">Credential Type *</label>
                                    <select
                                        className="input-field"
                                        value={certForm.credentialType}
                                        onChange={(e) => setCertForm({ ...certForm, credentialType: e.target.value })}
                                        required
                                    >
                                        <option value="degree">🎓 Official Degree Certificate</option>
                                        <option value="transcript">📊 Official Academic Transcript / Grade Card</option>
                                        <option value="provisional">⏳ Provisional Degree Certificate (PDC)</option>
                                        <option value="extracurricular">🏆 Co-Curricular &amp; Honors Achievement</option>
                                    </select>
                                </div>
                            </div>

                            <div style={{ display: 'grid', gridTemplateColumns: '1fr 2fr', gap: '0.75rem' }}>
                                <div className="input-group">
                                    <label className="input-label">University Seat No (USN) *</label>
                                    <input
                                        type="text"
                                        className="input-field"
                                        placeholder="e.g. 1BM25CS001"
                                        value={certForm.usn}
                                        onChange={(e) => setCertForm({ ...certForm, usn: e.target.value.toUpperCase() })}
                                        required
                                    />
                                </div>

                                <div className="input-group">
                                    <label className="input-label">Degree / Credential Program Title *</label>
                                    <input
                                        type="text"
                                        className="input-field"
                                        placeholder="e.g. Bachelor of Engineering in Computer Science"
                                        value={certForm.title}
                                        onChange={(e) => setCertForm({ ...certForm, title: e.target.value })}
                                        required
                                    />
                                </div>
                            </div>

                            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '0.75rem' }}>
                                <div className="input-group">
                                    <label className="input-label">Cumulative CGPA (out of 10.0)</label>
                                    <input
                                        type="text"
                                        className="input-field"
                                        placeholder="e.g. 9.18"
                                        value={certForm.cgpa}
                                        onChange={(e) => setCertForm({ ...certForm, cgpa: e.target.value })}
                                    />
                                </div>

                                <div className="input-group">
                                    <label className="input-label">Classification / Honors</label>
                                    <select
                                        className="input-field"
                                        value={certForm.gradeClass}
                                        onChange={(e) => setCertForm({ ...certForm, gradeClass: e.target.value })}
                                    >
                                        <option value="First Class with Distinction">First Class with Distinction</option>
                                        <option value="First Class">First Class</option>
                                        <option value="Second Class">Second Class</option>
                                        <option value="Pass / Certified">Pass / Completed</option>
                                    </select>
                                </div>

                                <div className="input-group">
                                    <label className="input-label">Graduating Batch</label>
                                    <input
                                        type="text"
                                        className="input-field"
                                        placeholder="e.g. 2026"
                                        value={certForm.convocationBatch}
                                        onChange={(e) => setCertForm({ ...certForm, convocationBatch: e.target.value })}
                                    />
                                </div>
                            </div>

                            <div className="input-group">
                                <label className="input-label">Description / Conferred Remarks (Optional)</label>
                                <textarea
                                    className="input-field"
                                    rows="2"
                                    placeholder="e.g. Conferred upon fulfilling all curriculum, examinations, and project requirements..."
                                    value={certForm.description}
                                    onChange={(e) => setCertForm({ ...certForm, description: e.target.value })}
                                />
                            </div>

                            <div className="input-group">
                                <label className="input-label">Certificate Document Source</label>
                                <div style={{
                                    border: '1px dashed var(--glass-border)',
                                    borderRadius: 'var(--radius-md)',
                                    padding: '1rem',
                                    background: 'rgba(255, 255, 255, 0.02)'
                                }}>
                                    <input
                                        type="file"
                                        onChange={(e) => setCertForm({ ...certForm, file: e.target.files?.[0] || null })}
                                        accept=".pdf,.png,.jpg,.jpeg,.doc,.docx"
                                        id="adminCertUpload"
                                        style={{ display: 'none' }}
                                    />
                                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                                        <div>
                                            <p style={{ margin: 0, fontSize: '0.85rem', color: 'var(--color-text-primary)' }}>
                                                {certForm.file ? certForm.file.name : 'Auto-Generate Official University Degree (Recommended)'}
                                            </p>
                                            <span style={{ fontSize: '0.75rem', color: 'var(--color-text-muted)' }}>
                                                Leave empty to generate an authentic SVG diploma with university seal, USN, CGPA, and Ethereum hash.
                                            </span>
                                        </div>
                                        <button
                                            type="button"
                                            className="btn btn-secondary btn-sm"
                                            onClick={() => document.getElementById('adminCertUpload').click()}
                                        >
                                            <IconUpload size={14} />
                                            <span>{certForm.file ? 'Change File' : 'Upload External PDF'}</span>
                                        </button>
                                    </div>
                                </div>
                            </div>

                            <div style={{
                                padding: '0.75rem 1rem',
                                background: 'rgba(99, 102, 241, 0.08)',
                                border: '1px solid rgba(99, 102, 241, 0.25)',
                                borderRadius: 'var(--radius-md)',
                                fontSize: '0.8rem',
                                color: '#c7d2fe'
                            }}>
                                🔒 <strong>Soulbound Token (ERC-5192) &amp; Quorum Protection:</strong> Credential is locked to the student's DID and cannot be transferred. Minted only upon branch admin quorum consensus.
                            </div>

                            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem', marginTop: '1.5rem' }}>
                                <button type="button" className="btn btn-secondary" onClick={() => setShowGenerateCertModal(false)} disabled={generatingCert}>
                                    Cancel
                                </button>
                                <button type="submit" className="btn btn-primary" disabled={generatingCert}>
                                    {generatingCert ? 'Generating & Signing...' : 'Issue Academic Credential'}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            {/* MODAL: SHA-256 HASH & GOVERNANCE INSPECTION */}
            {showHashModal && selectedHashRecord && (
                <div className="modal-overlay" onClick={() => setShowHashModal(false)}>
                    <div className="modal-content card" onClick={(e) => e.stopPropagation()} style={{ maxWidth: '620px' }}>
                        <div className="modal-header">
                            <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
                                <IconShieldCheck size={22} className="text-primary-light" />
                                <h3>Cryptographic SHA-256 Verification & Governance</h3>
                            </div>
                            <button className="modal-close" onClick={() => setShowHashModal(false)}>✕</button>
                        </div>

                        <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
                            <div style={{ padding: '1rem', background: 'rgba(99, 102, 241, 0.06)', borderRadius: 'var(--radius-md)', border: '1px solid rgba(99, 102, 241, 0.2)' }}>
                                <span style={{ fontSize: '0.75rem', textTransform: 'uppercase', color: 'var(--color-text-muted)', fontWeight: 600 }}>
                                    SHA-256 File Digest (64 Hex Characters)
                                </span>
                                <div style={{
                                    display: 'flex',
                                    alignItems: 'center',
                                    justifyContent: 'space-between',
                                    gap: '0.5rem',
                                    marginTop: '0.4rem',
                                    background: 'rgba(0,0,0,0.35)',
                                    padding: '0.6rem 0.85rem',
                                    borderRadius: 'var(--radius-md)',
                                    fontFamily: 'var(--font-mono)',
                                    fontSize: '0.85rem',
                                    color: 'var(--color-primary-light)',
                                    wordBreak: 'break-all'
                                }}>
                                    <span>{selectedHashRecord.fileHash}</span>
                                    <button
                                        className="copy-icon-btn"
                                        onClick={() => handleCopy(selectedHashRecord.fileHash, 'SHA-256 hash copied')}
                                        title="Copy Hash"
                                    >
                                        <IconCopy size={16} />
                                    </button>
                                </div>
                            </div>

                            {/* Dual Layer Verification Explanation */}
                            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem', fontSize: '0.85rem', lineHeight: 1.5, color: 'var(--color-text-secondary)' }}>
                                <h4 style={{ margin: 0, color: 'var(--color-text-primary)' }}>Why Manual Quorum Approval + SHA-256 Hashing?</h4>
                                <div style={{ display: 'flex', gap: '0.75rem' }}>
                                    <div style={{ color: 'var(--color-success-light)', fontWeight: 'bold' }}>1.</div>
                                    <div>
                                        <strong>SHA-256 Cryptographic Hash:</strong> Validates <em>content integrity & immutability</em>. If even one character, signature pixel, or grade in the document is altered, the SHA-256 hash completely changes, invalidating any forged document.
                                    </div>
                                </div>
                                <div style={{ display: 'flex', gap: '0.75rem' }}>
                                    <div style={{ color: 'var(--color-primary-light)', fontWeight: 'bold' }}>2.</div>
                                    <div>
                                        <strong>Admin Quorum Governance:</strong> Validates <em>institutional authority</em>. Anyone can generate a SHA-256 hash for any arbitrary file, but only authorized branch administrators have the authority to confirm that the student legitimately earned the credential and approve it to be recorded onto the Ethereum blockchain.
                                    </div>
                                </div>
                            </div>

                            <button className="btn btn-secondary btn-block" onClick={() => setShowHashModal(false)}>
                                Close Inspector
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* Action Dialog */}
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

            {/* College Migration Request Form Modal */}
            {showMigrationForm && (
                <div className="modal-overlay" onClick={() => setShowMigrationForm(false)}>
                    <div className="modal-content card" onClick={(e) => e.stopPropagation()} style={{ maxWidth: '560px' }}>
                        <div className="modal-header">
                            <h2>College-to-College Migration Request</h2>
                            <button className="modal-close" onClick={() => setShowMigrationForm(false)}>✕</button>
                        </div>
                        <form onSubmit={handleMigrationSubmit}>
                            <div className="input-group">
                                <label className="input-label">Migration Scope *</label>
                                <select
                                    className="input-field"
                                    value={migrationFormData.migrationType}
                                    onChange={(e) => setMigrationFormData({ ...migrationFormData, migrationType: e.target.value })}
                                    required
                                >
                                    <option value="college_merger">🏛️ Whole-College Merger / Closure (Shift All Students &amp; Records)</option>
                                    <option value="org_admin">👤 Individual Admin Relocation (Move Only Me)</option>
                                </select>
                            </div>

                            <div className="input-group">
                                <label className="input-label">Destination VTU-Approved College *</label>
                                <select
                                    className="input-field"
                                    value={migrationFormData.destinationOrganizationId}
                                    onChange={(e) => setMigrationFormData({
                                        ...migrationFormData,
                                        destinationOrganizationId: e.target.value
                                    })}
                                    required
                                >
                                    <option value="">-- Select target college --</option>
                                    {organizations
                                        .filter(org => org._id !== user.organization?._id && org._id !== user.organization?.id)
                                        .map(org => (
                                            <option key={org._id} value={org._id}>
                                                {org.name} ({org.code})
                                            </option>
                                        ))}
                                </select>
                            </div>

                            {migrationFormData.migrationType === 'college_merger' && (
                                <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.85rem', marginBottom: '1rem', cursor: 'pointer' }}>
                                    <input
                                        type="checkbox"
                                        checked={migrationFormData.migrateAdmins}
                                        onChange={(e) => setMigrationFormData({ ...migrationFormData, migrateAdmins: e.target.checked })}
                                    />
                                    <span>Also transfer current college admins into the destination college</span>
                                </label>
                            )}

                            <div className="input-group">
                                <label className="input-label">Reason / VTU Merger Resolution Details *</label>
                                <textarea
                                    className="input-field"
                                    rows="3"
                                    value={migrationFormData.reason}
                                    onChange={(e) => setMigrationFormData({
                                        ...migrationFormData,
                                        reason: e.target.value
                                    })}
                                    required
                                    placeholder="Explain institutional merger, college closure, or transfer details for VTU review..."
                                />
                            </div>

                            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem', marginTop: '1.5rem' }}>
                                <button type="button" className="btn btn-secondary" onClick={() => setShowMigrationForm(false)}>
                                    Cancel
                                </button>
                                <button type="submit" className="btn btn-primary">
                                    Submit Request to VTU (Super Admin)
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}
        </div>
    );
};

export default OrgAdminDashboard;
