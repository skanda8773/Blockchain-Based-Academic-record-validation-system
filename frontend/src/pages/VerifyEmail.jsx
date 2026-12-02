import React, { useState, useEffect } from 'react';
import { useNavigate, useLocation, Link } from 'react-router-dom';
import api from '../utils/api';
import { useToast } from '../context/ToastContext';
import { IconShieldCheck, IconClock, IconAlertCircle, IconCheckCircle } from '../components/Icons';
import './Auth.css';

const VerifyEmail = () => {
    const [code, setCode] = useState('');
    const [error, setError] = useState('');
    const [successMsg, setSuccessMsg] = useState('');
    const [loading, setLoading] = useState(false);
    const [resending, setResending] = useState(false);
    const [resendCooldown, setResendCooldown] = useState(0);
    const navigate = useNavigate();
    const location = useLocation();
    const { success, error: toastError } = useToast();
    const [userEmail, setUserEmail] = useState(location.state?.email || '');

    useEffect(() => {
        if (resendCooldown > 0) {
            const timer = setTimeout(() => setResendCooldown(resendCooldown - 1), 1000);
            return () => clearTimeout(timer);
        }
    }, [resendCooldown]);

    const handleSubmit = async (e) => {
        e.preventDefault();
        setLoading(true);
        setError('');
        setSuccessMsg('');

        const targetEmail = userEmail.trim();
        if (!targetEmail) {
            const msg = 'Please enter your email address.';
            setError(msg);
            toastError(msg);
            setLoading(false);
            return;
        }

        const trimmedCode = code.trim();
        if (trimmedCode.length !== 6) {
            const msg = 'Please enter a valid 6-digit verification code';
            setError(msg);
            toastError(msg);
            setLoading(false);
            return;
        }

        try {
            await api.post('/auth/verify-email', { email: targetEmail, code: trimmedCode });
            const msg = 'Email verified successfully! Redirecting to login...';
            setSuccessMsg(msg);
            success(msg);

            setTimeout(() => {
                navigate('/login');
            }, 1500);
        } catch (err) {
            const msg = err.response?.data?.message || 'Verification failed. Please check your code and try again.';
            setError(msg);
            toastError(msg);
        } finally {
            setLoading(false);
        }
    };

    const handleResendCode = async () => {
        const targetEmail = userEmail.trim();
        if (resendCooldown > 0 || resending || !targetEmail) return;

        setResending(true);
        setError('');
        setSuccessMsg('');

        try {
            await api.post('/auth/resend-verification', { email: targetEmail });
            const msg = 'New verification code generated! Check your email or terminal.';
            setSuccessMsg(msg);
            success(msg);
            setResendCooldown(60);
        } catch (err) {
            const msg = err.response?.data?.message || 'Failed to resend code. Please try again.';
            setError(msg);
            toastError(msg);
        } finally {
            setResending(false);
        }
    };

    return (
        <div className="auth-wrapper">
            <div className="auth-card-container fade-in-up">
                <div className="auth-card">
                    <div className="auth-header">
                        <div className="auth-brand-badge">
                            <IconShieldCheck size={16} />
                            <span>Two-Factor Validation</span>
                        </div>
                        <h1>Verify Your Email</h1>
                        <p className="auth-subtitle">
                            We've sent a 6-digit confirmation code to{' '}
                            <strong style={{ color: 'var(--color-primary-light)' }}>{userEmail || 'your email'}</strong>
                        </p>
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
                        {!userEmail && (
                            <div className="input-group">
                                <label className="input-label">Email Address</label>
                                <input
                                    type="email"
                                    className="input-field"
                                    placeholder="Enter your registered email"
                                    value={userEmail}
                                    onChange={(e) => setUserEmail(e.target.value)}
                                    required
                                />
                            </div>
                        )}

                        <div className="input-group">
                            <label className="input-label" style={{ justifyContent: 'center' }}>
                                Enter 6-Digit Code
                            </label>
                            <input
                                type="text"
                                className="input-field font-mono"
                                style={{
                                    fontSize: '1.75rem',
                                    letterSpacing: '0.35em',
                                    textAlign: 'center',
                                    padding: '0.85rem 1rem',
                                    fontWeight: '700'
                                }}
                                maxLength={6}
                                placeholder="000000"
                                value={code}
                                onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))}
                                autoFocus
                                required
                                disabled={loading}
                            />
                        </div>

                        <button
                            type="submit"
                            className="btn btn-primary btn-block btn-lg"
                            disabled={loading || code.trim().length !== 6}
                        >
                            {loading ? 'Validating Code...' : 'Verify Email & Continue'}
                        </button>

                        {process.env.NODE_ENV === 'development' && (
                            <button
                                type="button"
                                className="btn btn-secondary btn-block btn-sm"
                                onClick={() => setCode('123456')}
                                style={{ marginTop: '0.5rem' }}
                            >
                                ⚡ Fill Demo Code (123456)
                            </button>
                        )}
                    </form>

                    <div className="resend-section">
                        <span>Didn't receive the email?</span>
                        <button
                            type="button"
                            className="resend-btn"
                            onClick={handleResendCode}
                            disabled={resendCooldown > 0 || resending}
                        >
                            {resending ? 'Sending...' : resendCooldown > 0 ? (
                                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                                    <IconClock size={14} /> Resend in {resendCooldown}s
                                </span>
                            ) : (
                                'Resend Code'
                            )}
                        </button>
                    </div>

                    <div className="auth-footer" style={{ marginTop: '1.5rem' }}>
                        <p>
                            Return to{' '}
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

export default VerifyEmail;
