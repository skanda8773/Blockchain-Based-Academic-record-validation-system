import React, { useState, useEffect } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import api from '../utils/api';
import { useToast } from '../context/ToastContext';
import { IconShieldCheck, IconEye, IconEyeOff, IconCheck, IconAlertCircle } from '../components/Icons';
import './Auth.css';

const Signup = () => {
    const [formData, setFormData] = useState({
        name: '',
        email: '',
        password: '',
        confirmPassword: '',
        role: 'student',
        organizationId: '',
        collegeName: '',
        organizationCode: '',
        department: '',
        usn: '',
        batch: ''
    });
    const [colleges, setColleges] = useState([]);
    const [collegesLoading, setCollegesLoading] = useState(true);
    const [error, setError] = useState('');
    const [successMsg, setSuccessMsg] = useState('');
    const [loading, setLoading] = useState(false);
    const [showPassword, setShowPassword] = useState(false);
    const [showConfirmPassword, setShowConfirmPassword] = useState(false);
    const navigate = useNavigate();
    const { success, error: toastError } = useToast();

    useEffect(() => {
        const loadColleges = async () => {
            try {
                const res = await api.get('/organizations/public');
                setColleges(res.data.data || []);
            } catch (err) {
                console.error('Failed to load VTU colleges:', err);
            } finally {
                setCollegesLoading(false);
            }
        };
        loadColleges();
    }, []);

    const isLengthValid = formData.password.length >= 8;
    const isUpperValid = /[A-Z]/.test(formData.password);
    const isNumValid = /[0-9]/.test(formData.password);
    const isSpecialValid = /[!@#$%^&*()_+\-=[\]{};':"\\|,.<>/?]/.test(formData.password);
    const isPasswordReady = isLengthValid && isUpperValid && isNumValid && isSpecialValid;

    const handleChange = (e) => {
        const { name, value } = e.target;

        if (name === 'organizationCode') {
            const upperValue = value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8);
            setFormData(prev => ({ ...prev, organizationCode: upperValue }));
        } else if (name === 'usn') {
            setFormData(prev => ({ ...prev, usn: value.toUpperCase() }));
        } else {
            setFormData(prev => ({ ...prev, [name]: value }));
        }
    };

    const handleRoleSelect = (selectedRole) => {
        setFormData(prev => ({ ...prev, role: selectedRole }));
        setError('');
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        setError('');
        setSuccessMsg('');

        if (formData.password !== formData.confirmPassword) {
            const msg = 'Passwords do not match';
            setError(msg);
            toastError(msg);
            return;
        }

        if (!isPasswordReady) {
            const msg = 'Please satisfy all password security requirements';
            setError(msg);
            toastError(msg);
            return;
        }

        if (formData.role === 'student' && !formData.organizationId) {
            const msg = 'Please select your VTU-affiliated college';
            setError(msg);
            toastError(msg);
            return;
        }

        if (formData.role === 'org_admin') {
            if (!formData.collegeName.trim()) {
                const msg = 'Please enter the official College Name';
                setError(msg);
                toastError(msg);
                return;
            }
            if (!formData.organizationCode || formData.organizationCode.length < 2) {
                const msg = 'College Code must be 2-8 characters (e.g. BMSCE, RVCE)';
                setError(msg);
                toastError(msg);
                return;
            }
        }

        setLoading(true);

        try {
            const payload = formData.role === 'student'
                ? {
                    name: formData.name.trim(),
                    email: formData.email.trim(),
                    password: formData.password,
                    role: 'student',
                    organizationId: formData.organizationId,
                    usn: formData.usn.trim(),
                    department: formData.department.trim(),
                    course: formData.department.trim(),
                    batch: formData.batch.trim()
                }
                : {
                    name: formData.name.trim(),
                    email: formData.email.trim(),
                    password: formData.password,
                    role: 'org_admin',
                    collegeName: formData.collegeName.trim(),
                    organizationCode: formData.organizationCode.trim(),
                    department: formData.department.trim() || 'College Administration'
                };

            const res = await api.post('/auth/signup', payload);
            const serverMsg = res.data?.message || 'Registration submitted!';
            setSuccessMsg(serverMsg);
            success(serverMsg);

            setTimeout(() => {
                if (formData.role === 'org_admin') {
                    navigate('/login');
                } else {
                    navigate('/verify-email', { state: { email: formData.email } });
                }
            }, 2200);
        } catch (err) {
            const msg = err.response?.data?.message || 'Signup failed. Please try again.';
            setError(msg);
            toastError(msg);
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="auth-wrapper">
            <div className="auth-card-container fade-in-up" style={{ maxWidth: '560px' }}>
                <div className="auth-card">
                    <div className="auth-header">
                        <div className="auth-brand-badge">
                            <IconShieldCheck size={16} />
                            <span>VTU Academic Network</span>
                        </div>
                        <h1>Create Account</h1>
                        <p className="auth-subtitle">Register as a Student or apply to register an Affiliated College under VTU</p>
                    </div>

                    {error && (
                        <div className="alert alert-error fade-in">
                            <IconAlertCircle size={18} />
                            <span>{error}</span>
                        </div>
                    )}

                    {successMsg && (
                        <div className="alert alert-success fade-in">
                            <IconCheck size={18} />
                            <span>{successMsg}</span>
                        </div>
                    )}

                    <form onSubmit={handleSubmit} className="auth-form">
                        <div className="input-group">
                            <label className="input-label">Select Account Role</label>
                            <div className="role-selector-group" style={{ gridTemplateColumns: '1fr 1fr' }}>
                                <button
                                    type="button"
                                    className={`role-select-btn ${formData.role === 'student' ? 'active' : ''}`}
                                    onClick={() => handleRoleSelect('student')}
                                >
                                    🎓 Student
                                </button>
                                <button
                                    type="button"
                                    className={`role-select-btn ${formData.role === 'org_admin' ? 'active' : ''}`}
                                    onClick={() => handleRoleSelect('org_admin')}
                                >
                                    🏛️ Register College (Admin)
                                </button>
                            </div>
                        </div>

                        {formData.role === 'org_admin' && (
                            <div style={{
                                padding: '0.75rem 1rem',
                                background: 'rgba(245, 158, 11, 0.08)',
                                border: '1px solid rgba(245, 158, 11, 0.25)',
                                borderRadius: 'var(--radius-md)',
                                fontSize: '0.8rem',
                                color: '#fde68a',
                                marginBottom: '0.5rem'
                            }}>
                                🛡️ <strong>VTU Approval Required:</strong> Every new college &amp; admin registration must be reviewed and approved by the VTU Super Admin before login is permitted.
                            </div>
                        )}

                        <div className="input-group">
                            <label className="input-label">
                                {formData.role === 'org_admin' ? 'College Admin Full Name *' : 'Student Full Name *'}
                            </label>
                            <input
                                type="text"
                                name="name"
                                className="input-field"
                                placeholder={formData.role === 'org_admin' ? 'e.g. Dr. Ramesh Sharma' : 'e.g. K Naga Kumar'}
                                value={formData.name}
                                onChange={handleChange}
                                required
                                disabled={loading}
                            />
                        </div>

                        <div className="input-group">
                            <label className="input-label">Institutional Email *</label>
                            <input
                                type="email"
                                name="email"
                                className="input-field"
                                placeholder={formData.role === 'org_admin' ? 'principal@college.edu' : 'student@college.edu'}
                                value={formData.email}
                                onChange={handleChange}
                                required
                                disabled={loading}
                            />
                        </div>

                        {formData.role === 'student' ? (
                            <>
                                <div className="input-group">
                                    <label className="input-label">Affiliated College (VTU Approved) *</label>
                                    <select
                                        name="organizationId"
                                        className="input-field"
                                        value={formData.organizationId}
                                        onChange={handleChange}
                                        required
                                        disabled={loading || collegesLoading}
                                    >
                                        <option value="">
                                            {collegesLoading ? 'Loading VTU colleges...' : '-- Select your College --'}
                                        </option>
                                        {colleges.map(col => (
                                            <option key={col._id} value={col._id}>
                                                {col.name} ({col.code})
                                            </option>
                                        ))}
                                    </select>
                                </div>

                                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
                                    <div className="input-group">
                                        <label className="input-label">University Seat No (USN) *</label>
                                        <input
                                            type="text"
                                            name="usn"
                                            className="input-field font-mono"
                                            placeholder="1BM22CS001"
                                            value={formData.usn}
                                            onChange={handleChange}
                                            required
                                            disabled={loading}
                                        />
                                    </div>

                                    <div className="input-group">
                                        <label className="input-label">Batch</label>
                                        <input
                                            type="text"
                                            name="batch"
                                            className="input-field"
                                            placeholder="2022-2026"
                                            value={formData.batch}
                                            onChange={handleChange}
                                            disabled={loading}
                                        />
                                    </div>
                                </div>

                                <div className="input-group">
                                    <label className="input-label">Department / Program *</label>
                                    <input
                                        type="text"
                                        name="department"
                                        className="input-field"
                                        placeholder="e.g. Computer Science & Engineering (CSE)"
                                        value={formData.department}
                                        onChange={handleChange}
                                        required
                                        disabled={loading}
                                    />
                                </div>
                            </>
                        ) : (
                            <>
                                <div className="input-group">
                                    <label className="input-label">College Full Name *</label>
                                    <input
                                        type="text"
                                        name="collegeName"
                                        className="input-field"
                                        placeholder="e.g. R.V. College of Engineering"
                                        value={formData.collegeName}
                                        onChange={handleChange}
                                        required
                                        disabled={loading}
                                    />
                                </div>

                                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
                                    <div className="input-group">
                                        <label className="input-label">College Code (2-8 ch) *</label>
                                        <input
                                            type="text"
                                            name="organizationCode"
                                            className="input-field font-mono"
                                            placeholder="RVCE"
                                            value={formData.organizationCode}
                                            onChange={handleChange}
                                            maxLength="8"
                                            style={{ textTransform: 'uppercase' }}
                                            required
                                            disabled={loading}
                                        />
                                    </div>

                                    <div className="input-group">
                                        <label className="input-label">Department / Office</label>
                                        <input
                                            type="text"
                                            name="department"
                                            className="input-field"
                                            placeholder="e.g. Examination Cell / CSE"
                                            value={formData.department}
                                            onChange={handleChange}
                                            disabled={loading}
                                        />
                                    </div>
                                </div>
                            </>
                        )}

                        <div className="input-group">
                            <label className="input-label">Create Password *</label>
                            <div className="password-input-wrapper">
                                <input
                                    type={showPassword ? 'text' : 'password'}
                                    name="password"
                                    className="input-field"
                                    placeholder="••••••••"
                                    value={formData.password}
                                    onChange={handleChange}
                                    required
                                    disabled={loading}
                                />
                                <button
                                    type="button"
                                    className="password-toggle-btn"
                                    onClick={() => setShowPassword(!showPassword)}
                                    tabIndex="-1"
                                >
                                    {showPassword ? <IconEyeOff size={18} /> : <IconEye size={18} />}
                                </button>
                            </div>

                            {formData.password && (
                                <div className="password-requirements-card fade-in">
                                    <div className="req-header">Security Requirements</div>
                                    <ul className="req-list">
                                        <li className={`req-item ${isLengthValid ? 'valid' : 'invalid'}`}>
                                            <span className="req-icon">{isLengthValid ? '✓' : '○'}</span>
                                            <span>8+ characters</span>
                                        </li>
                                        <li className={`req-item ${isUpperValid ? 'valid' : 'invalid'}`}>
                                            <span className="req-icon">{isUpperValid ? '✓' : '○'}</span>
                                            <span>1 uppercase</span>
                                        </li>
                                        <li className={`req-item ${isNumValid ? 'valid' : 'invalid'}`}>
                                            <span className="req-icon">{isNumValid ? '✓' : '○'}</span>
                                            <span>1 number</span>
                                        </li>
                                        <li className={`req-item ${isSpecialValid ? 'valid' : 'invalid'}`}>
                                            <span className="req-icon">{isSpecialValid ? '✓' : '○'}</span>
                                            <span>1 special symbol</span>
                                        </li>
                                    </ul>
                                </div>
                            )}
                        </div>

                        <div className="input-group">
                            <label className="input-label">Confirm Password *</label>
                            <div className="password-input-wrapper">
                                <input
                                    type={showConfirmPassword ? 'text' : 'password'}
                                    name="confirmPassword"
                                    className="input-field"
                                    placeholder="••••••••"
                                    value={formData.confirmPassword}
                                    onChange={handleChange}
                                    required
                                    disabled={loading}
                                />
                                <button
                                    type="button"
                                    className="password-toggle-btn"
                                    onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                                    tabIndex="-1"
                                >
                                    {showConfirmPassword ? <IconEyeOff size={18} /> : <IconEye size={18} />}
                                </button>
                            </div>
                        </div>

                        <button
                            type="submit"
                            className="btn btn-primary btn-block btn-lg"
                            disabled={loading || (formData.password && !isPasswordReady)}
                            style={{ marginTop: '0.5rem' }}
                        >
                            {loading ? 'Submitting Registration...' : (formData.role === 'org_admin' ? 'Submit College for VTU Approval' : 'Create Student Account')}
                        </button>
                    </form>

                    <div className="auth-footer">
                        <p>
                            Already registered?{' '}
                            <Link to="/login" className="link-primary">
                                Sign in
                            </Link>
                        </p>
                    </div>
                </div>
            </div>
        </div>
    );
};

export default Signup;
