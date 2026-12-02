import React, { useState, useEffect } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import api from '../utils/api';
import { useToast } from '../context/ToastContext';
import { IconShieldCheck, IconEye, IconEyeOff, IconAlertCircle, IconCheckCircle } from '../components/Icons';
import './Auth.css';

const ResetPassword = () => {
    const { token } = useParams();
    const navigate = useNavigate();
    const { success, error: toastError } = useToast();
    const [formData, setFormData] = useState({
        password: '',
        confirmPassword: ''
    });
    const [error, setError] = useState('');
    const [successMsg, setSuccessMsg] = useState('');
    const [loading, setLoading] = useState(false);
    const [showPassword, setShowPassword] = useState(false);
    const [showConfirmPassword, setShowConfirmPassword] = useState(false);
    const [validToken, setValidToken] = useState(true);

    useEffect(() => {
        if (!token) {
            setValidToken(false);
            setError('Invalid or expired reset link');
        }
    }, [token]);

    const isLengthValid = formData.password.length >= 8;
    const isUpperValid = /[A-Z]/.test(formData.password);
    const isNumValid = /[0-9]/.test(formData.password);
    const isSpecialValid = /[!@#$%^&*()_+\-=[\]{};':"\\|,.<>/?]/.test(formData.password);
    const isPasswordReady = isLengthValid && isUpperValid && isNumValid && isSpecialValid;

    const handleChange = (e) => {
        setFormData({
            ...formData,
            [e.target.name]: e.target.value
        });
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
            const msg = 'Password must meet all security requirements';
            setError(msg);
            toastError(msg);
            return;
        }

        setLoading(true);

        try {
            await api.post(`/auth/reset-password/${token}`, {
                password: formData.password
            });

            const msg = 'Password reset successfully! Redirecting to login...';
            setSuccessMsg(msg);
            success(msg);

            setTimeout(() => {
                navigate('/login');
            }, 1800);
        } catch (err) {
            const msg = err.response?.data?.message || 'Failed to reset password. Link may have expired.';
            setError(msg);
            toastError(msg);
        } finally {
            setLoading(false);
        }
    };

    if (!validToken) {
        return (
            <div className="auth-wrapper">
                <div className="auth-card-container fade-in-up">
                    <div className="auth-card">
                        <div className="auth-header">
                            <div className="auth-brand-badge" style={{ borderColor: 'rgba(239, 68, 68, 0.4)', color: 'var(--color-danger-light)' }}>
                                <IconAlertCircle size={16} />
                                <span>Expired Session</span>
                            </div>
                            <h1>Invalid Reset Link</h1>
                        </div>
                        <div className="alert alert-error">
                            This password reset token is invalid or has expired. Please request a new link.
                        </div>
                        <div className="auth-footer" style={{ marginTop: '1.5rem' }}>
                            <Link to="/forgot-password" className="btn btn-primary btn-block">
                                Request New Reset Link
                            </Link>
                        </div>
                    </div>
                </div>
            </div>
        );
    }

    return (
        <div className="auth-wrapper">
            <div className="auth-card-container fade-in-up">
                <div className="auth-card">
                    <div className="auth-header">
                        <div className="auth-brand-badge">
                            <IconShieldCheck size={16} />
                            <span>Security Update</span>
                        </div>
                        <h1>Create New Password</h1>
                        <p className="auth-subtitle">Choose a strong, unique password for your account</p>
                    </div>

                    {error && (
                        <div className="alert alert-error fade-in">
                            <IconAlertCircle size={18} />
                            <span>{error}</span>
                        </div>
                    )}

                    {successMsg && (
                        <div className="alert alert-success fade-in">
                            <IconCheckCircle size={18} />
                            <span>{successMsg}</span>
                        </div>
                    )}

                    <form onSubmit={handleSubmit} className="auth-form">
                        <div className="input-group">
                            <label className="input-label">New Password</label>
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
                                    autoFocus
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
                                    <div className="req-header">Password Requirements</div>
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
                            <label className="input-label">Confirm New Password</label>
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
                            disabled={loading || !isPasswordReady}
                        >
                            {loading ? 'Updating Password...' : 'Reset Password'}
                        </button>
                    </form>

                    <div className="auth-footer">
                        <p>
                            Back to{' '}
                            <Link to="/login" className="link-primary">
                                Sign In
                            </Link>
                        </p>
                    </div>
                </div>
            </div>
        </div>
    );
};

export default ResetPassword;
