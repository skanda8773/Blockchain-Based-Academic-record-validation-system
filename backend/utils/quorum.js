/**
 * Quorum calculation utility for sloppy quorum (majority vote)
 * Calculates the minimum number of approvals needed for majority (>50%)
 */

const calculateRequiredApprovals = (totalAdmins) => {
    if (totalAdmins === 0) {
        return 0;
    }
    // For majority, we need more than 50%
    // Math.ceil ensures we round up (e.g., 3 admins needs 2, 4 admins needs 3)
    return Math.ceil(totalAdmins / 2);
};

const hasReachedQuorum = (approvalCount, totalAdmins) => {
    const required = calculateRequiredApprovals(totalAdmins);
    return approvalCount >= required;
};

const hasReachedRejectionQuorum = (rejectionCount, totalAdmins) => {
    const required = calculateRequiredApprovals(totalAdmins);
    return rejectionCount >= required;
};

module.exports = {
    calculateRequiredApprovals,
    hasReachedQuorum,
    hasReachedRejectionQuorum
};
