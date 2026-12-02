const crypto = require('crypto');

/**
 * Generate SHA-256 hash of file buffer
 * Used for duplicate detection and blockchain storage
 */
const generateFileHash = (fileBuffer) => {
    return crypto
        .createHash('sha256')
        .update(fileBuffer)
        .digest('hex');
};

module.exports = { generateFileHash };
