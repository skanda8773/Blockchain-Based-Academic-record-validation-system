import React, { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import api from '../utils/api';
import { IconShieldCheck, IconEye, IconEyeOff, IconAlertCircle } from '../components/Icons';
import './Auth.css';

const Login = () => {
    const navigate = useNavigate();
    const { login } = useAuth();
    const { success, error: toastError } = useToast();
    const [showPassword, setShowPassword] = useState(false);
    const [formData, setFormData] = useState({
        email: '',
        password: ''
    });
    const [error, setError] = useState('');
    const [loading, setLoading] = useState(false);

    const handleChange = (e) => {
        setFormData({
            ...formData,
            [e.target.name]: e.target.value
        });
    };

    const handleQuickFill = (email, password) => {
        setFormData({ email, password });
        setError('');
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        e.stopPropagation();

        setLoading(true);

        try {
            const response = await api.post('/auth/login', formData);
            const { token, user } = response.data.data;

            setError('');
            login(token, user);
            success(`Welcome back, ${user.email}!`);

            if (user.role === 'super_admin') {
                navigate('/super-admin');
            } else if (user.role === 'org_admin') {
                navigate('/org-admin');
            } else {
                navigate('/student');
            }
        } catch (err) {
            if (err.response?.data?.requiresVerification) {
                const msg = 'Please verify your email first. Redirecting to verification...';
                setError(msg);
                toastError(msg);
                setTimeout(() => {
                    navigate('/verify-email', {
                        state: { email: formData.email }
                    });
                }, 1500);
            } else if (err.code === 'ECONNABORTED' || err.message?.includes('Network Error') || !err.response) {
                const msg = 'Unable to reach backend server at http://localhost:5001. Please make sure the backend is running.';
                setError(msg);
                toastError(msg);
            } else {
                const errorMessage = err.response?.data?.message || 'Invalid credentials or login failed. Please try again.';
                setError(errorMessage);
                toastError(errorMessage);
            }
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="auth-wrapper">
            <div className="auth-card-container fade-in-up">
                <div className="auth-card">
                    <div className="auth-header">
                        <div className="auth-brand-badge">
                            <IconShieldCheck size={15} />
                            <span>VTU Academic Ledger</span>
                        </div>
                        <h1>Sign in to VeriChain</h1>
                        <p className="auth-subtitle">Access your university, college, or student credential portal</p>
                    </div>

                    {error && (
                        <div className="alert alert-error fade-in">
                            <IconAlertCircle size={18} />
                            <span>{error}</span>
                        </div>
                    )}

                    <form onSubmit={handleSubmit} className="auth-form">
                        <div className="input-group">
                            <label className="input-label">Email Address</label>
                            <input
                                type="email"
                                name="email"
                                className="input-field"
                                placeholder="name@organization.edu"
                                value={formData.email}
                                onChange={handleChange}
                                required
                                autoFocus
                                disabled={loading}
                            />
                        </div>

                        <div className="input-group">
                            <div className="input-label">
                                <span>Password</span>
                                <Link to="/forgot-password" className="link-primary" style={{ fontSize: '0.8rem' }}>
                                    Forgot password?
                                </Link>
                            </div>
                            <div className="password-input-wrapper">
                                <input
                                    type={showPassword ? 'text' : 'password'}
                                    name="password"
                                    className="input-field"
                                    placeholder="Enter your password"
                                    value={formData.password}
                                    onChange={handleChange}
                                    required
                                    disabled={loading}
                                />
                                <button
                                    type="button"
                                    className="password-toggle-btn"
                                    onClick={() => setShowPassword(!showPassword)}
                                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                                    tabIndex="-1"
                                >
                                    {showPassword ? <IconEyeOff size={18} /> : <IconEye size={18} />}
                                </button>
                            </div>
                        </div>

                        <button
                            type="submit"
                            className="btn btn-primary btn-block btn-lg"
                            disabled={loading}
                            style={{ marginTop: '0.5rem' }}
                        >
                            {loading ? 'Authenticating...' : 'Sign In'}
                        </button>
                    </form>

                    <div className="auth-footer">
                        <p style={{ marginBottom: '0.75rem' }}>
                            New student or affiliated college?{' '}
                            <Link to="/signup" className="link-primary">
                                Create an account
                            </Link>
                        </p>
                        <Link to="/verify" className="btn btn-outline btn-block btn-sm">
                            <IconShieldCheck size={15} />
                            <span>Public Employer &amp; Verifier Portal</span>
                        </Link>
                    </div>

                    {process.env.NODE_ENV === 'development' && (
                        <div className="demo-credentials-card">
                            <div className="demo-credentials-header">
                                <span className="demo-credentials-title">Quick Demo Sign-In (Dev)</span>
                            </div>
                            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '0.45rem', margin: '0.35rem 0' }}>
                                <button
                                    type="button"
                                    className="demo-quick-btn"
                                    onClick={() => handleQuickFill('admin@example.com', 'Admin@123')}
                                >
                                    VTU Admin
                                </button>
                                <button
                                    type="button"
                                    className="demo-quick-btn"
                                    onClick={() => handleQuickFill('orgadmin@example.com', 'Admin@123')}
                                >
                                    College Admin
                                </button>
                                <button
                                    type="button"
                                    className="demo-quick-btn"
                                    onClick={() => handleQuickFill('student@example.com', 'Admin@123')}
                                >
                                    Student
                                </button>
                            </div>
                            <div className="demo-credentials-grid">
                                <div className="demo-credential-item">
                                    <span>Password</span>
                                    <strong>Admin@123</strong>
                                </div>
                                <div className="demo-credential-item">
                                    <span>Demo 2FA Code</span>
                                    <strong>123456</strong>
                                </div>
                            </div>
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
};

export default Login;
