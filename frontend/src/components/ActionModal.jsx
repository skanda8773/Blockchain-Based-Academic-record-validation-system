import React, { useState, useEffect } from 'react';

const ActionModal = ({
    isOpen,
    onClose,
    onConfirm,
    title,
    message,
    confirmText = 'Confirm',
    cancelText = 'Cancel',
    isDanger = false,
    inputLabel = null,
    inputPlaceholder = '',
    inputRequired = false,
    initialValue = '',
    loading = false
}) => {
    const [inputValue, setInputValue] = useState(initialValue);
    const [error, setError] = useState('');

    useEffect(() => {
        if (isOpen) {
            setInputValue(initialValue);
            setError('');
        }
    }, [isOpen, initialValue]);

    useEffect(() => {
        const handleKeyDown = (e) => {
            if (e.key === 'Escape' && isOpen) {
                onClose();
            }
        };
        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, [isOpen, onClose]);

    if (!isOpen) return null;

    const handleSubmit = (e) => {
        e.preventDefault();
        if (inputLabel && inputRequired && !inputValue.trim()) {
            setError('This field is required');
            return;
        }
        if (inputLabel) {
            onConfirm(inputValue);
        } else {
            onConfirm();
        }
    };

    return (
        <div className="modal-overlay" onClick={onClose} role="dialog" aria-modal="true">
            <div className="modal-content card glass-modal" onClick={(e) => e.stopPropagation()}>
                <div className="modal-header">
                    <h3>{title}</h3>
                    <button className="modal-close" onClick={onClose} aria-label="Close dialog">
                        ✕
                    </button>
                </div>

                <form onSubmit={handleSubmit}>
                    {message && <p className="modal-message">{message}</p>}

                    {inputLabel && (
                        <div className="input-group" style={{ marginTop: '1rem', marginBottom: '1.5rem' }}>
                            <label className="input-label">{inputLabel}</label>
                            <textarea
                                className="input-field"
                                rows="3"
                                placeholder={inputPlaceholder}
                                value={inputValue}
                                onChange={(e) => {
                                    setInputValue(e.target.value);
                                    if (error) setError('');
                                }}
                                autoFocus
                            />
                            {error && <span className="error-message">{error}</span>}
                        </div>
                    )}

                    <div className="modal-actions" style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem', marginTop: '1.5rem' }}>
                        <button
                            type="button"
                            className="btn btn-secondary"
                            onClick={onClose}
                            disabled={loading}
                        >
                            {cancelText}
                        </button>
                        <button
                            type="submit"
                            className={`btn ${isDanger ? 'btn-danger' : 'btn-primary'}`}
                            disabled={loading}
                        >
                            {loading ? 'Processing...' : confirmText}
                        </button>
                    </div>
                </form>
            </div>
        </div>
    );
};

export default ActionModal;
