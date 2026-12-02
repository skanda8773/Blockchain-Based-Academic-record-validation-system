import React from 'react';
import { IconArrowRight, IconBuilding, IconClock, IconCheckCircle, IconAlertCircle } from './Icons';
import './MigrationStatus.css';

const TRANSFER_LABELS = {
    mid_degree: 'Mid-Degree College Transfer',
    higher_studies: 'Post-Completion / Higher Studies',
    college_merger: 'Whole-College Merger / Consolidation',
    admin_relocation: 'College Admin Relocation'
};

const MigrationStatus = ({ migration, userType }) => {
    if (!migration) {
        return null;
    }

    const getStatusConfig = (status) => {
        switch (status) {
            case 'approved':
                return {
                    className: 'badge-success',
                    icon: <IconCheckCircle size={14} />,
                    label: 'Approved'
                };
            case 'rejected':
                return {
                    className: 'badge-danger',
                    icon: <IconAlertCircle size={14} />,
                    label: 'Rejected'
                };
            default:
                return {
                    className: 'badge-warning',
                    icon: <IconClock size={14} />,
                    label: 'Pending Approval'
                };
        }
    };

    const statusBadge = getStatusConfig(migration.status);
    const approvedCount = migration.approvals?.filter(a => a.status === 'approved').length || 0;
    const requiredCount = migration.requiredApprovals || 1;
    const progressPercent = Math.min(Math.round((approvedCount / requiredCount) * 100), 100);
    const transferTitle = TRANSFER_LABELS[migration.transferCategory || migration.migrationType] || 'College-to-College Migration';

    return (
        <div className="migration-status-card card">
            <div className="migration-card-header">
                <div className="migration-title-row">
                    <IconBuilding size={20} className="text-primary-light" />
                    <div>
                        <h3 style={{ margin: 0 }}>{transferTitle}</h3>
                        <span style={{ fontSize: '0.775rem', color: 'var(--color-text-muted)' }}>
                            VTU Affiliated College Network
                        </span>
                    </div>
                </div>
                <span className={`badge ${statusBadge.className}`}>
                    {statusBadge.icon}
                    <span>{statusBadge.label}</span>
                </span>
            </div>

            <div className="migration-route-box">
                <div className="route-node">
                    <span className="route-node-label">Origin College</span>
                    <h4 className="route-org-name">{migration.sourceOrganizationId?.name || 'Source College'}</h4>
                    <span className="route-branch-tag">
                        Code: {migration.sourceOrganizationId?.code || migration.sourceBranchId?.code || 'N/A'}
                    </span>
                </div>

                <div className="route-connector">
                    <div className="route-connector-line"></div>
                    <div className="route-connector-icon">
                        <IconArrowRight size={20} />
                    </div>
                </div>

                <div className="route-node">
                    <span className="route-node-label">Destination College</span>
                    <h4 className="route-org-name">{migration.destinationOrganizationId?.name || 'Destination College'}</h4>
                    <span className="route-branch-tag route-destination-tag">
                        Code: {migration.destinationOrganizationId?.code || migration.destinationBranchId?.code || 'N/A'}
                    </span>
                </div>
            </div>

            <div className="migration-meta-grid">
                <div className="meta-card">
                    <span className="meta-label">Reason for Request</span>
                    <p className="meta-value">{migration.reason || 'No specific reason provided'}</p>
                </div>

                {migration.newDepartment && (
                    <div className="meta-card">
                        <span className="meta-label">Target Department / Program</span>
                        <p className="meta-value">{migration.newDepartment}</p>
                    </div>
                )}

                {migration.newUsn && (
                    <div className="meta-card">
                        <span className="meta-label">New USN (Requested)</span>
                        <p className="meta-value font-mono">{migration.newUsn}</p>
                    </div>
                )}

                <div className="meta-card">
                    <span className="meta-label">Submission Date</span>
                    <p className="meta-value font-mono">
                        {new Date(migration.createdAt).toLocaleDateString(undefined, {
                            year: 'numeric',
                            month: 'short',
                            day: 'numeric'
                        })}
                    </p>
                </div>

                {migration.processedAt && (
                    <div className="meta-card">
                        <span className="meta-label">Processed Date</span>
                        <p className="meta-value font-mono">
                            {new Date(migration.processedAt).toLocaleDateString(undefined, {
                                year: 'numeric',
                                month: 'short',
                                day: 'numeric'
                            })}
                        </p>
                    </div>
                )}
            </div>

            {migration.migrationSummary && migration.status === 'approved' && (
                <div style={{
                    marginTop: '1rem',
                    padding: '0.85rem 1rem',
                    background: 'rgba(16, 185, 129, 0.08)',
                    border: '1px solid rgba(16, 185, 129, 0.25)',
                    borderRadius: 'var(--radius-md)',
                    fontSize: '0.85rem',
                    color: '#a7f3d0'
                }}>
                    <strong>VTU Migration Summary:</strong> Shifted {migration.migrationSummary.studentsShifted} student(s) and {migration.migrationSummary.recordsShifted} academic record(s). {migration.migrationSummary.notes}
                </div>
            )}

            {userType === 'student' && migration.status === 'pending' && migration.approvals && (
                <div className="migration-quorum-progress">
                    <div className="flex-between">
                        <span className="progress-label">Destination College Admin Approval</span>
                        <span className="progress-count">{approvedCount} of {requiredCount} Approval(s) Required</span>
                    </div>
                    <div className="progress-bar">
                        <div
                            className="progress-fill"
                            style={{ width: `${progressPercent}%` }}
                        />
                    </div>
                </div>
            )}

            {userType === 'org_admin' && migration.status === 'pending' && (
                <div className="migration-notice-banner">
                    <IconClock size={16} />
                    <span>Awaiting VTU (Super Admin) review and approval to execute data transfer.</span>
                </div>
            )}
        </div>
    );
};

export default MigrationStatus;
