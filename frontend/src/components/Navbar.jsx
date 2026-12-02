import React, { useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { useNavigate, Link } from 'react-router-dom';
import { IconShieldCheck, IconLogout, IconUser, IconExternalLink } from './Icons';
import ProfileModal from './ProfileModal';
import './Navbar.css';

const Navbar = () => {
    const { user, logout } = useAuth();
    const navigate = useNavigate();
    const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
    const [profileOpen, setProfileOpen] = useState(false);

    const handleLogout = async () => {
        await logout();
        navigate('/login');
    };

    const getRoleBadge = (role) => {
        switch (role) {
            case 'super_admin':
                return { label: 'VTU Authority', className: 'role-badge-super' };
            case 'org_admin':
                return { label: 'College Admin', className: 'role-badge-org' };
            case 'student':
                return { label: 'Student', className: 'role-badge-student' };
            default:
                return { label: role || 'User', className: 'badge-primary' };
        }
    };

    const roleInfo = getRoleBadge(user?.role);

    const getDashboardPath = () => {
        if (!user) return '/login';
        if (user.role === 'super_admin') return '/super-admin';
        if (user.role === 'org_admin') return '/org-admin';
        return '/student';
    };

    return (
        <>
            <nav className="navbar">
            <div className="navbar-container">
                <div className="navbar-left">
                    <Link to={getDashboardPath()} className="navbar-brand">
                        <div className="brand-logo-icon">
                            <IconShieldCheck size={24} />
                        </div>
                        <div className="brand-text">
                            <span className="brand-title">VeriChain</span>
                            <span className="brand-subtitle">VTU Credential Ledger</span>
                        </div>
                    </Link>

                    <div className="network-status-chip">
                        <span className="status-dot"></span>
                        <span className="network-label">Ganache Node</span>
                    </div>
                </div>

                <div className="navbar-right">
                    {user?.role === 'student' && (
                        <Link
                            to="/verify"
                            className="nav-action-link"
                            title="Verify any certificate on blockchain"
                        >
                            <span>Public Verifier</span>
                            <IconExternalLink size={14} />
                        </Link>
                    )}

                    {user && (
                        <div className="user-profile-section">
                            <button
                                type="button"
                                className="user-avatar-pill"
                                onClick={() => setProfileOpen(true)}
                                title="Click to edit your profile details"
                            >
                                <div className="user-avatar-circle">
                                    <IconUser size={16} />
                                </div>
                                <div className="user-text-info">
                                    <span className="user-email-display" title={user.email}>
                                        {user.name || user.email}
                                    </span>
                                    <span className={`role-badge ${roleInfo.className}`}>
                                        {roleInfo.label} • Edit
                                    </span>
                                </div>
                            </button>

                            <button
                                className="btn btn-secondary btn-sm logout-btn"
                                onClick={handleLogout}
                                title="Sign out"
                            >
                                <IconLogout size={16} />
                                <span className="logout-text">Logout</span>
                            </button>
                        </div>
                    )}

                    <button
                        className="mobile-toggle-btn"
                        onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
                        aria-label="Toggle navigation"
                    >
                        {mobileMenuOpen ? '✕' : '☰'}
                    </button>
                </div>
            </div>

            {/* Mobile menu dropdown */}
            {mobileMenuOpen && (
                <div className="navbar-mobile-drawer fade-in">
                    <div className="mobile-user-details">
                        <span className="user-email-display">{user?.name || user?.email}</span>
                        <span className={`role-badge ${roleInfo.className}`}>
                            {roleInfo.label}
                        </span>
                    </div>
                    {user?.role === 'student' && (
                        <Link
                            to="/verify"
                            className="mobile-link"
                            onClick={() => setMobileMenuOpen(false)}
                        >
                            🔍 Public Verifier
                        </Link>
                    )}
                    {user && (
                        <button
                            type="button"
                            className="btn btn-outline btn-block btn-sm"
                            onClick={() => {
                                setMobileMenuOpen(false);
                                setProfileOpen(true);
                            }}
                        >
                            <IconUser size={16} />
                            Edit Profile
                        </button>
                    )}
                    <button
                        className="btn btn-danger btn-block btn-sm"
                        onClick={() => {
                            setMobileMenuOpen(false);
                            handleLogout();
                        }}
                    >
                        <IconLogout size={16} />
                        Logout
                    </button>
                </div>
            )}
            </nav>

            <ProfileModal isOpen={profileOpen} onClose={() => setProfileOpen(false)} />
        </>
    );
};

export default Navbar;
