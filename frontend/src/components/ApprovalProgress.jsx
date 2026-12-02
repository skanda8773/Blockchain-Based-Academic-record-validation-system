import React from 'react';
import { IconCheck, IconX, IconClock, IconShieldCheck } from './Icons';
import './ApprovalProgress.css';

const ApprovalProgress = ({ approvals = [], totalAdmins = 1, requiredApprovals = 1 }) => {
    const approvedCount = approvals?.filter(a => a.status === 'approved').length || 0;
    const rejectedCount = approvals?.filter(a => a.status === 'rejected').length || 0;
    const percentage = Math.min(Math.round((approvedCount / (requiredApprovals || 1)) * 100), 100);
    const isQuorumReached = approvedCount >= requiredApprovals;

    return (
        <div className="approval-progress-card">
            <div className="progress-top-row">
                <div className="progress-title-badge">
                    <IconShieldCheck size={16} />
                    <span>Consensus Quorum</span>
                </div>
                <div className="progress-fraction-badge">
                    <span className="count-highlight">{approvedCount}</span>
                    <span className="count-divider">/</span>
                    <span className="count-total">{requiredApprovals} Required</span>
                    <span className="count-context">({totalAdmins} active admins)</span>
                </div>
            </div>

            <div className="progress-track-wrapper">
                <div className="progress-bar-track">
                    <div
                        className={`progress-bar-fill ${isQuorumReached ? 'fill-complete' : ''}`}
                        style={{ width: `${percentage}%` }}
                    />
                </div>
                <span className="progress-percentage-label">{percentage}%</span>
            </div>

            {approvals && approvals.length > 0 && (
                <div className="admin-votes-list">
                    {approvals.map((approval, index) => {
                        const isApproved = approval.status === 'approved';
                        const isRejected = approval.status === 'rejected';

                        return (
                            <div
                                key={index}
                                className={`admin-vote-chip ${isApproved ? 'vote-approved' : isRejected ? 'vote-rejected' : 'vote-pending'}`}
                            >
                                <span className="vote-status-icon">
                                    {isApproved && <IconCheck size={13} />}
                                    {isRejected && <IconX size={13} />}
                                    {!isApproved && !isRejected && <IconClock size={13} />}
                                </span>
                                <span className="vote-admin-email" title={approval.adminId?.email || 'Admin'}>
                                    {approval.adminId?.email || 'Admin'}
                                </span>
                                {approval.comments && (
                                    <span className="vote-comment" title={approval.comments}>
                                        "{approval.comments}"
                                    </span>
                                )}
                            </div>
                        );
                    })}
                </div>
            )}

            {isQuorumReached ? (
                <div className="quorum-banner quorum-banner-success">
                    <span className="quorum-badge-icon">✓</span>
                    <span>Majority quorum achieved — record verified and anchored to Ethereum blockchain.</span>
                </div>
            ) : rejectedCount > 0 ? (
                <div className="quorum-banner quorum-banner-rejected">
                    <span className="quorum-badge-icon">✕</span>
                    <span>{rejectedCount} admin vote(s) recorded against this submission.</span>
                </div>
            ) : (
                <div className="quorum-banner quorum-banner-pending">
                    <span className="quorum-badge-icon">⏳</span>
                    <span>Awaiting remaining admin reviews for majority consensus.</span>
                </div>
            )}
        </div>
    );
};

export default ApprovalProgress;
