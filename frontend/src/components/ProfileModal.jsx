import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import api from '../utils/api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import {
    IconUser,
    IconBuilding,
    IconShieldCheck,
    IconCopy,
    IconEye,
    IconEyeOff,
    IconFingerprint
} from './Icons';

const ProfileModal = ({ isOpen, onClose }) => {
    const { user, updateUser } = useAuth();
    const { success, error: toastError } = useToast();
    const [loading, setLoading] = useState(false);
    const [saving, setSaving] = useState(false);
    const [showPasswordFields, setShowPasswordFields] = useState(false);
    const [showCurrentPw, setShowCurrentPw] = useState(false);
    const [showNewPw, setShowNewPw] = useState(false);

    const [profileMeta, setProfileMeta] = useState({
        role: user?.role || 'student',
        organization: user?.organization || null,
        usn: user?.usn || '',
        did: user?.did || ''
    });

    const [formData, setFormData] = useState({
        name: user?.name || '',
        email: user?.email || '',
        phoneNumber: user?.phoneNumber || '',
        department: user?.department || '',
        course: user?.course || '',
        batch: user?.batch || '',
        currentPassword: '',
        newPassword: ''
    });

    useEffect(() => {
        if (!isOpen) return;

        let cancelled = false;
        const loadProfile = async () => {
            setLoading(true);
            setShowPasswordFields(false);
            setShowCurrentPw(false);
            setShowNewPw(false);
            try {
                const response = await api.get('/auth/profile');
                if (cancelled) return;
                const data = response.data.data;
                setProfileMeta({
                    role: data.role,
                    organization: data.organization,
                    usn: data.usn || '',
                    did: data.did || ''
                });
                setFormData({
                    name: data.name || '',
                    email: data.email || '',
                    phoneNumber: data.phoneNumber || '',
                    department: data.department || '',
                    course: data.course || '',
                    batch: data.batch || '',
                    currentPassword: '',
                    newPassword: ''
                });
            } catch (err) {
                if (!cancelled) {
                    toastError(err.response?.data?.message || 'Unable to load profile details');
                }
            } finally {
                if (!cancelled) {
                    setLoading(false);
                }
            }
        };

        loadProfile();
        return () => {
            cancelled = true;
        };
    }, [isOpen, toastError]);

    if (!isOpen) return null;

    const getRoleBadgeMeta = (role) => {
        if (role === 'super_admin') {
            return {
                label: 'VTU Authority',
                color: '#fbbf24',
                bg: 'rgba(245, 158, 11, 0.14)',
                border: 'rgba(245, 158, 11, 0.32)'
            };
        }
        if (role === 'org_admin') {
            return {
                label: 'College Admin',
                color: '#a5b4fc',
                bg: 'rgba(99, 102, 241, 0.14)',
                border: 'rgba(99, 102, 241, 0.32)'
            };
        }
        return {
            label: 'Student',
            color: '#34d399',
            bg: 'rgba(16, 185, 129, 0.14)',
            border: 'rgba(16, 185, 129, 0.32)'
        };
    };

    const getInitials = (name, email) => {
        const source = (name || email || 'U').trim();
        const parts = source.split(/\s+/).filter(Boolean);
        if (parts.length >= 2) {
            return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
        }
        return source.slice(0, 2).toUpperCase();
    };

    const handleChange = (field) => (e) => {
        const value = e.target.value;
        setFormData((prev) => ({ ...prev, [field]: value }));
    };

    const handleCopy = (text, label) => {
        navigator.clipboard.writeText(text);
        success(label);
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        if (!formData.name.trim()) {
            toastError('Full name is required.');
            return;
        }
        if (!formData.email.trim()) {
            toastError('Email address is required.');
            return;
        }
        if (showPasswordFields && formData.newPassword && !formData.currentPassword) {
            toastError('Please enter your current password to set a new password.');
            return;
        }

        setSaving(true);
        try {
            const payload = {
                name: formData.name.trim(),
                email: formData.email.trim(),
                phoneNumber: formData.phoneNumber.trim(),
                department: formData.department.trim()
            };

            if (profileMeta.role === 'student') {
                payload.course = formData.course.trim();
                payload.batch = formData.batch.trim();
            }

            if (showPasswordFields && formData.newPassword) {
                payload.currentPassword = formData.currentPassword;
                payload.newPassword = formData.newPassword;
            }

            const response = await api.put('/auth/profile', payload);
            updateUser(response.data.data);
            success('Profile updated successfully!');
            onClose();
        } catch (err) {
            toastError(err.response?.data?.message || 'Failed to update profile');
        } finally {
            setSaving(false);
        }
    };

    const roleMeta = getRoleBadgeMeta(profileMeta.role);
    const initials = getInitials(formData.name, formData.email);

    return createPortal(
        <div className="modal-overlay" onClick={onClose}>
            <div
                className="modal-content card"
                onClick={(e) => e.stopPropagation()}
                style={{
                    maxWidth: '580px',
                    padding: '1.5rem 1.65rem',
                    borderRadius: 'var(--radius-xl)',
                    border: '1px solid rgba(148, 163, 184, 0.22)'
                }}
            >
                <div className="modal-header" style={{ marginBottom: '1.15rem', paddingBottom: '0.85rem' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
                        <div style={{
                            width: '34px',
                            height: '34px',
                            borderRadius: 'var(--radius-md)',
                            background: 'rgba(99, 102, 241, 0.14)',
                            border: '1px solid rgba(99, 102, 241, 0.3)',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            color: 'var(--color-primary-light)'
                        }}>
                            <IconUser size={18} />
                        </div>
                        <div>
                            <h2 style={{ margin: 0, fontSize: '1.15rem', color: '#f8fafc' }}>Account &amp; Profile</h2>
                            <p style={{ margin: 0, fontSize: '0.78rem', color: 'var(--color-text-muted)' }}>
                                Update your contact, academic, and security settings
                            </p>
                        </div>
                    </div>
                    <button type="button" className="modal-close" onClick={onClose} aria-label="Close modal">
                        ✕
                    </button>
                </div>

                {loading ? (
                    <div className="loading" style={{ padding: '2.5rem' }}>Loading profile details...</div>
                ) : (
                    <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '1.1rem' }}>
                        {/* Profile Identity Header Card */}
                        <div style={{
                            padding: '1rem 1.15rem',
                            borderRadius: 'var(--radius-lg)',
                            background:
                                'radial-gradient(360px circle at 0% 0%, rgba(99, 102, 241, 0.14), transparent 65%), rgba(15, 23, 42, 0.72)',
                            border: '1px solid rgba(148, 163, 184, 0.16)',
                            display: 'flex',
                            flexDirection: 'column',
                            gap: '0.85rem'
                        }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '0.95rem', flexWrap: 'wrap' }}>
                                <div style={{
                                    width: '50px',
                                    height: '50px',
                                    borderRadius: '50%',
                                    background: 'linear-gradient(135deg, #4f46e5, #6366f1)',
                                    display: 'flex',
                                    alignItems: 'center',
                                    justifyContent: 'center',
                                    fontSize: '1.05rem',
                                    fontWeight: 700,
                                    color: '#ffffff',
                                    flexShrink: 0,
                                    boxShadow: '0 4px 14px rgba(79, 70, 229, 0.35)'
                                }}>
                                    {initials}
                                </div>

                                <div style={{ flex: 1, minWidth: '180px' }}>
                                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                                        <span style={{ fontSize: '1.02rem', fontWeight: 700, color: '#f8fafc' }}>
                                            {formData.name || 'User Profile'}
                                        </span>
                                        <span style={{
                                            fontSize: '0.68rem',
                                            fontWeight: 700,
                                            textTransform: 'uppercase',
                                            letterSpacing: '0.05em',
                                            padding: '0.18rem 0.55rem',
                                            borderRadius: 'var(--radius-full)',
                                            color: roleMeta.color,
                                            background: roleMeta.bg,
                                            border: `1px solid ${roleMeta.border}`
                                        }}>
                                            {roleMeta.label}
                                        </span>
                                    </div>
                                    <div style={{ fontSize: '0.8rem', color: 'var(--color-text-muted)', marginTop: '0.2rem' }}>
                                        {formData.email}
                                    </div>
                                </div>
                            </div>

                            {(profileMeta.organization?.name || profileMeta.usn || profileMeta.did) && (
                                <div style={{
                                    paddingTop: '0.75rem',
                                    borderTop: '1px solid rgba(148, 163, 184, 0.12)',
                                    display: 'flex',
                                    flexWrap: 'wrap',
                                    alignItems: 'center',
                                    gap: '0.6rem 1rem',
                                    fontSize: '0.78rem',
                                    color: 'var(--color-text-secondary)'
                                }}>
                                    {profileMeta.organization?.name && (
                                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}>
                                            <IconBuilding size={14} className="text-primary-light" />
                                            <strong>{profileMeta.organization.name}</strong>
                                            {profileMeta.organization.code ? `(${profileMeta.organization.code})` : ''}
                                        </span>
                                    )}
                                    {profileMeta.role === 'student' && profileMeta.usn && (
                                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}>
                                            <IconShieldCheck size={14} style={{ color: '#38bdf8' }} />
                                            USN: <strong style={{ color: '#f8fafc' }}>{profileMeta.usn}</strong>
                                        </span>
                                    )}
                                    {profileMeta.role === 'student' && profileMeta.did && (
                                        <span style={{
                                            display: 'inline-flex',
                                            alignItems: 'center',
                                            gap: '0.35rem',
                                            fontFamily: 'var(--font-mono)',
                                            fontSize: '0.72rem',
                                            color: 'var(--color-text-muted)'
                                        }}>
                                            <IconFingerprint size={13} className="text-primary-light" />
                                            <span>{profileMeta.did.slice(0, 18)}…{profileMeta.did.slice(-6)}</span>
                                            <button
                                                type="button"
                                                className="copy-icon-btn"
                                                onClick={() => handleCopy(profileMeta.did, 'Student DID copied!')}
                                                title="Copy full DID"
                                            >
                                                <IconCopy size={12} />
                                            </button>
                                        </span>
                                    )}
                                </div>
                            )}
                        </div>

                        {/* Section 1: Personal & Contact Information */}
                        <div style={{
                            padding: '1rem 1.1rem',
                            borderRadius: 'var(--radius-lg)',
                            background: 'rgba(255, 255, 255, 0.02)',
                            border: '1px solid var(--glass-border)'
                        }}>
                            <div style={{
                                fontSize: '0.72rem',
                                fontWeight: 700,
                                textTransform: 'uppercase',
                                letterSpacing: '0.07em',
                                color: 'var(--color-text-muted)',
                                marginBottom: '0.85rem'
                            }}>
                                Contact Information
                            </div>

                            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(215px, 1fr))', gap: '0.85rem' }}>
                                <div className="input-group" style={{ marginBottom: 0 }}>
                                    <label className="input-label">Full Name *</label>
                                    <input
                                        type="text"
                                        className="input-field"
                                        placeholder="Enter your full name"
                                        value={formData.name}
                                        onChange={handleChange('name')}
                                        required
                                    />
                                </div>

                                <div className="input-group" style={{ marginBottom: 0 }}>
                                    <label className="input-label">Phone Number</label>
                                    <input
                                        type="tel"
                                        className="input-field"
                                        placeholder="+91 9876543210"
                                        value={formData.phoneNumber}
                                        onChange={handleChange('phoneNumber')}
                                    />
                                </div>
                            </div>

                            <div className="input-group" style={{ marginBottom: 0, marginTop: '0.85rem' }}>
                                <label className="input-label">Email Address *</label>
                                <input
                                    type="email"
                                    className="input-field"
                                    placeholder="name@institution.edu"
                                    value={formData.email}
                                    onChange={handleChange('email')}
                                    required
                                />
                            </div>
                        </div>

                        {/* Section 2: Academic / Institutional Information */}
                        <div style={{
                            padding: '1rem 1.1rem',
                            borderRadius: 'var(--radius-lg)',
                            background: 'rgba(255, 255, 255, 0.02)',
                            border: '1px solid var(--glass-border)'
                        }}>
                            <div style={{
                                fontSize: '0.72rem',
                                fontWeight: 700,
                                textTransform: 'uppercase',
                                letterSpacing: '0.07em',
                                color: 'var(--color-text-muted)',
                                marginBottom: '0.85rem'
                            }}>
                                {profileMeta.role === 'student' ? 'Academic Details' : 'Institutional Details'}
                            </div>

                            <div className="input-group" style={{ marginBottom: profileMeta.role === 'student' ? '0.85rem' : 0 }}>
                                <label className="input-label">
                                    {profileMeta.role === 'super_admin'
                                        ? 'University Office / Department'
                                        : profileMeta.role === 'org_admin'
                                            ? 'Department / Designation'
                                            : 'Department'}
                                </label>
                                <input
                                    type="text"
                                    className="input-field"
                                    placeholder={profileMeta.role === 'super_admin'
                                        ? 'e.g. Office of the Registrar (VTU)'
                                        : 'e.g. Computer Science & Engineering'}
                                    value={formData.department}
                                    onChange={handleChange('department')}
                                />
                            </div>

                            {profileMeta.role === 'student' && (
                                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(215px, 1fr))', gap: '0.85rem' }}>
                                    <div className="input-group" style={{ marginBottom: 0 }}>
                                        <label className="input-label">Course / Program</label>
                                        <input
                                            type="text"
                                            className="input-field"
                                            placeholder="e.g. B.E. Computer Science"
                                            value={formData.course}
                                            onChange={handleChange('course')}
                                        />
                                    </div>

                                    <div className="input-group" style={{ marginBottom: 0 }}>
                                        <label className="input-label">Academic Batch</label>
                                        <input
                                            type="text"
                                            className="input-field"
                                            placeholder="e.g. 2022-2026"
                                            value={formData.batch}
                                            onChange={handleChange('batch')}
                                        />
                                    </div>
                                </div>
                            )}
                        </div>

                        {/* Section 3: Security & Password */}
                        <div style={{
                            padding: '0.85rem 1.1rem',
                            borderRadius: 'var(--radius-lg)',
                            background: 'rgba(255, 255, 255, 0.02)',
                            border: '1px solid var(--glass-border)'
                        }}>
                            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.75rem' }}>
                                <div>
                                    <div style={{ fontSize: '0.84rem', fontWeight: 600, color: '#e2e8f0' }}>
                                        Password &amp; Security
                                    </div>
                                    <div style={{ fontSize: '0.75rem', color: 'var(--color-text-muted)' }}>
                                        Optionally update your login password
                                    </div>
                                </div>
                                <button
                                    type="button"
                                    className="btn btn-outline btn-sm"
                                    onClick={() => setShowPasswordFields((prev) => !prev)}
                                >
                                    {showPasswordFields ? 'Hide' : 'Change Password'}
                                </button>
                            </div>

                            {showPasswordFields && (
                                <div style={{
                                    display: 'grid',
                                    gridTemplateColumns: 'repeat(auto-fit, minmax(215px, 1fr))',
                                    gap: '0.85rem',
                                    marginTop: '0.9rem',
                                    paddingTop: '0.9rem',
                                    borderTop: '1px solid var(--glass-border)'
                                }}>
                                    <div className="input-group" style={{ marginBottom: 0 }}>
                                        <label className="input-label">Current Password</label>
                                        <div style={{ position: 'relative' }}>
                                            <input
                                                type={showCurrentPw ? 'text' : 'password'}
                                                className="input-field"
                                                style={{ paddingRight: '2.4rem' }}
                                                value={formData.currentPassword}
                                                onChange={handleChange('currentPassword')}
                                                placeholder="Enter current password"
                                            />
                                            <button
                                                type="button"
                                                onClick={() => setShowCurrentPw((p) => !p)}
                                                style={{
                                                    position: 'absolute',
                                                    right: '0.65rem',
                                                    top: '50%',
                                                    transform: 'translateY(-50%)',
                                                    background: 'none',
                                                    border: 'none',
                                                    color: 'var(--color-text-muted)',
                                                    cursor: 'pointer',
                                                    display: 'flex',
                                                    padding: 0
                                                }}
                                                aria-label="Toggle current password visibility"
                                            >
                                                {showCurrentPw ? <IconEyeOff size={16} /> : <IconEye size={16} />}
                                            </button>
                                        </div>
                                    </div>

                                    <div className="input-group" style={{ marginBottom: 0 }}>
                                        <label className="input-label">New Password</label>
                                        <div style={{ position: 'relative' }}>
                                            <input
                                                type={showNewPw ? 'text' : 'password'}
                                                className="input-field"
                                                style={{ paddingRight: '2.4rem' }}
                                                value={formData.newPassword}
                                                onChange={handleChange('newPassword')}
                                                placeholder="Min 8 chars, mixed case & number"
                                            />
                                            <button
                                                type="button"
                                                onClick={() => setShowNewPw((p) => !p)}
                                                style={{
                                                    position: 'absolute',
                                                    right: '0.65rem',
                                                    top: '50%',
                                                    transform: 'translateY(-50%)',
                                                    background: 'none',
                                                    border: 'none',
                                                    color: 'var(--color-text-muted)',
                                                    cursor: 'pointer',
                                                    display: 'flex',
                                                    padding: 0
                                                }}
                                                aria-label="Toggle new password visibility"
                                            >
                                                {showNewPw ? <IconEyeOff size={16} /> : <IconEye size={16} />}
                                            </button>
                                        </div>
                                    </div>
                                </div>
                            )}
                        </div>

                        {/* Actions Footer */}
                        <div style={{
                            display: 'flex',
                            justifyContent: 'flex-end',
                            gap: '0.75rem',
                            paddingTop: '0.5rem',
                            borderTop: '1px solid var(--glass-border)'
                        }}>
                            <button
                                type="button"
                                className="btn btn-secondary"
                                onClick={onClose}
                            >
                                Cancel
                            </button>
                            <button
                                type="submit"
                                className="btn btn-primary"
                                style={{ minWidth: '140px' }}
                                disabled={saving}
                            >
                                {saving ? 'Saving...' : 'Save Changes'}
                            </button>
                        </div>
                    </form>
                )}
            </div>
        </div>,
        document.body
    );
};

export default ProfileModal;
