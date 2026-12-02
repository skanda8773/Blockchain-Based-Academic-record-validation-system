import React, { useState, useRef } from 'react';
import api from '../utils/api';
import { IconUpload, IconFile, IconX, IconCheckCircle } from './Icons';
import { useToast } from '../context/ToastContext';
import './FileUpload.css';

const FileUpload = ({ onSuccess }) => {
    const { success, error: toastError } = useToast();
    const [formData, setFormData] = useState({
        title: '',
        description: '',
        file: null
    });
    const [uploading, setUploading] = useState(false);
    const [error, setError] = useState('');
    const [dragActive, setDragActive] = useState(false);
    const fileInputRef = useRef(null);

    const formatFileSize = (bytes) => {
        if (!bytes) return '0 B';
        const k = 1024;
        const sizes = ['B', 'KB', 'MB', 'GB'];
        const i = Math.floor(Math.log(bytes) / Math.log(k));
        return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
    };

    const handleDrag = (e) => {
        e.preventDefault();
        e.stopPropagation();
        if (e.type === 'dragenter' || e.type === 'dragover') {
            setDragActive(true);
        } else if (e.type === 'dragleave') {
            setDragActive(false);
        }
    };

    const handleDrop = (e) => {
        e.preventDefault();
        e.stopPropagation();
        setDragActive(false);

        if (e.dataTransfer.files && e.dataTransfer.files[0]) {
            setFormData(prev => ({ ...prev, file: e.dataTransfer.files[0] }));
        }
    };

    const handleFileChange = (e) => {
        if (e.target.files && e.target.files[0]) {
            setFormData(prev => ({ ...prev, file: e.target.files[0] }));
        }
    };

    const handleRemoveFile = (e) => {
        e.stopPropagation();
        setFormData(prev => ({ ...prev, file: null }));
        if (fileInputRef.current) {
            fileInputRef.current.value = '';
        }
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        if (!formData.file) {
            setError('Please select a file to upload');
            return;
        }

        setUploading(true);
        setError('');

        const uploadData = new FormData();
        uploadData.append('file', formData.file);
        uploadData.append('title', formData.title);
        uploadData.append('description', formData.description);

        try {
            await api.post('/student/upload-record', uploadData, {
                headers: {
                    'Content-Type': 'multipart/form-data'
                }
            });
            success('Certificate uploaded successfully! Submitted for admin quorum consensus.');
            if (onSuccess) onSuccess();
        } catch (err) {
            const msg = err.response?.data?.message || 'Upload failed. Please check file format and try again.';
            setError(msg);
            toastError(msg);
        } finally {
            setUploading(false);
        }
    };

    return (
        <form onSubmit={handleSubmit} className="file-upload-form">
            {error && (
                <div className="alert alert-error fade-in">
                    <span>{error}</span>
                </div>
            )}

            <div className="input-group">
                <label className="input-label">Achievement / Award Title *</label>
                <input
                    type="text"
                    className="input-field"
                    placeholder="e.g. National Hackathon Winner / AWS Cloud Practitioner"
                    value={formData.title}
                    onChange={(e) => setFormData({ ...formData, title: e.target.value })}
                    required
                    disabled={uploading}
                />
            </div>

            <div className="input-group">
                <label className="input-label">Description (Optional)</label>
                <textarea
                    className="input-field"
                    rows="2"
                    placeholder="Provide event name, issuing body, or year of achievement..."
                    value={formData.description}
                    onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                    disabled={uploading}
                />
            </div>

            <div className="input-group">
                <label className="input-label">Document File *</label>
                <div
                    className={`file-drop-zone ${dragActive ? 'active' : ''} ${formData.file ? 'has-file' : ''}`}
                    onDragEnter={handleDrag}
                    onDragLeave={handleDrag}
                    onDragOver={handleDrag}
                    onDrop={handleDrop}
                    onClick={() => fileInputRef.current?.click()}
                >
                    <input
                        ref={fileInputRef}
                        type="file"
                        className="file-input-hidden"
                        onChange={handleFileChange}
                        accept=".pdf,.png,.jpg,.jpeg,.doc,.docx"
                        disabled={uploading}
                    />

                    {!formData.file ? (
                        <div className="drop-zone-prompt">
                            <div className="drop-zone-icon-circle">
                                <IconUpload size={28} />
                            </div>
                            <div className="drop-zone-text">
                                <p className="drop-zone-primary-text">
                                    <strong>Click to browse</strong> or drag &amp; drop achievement certificate here
                                </p>
                                <p className="drop-zone-subtext">
                                    Supports PDF, PNG, JPG (Max 15MB)
                                </p>
                            </div>
                        </div>
                    ) : (
                        <div className="selected-file-card">
                            <div className="selected-file-icon">
                                <IconFile size={26} />
                            </div>
                            <div className="selected-file-details">
                                <span className="selected-file-name">{formData.file.name}</span>
                                <span className="selected-file-meta">
                                    {formatFileSize(formData.file.size)} • {formData.file.type || 'Document'}
                                </span>
                            </div>
                            <button
                                type="button"
                                className="remove-file-button"
                                onClick={handleRemoveFile}
                                disabled={uploading}
                                title="Remove file"
                            >
                                <IconX size={16} />
                            </button>
                        </div>
                    )}
                </div>
            </div>

            <div className="upload-guarantee-note">
                <IconCheckCircle size={16} className="text-emerald" />
                <span>Files are encrypted and pinned to IPFS. Only verified hashes will be committed to Ganache blockchain.</span>
            </div>

            <button
                type="submit"
                className="btn btn-primary btn-block"
                disabled={uploading || !formData.file || !formData.title.trim()}
            >
                {uploading ? (
                    <>
                        <span className="spinner-sm"></span>
                        <span>Uploading & Generating SHA-256...</span>
                    </>
                ) : (
                    <>
                        <IconUpload size={18} />
                        <span>Submit for Quorum Approval</span>
                    </>
                )}
            </button>
        </form>
    );
};

export default FileUpload;
