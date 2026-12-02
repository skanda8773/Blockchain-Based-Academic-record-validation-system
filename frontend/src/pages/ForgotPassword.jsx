import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import api from '../utils/api';
import { useToast } from '../context/ToastContext';
import { IconShieldCheck, IconAlertCircle, IconCheckCircle } from '../components/Icons';
import './Auth.css';

const ForgotPassword = () => {
    const [email, setEmail] = useState('');
    const [loading, setLoading] = useState(false);
    const [message, setMessage] = useState('');
    const [error, setError] = useState('');
    const { success, error: toastError } = useToast();

    const handleSubmit = async (e) => {
        e.preventDefault();
        setLoading(true);
        setError('');
        setMessage('');

        try {
            const response = await api.post('/auth/forgot-password', { email });
            const msg = response.data.message || 'Password reset link sent to your email!';
            setMessage(msg);
            success(msg);
            setEmail('');
        } catch (err) {
            const msg = err.response?.data?.message || 'Failed to send reset link. Please check the email and try again.';
            setError(msg);
            toastError(msg);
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
                            <IconShieldCheck size={16} />
                            <span>Security Recovery</span>
                        </div>
                        <h1>Forgot Password?</h1>
                        <p className="auth-subtitle">
                            Enter your registered email and we'll dispatch a secure reset link
                        </p>
                    </div>

                    {error && (
                        <div className="alert alert-error fade-in">
                            <IconAlertCircle size={18} />
                            <span>{error}</span>
                        </div>
                    )}

                    {message && (
                        <div className="alert alert-success fade-in">
                            <IconCheckCircle size={18} />
                            <span>{message}</span>
                        </div>
                    )}

                    <form onSubmit={handleSubmit} className="auth-form">
                        <div className="input-group">
                            <label className="input-label">Email Address</label>
                            <input
                                type="email"
                                className="input-field"
                                placeholder="name@university.edu"
                                value={email}
                                onChange={(e) => setEmail(e.target.value)}
                                required
                                autoFocus
                                disabled={loading}
                            />
                        </div>

                        <button
                            type="submit"
                            className="btn btn-primary btn-block btn-lg"
                            disabled={loading || !email.trim()}
                        >
                            {loading ? 'Sending Link...' : 'Send Password Reset Link'}
                        </button>
                    </form>

                    <div className="auth-footer">
                        <p>
                            Remember your credentials?{' '}
                            <Link to="/login" className="link-primary">
                                Back to Sign in
                            </Link>
                        </p>
                    </div>
                </div>
            </div>
        </div>
    );
};

export default ForgotPassword;
