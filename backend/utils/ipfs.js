const axios = require('axios');
const FormData = require('form-data');

/**
 * IPFS integration using Pinata (free service)
 * Uploads files to IPFS and returns CID
 */

const PINATA_API_URL = 'https://api.pinata.cloud';

/**
 * Upload file to IPFS via Pinata
 * @param {Buffer} fileBuffer - File buffer to upload
 * @param {String} fileName - Original file name
 * @returns {Object} - { cid, pinataUrl }
 */
const uploadToIPFS = async (fileBuffer, fileName) => {
    // Check if Pinata is configured
    if (!process.env.PINATA_JWT ||
        process.env.PINATA_JWT === 'your_pinata_jwt_token' ||
        process.env.PINATA_JWT.length < 50) {
        console.log('⚠️  Pinata not configured. Using local storage fallback.');

        // Return mock IPFS data for local storage
        const crypto = require('crypto');
        const mockCID = 'Qm' + crypto.randomBytes(22).toString('base64').replace(/[^a-zA-Z0-9]/g, '');

        return {
            cid: mockCID,
            pinataUrl: `/uploads/${fileName}`, // Local file path
            size: fileBuffer.length,
            timestamp: new Date().toISOString(),
            isLocal: true
        };
    }

    try {
        const formData = new FormData();
        formData.append('file', fileBuffer, fileName);

        const metadata = JSON.stringify({
            name: fileName,
            keyvalues: {
                uploadedBy: 'student-records-blockchain',
                timestamp: new Date().toISOString()
            }
        });
        formData.append('pinataMetadata', metadata);

        const options = JSON.stringify({
            cidVersion: 1
        });
        formData.append('pinataOptions', options);

        const response = await axios.post(
            `${PINATA_API_URL}/pinning/pinFileToIPFS`,
            formData,
            {
                maxBodyLength: 'Infinity',
                headers: {
                    'Content-Type': `multipart/form-data; boundary=${formData._boundary}`,
                    'Authorization': `Bearer ${process.env.PINATA_JWT}`
                }
            }
        );

        console.log(`✓ File uploaded to IPFS: ${response.data.IpfsHash}`);

        return {
            cid: response.data.IpfsHash,
            pinataUrl: `https://ipfs.io/ipfs/${response.data.IpfsHash}`,
            size: response.data.PinSize,
            timestamp: response.data.Timestamp,
            isLocal: false
        };
    } catch (error) {
        console.error('Error uploading to IPFS:', error.response?.data || error.message);
        console.log('⚠️  Falling back to local storage');

        // Fallback to local storage
        const crypto = require('crypto');
        const mockCID = 'Qm' + crypto.randomBytes(22).toString('base64').replace(/[^a-zA-Z0-9]/g, '');

        return {
            cid: mockCID,
            pinataUrl: `/uploads/${fileName}`,
            size: fileBuffer.length,
            timestamp: new Date().toISOString(),
            isLocal: true
        };
    }
};

/**
 * Retrieve file from IPFS via public IPFS gateway
 * @param {String} cid - IPFS CID
 * @returns {String} - Gateway URL
 */
const getIPFSUrl = (cid) => {
    if (!cid) return null;
    return `https://ipfs.io/ipfs/${cid}`;
};

/**
 * Unpin file from Pinata (optional cleanup)
 * @param {String} cid - IPFS CID to unpin
 */
const unpinFromIPFS = async (cid) => {
    try {
        await axios.delete(
            `${PINATA_API_URL}/pinning/unpin/${cid}`,
            {
                headers: {
                    'Authorization': `Bearer ${process.env.PINATA_JWT}`
                }
            }
        );
        return true;
    } catch (error) {
        console.error('Error unpinning from IPFS:', error.response?.data || error.message);
        return false;
    }
};

module.exports = {
    uploadToIPFS,
    getIPFSUrl,
    unpinFromIPFS
};
