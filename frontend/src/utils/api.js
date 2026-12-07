import axios from 'axios';

// Dynamically resolve API URL so that localhost testing is never broken by an outdated IP
const resolveApiBaseUrl = () => {
    if (typeof window !== 'undefined') {
        const hostname = window.location.hostname;
        if (hostname === 'localhost' || hostname === '127.0.0.1') {
            return 'http://localhost:5001/api';
        }
        // If accessed via LAN IP on local Wi-Fi (e.g. 192.168.x.x:3000), use that same IP on port 5001
        return `${window.location.protocol}//${hostname}:5001/api`;
    }
    return process.env.REACT_APP_API_URL || 'http://localhost:5001/api';
};

export const API_BASE_URL = resolveApiBaseUrl();

const api = axios.create({
    baseURL: API_BASE_URL,
    timeout: 12000, // 12s timeout to prevent hanging forever on 'Authenticating...'
    headers: {
        'Content-Type': 'application/json'
    }
});

// Add token to requests
api.interceptors.request.use(
    (config) => {
        const token = localStorage.getItem('token');
        if (token) {
            config.headers.Authorization = `Bearer ${token}`;
        }
        return config;
    },
    (error) => {
        return Promise.reject(error);
    }
);

// Handle response errors
api.interceptors.response.use(
    (response) => response,
    (error) => {
        if (error.response?.status === 401) {
            localStorage.removeItem('token');
            localStorage.removeItem('user');
            window.location.href = '/login';
        }
        return Promise.reject(error);
    }
);

export const getDocumentUrl = (recordId, download = false) => {
    if (!recordId) return '#';
    return `${API_BASE_URL}/verify/document/${recordId}${download ? '?download=1' : ''}`;
};

export const getRecordDownloadUrl = (record) => {
    const id = record?.certificateId || record?._id;
    if (!id) return '#';
    return getDocumentUrl(id, true);
};

export const getPendingFileUrl = (tempFilePath) => {
    if (!tempFilePath) return '#';
    return `${API_BASE_URL}/student/pending-files/${tempFilePath}`;
};

export const getIPFSGatewayUrl = (cid) => {
    if (!cid) return '#';
    return `https://ipfs.io/ipfs/${cid}`;
};

export const getRecordDocumentUrl = (record) => {
    if (!record) return '#';
    if (record.ipfsCid) {
        return `https://ipfs.io/ipfs/${record.ipfsCid}`;
    }
    if (record.ipfsUrl) {
        return record.ipfsUrl;
    }
    return getDocumentUrl(record.certificateId || record._id);
};

export const getMobileReachableUrl = (path = '') => {
    try {
        const protocol = window.location.protocol;
        const port = window.location.port ? `:${window.location.port}` : '';
        let hostname = window.location.hostname;

        if (hostname === 'localhost' || hostname === '127.0.0.1') {
            const cachedIp = sessionStorage.getItem('lan_network_ip');
            if (cachedIp && cachedIp !== 'localhost' && cachedIp !== '127.0.0.1') {
                hostname = cachedIp;
            }
        }

        const cleanPath = path.startsWith('/') ? path : `/${path}`;
        return `${protocol}//${hostname}${port}${cleanPath}`;
    } catch (e) {
        return window.location.href;
    }
};

// Auto-fetch LAN IP in background when testing locally
if (typeof window !== 'undefined' && (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1')) {
    api.get('/network-ip')
        .then(res => {
            if (res.data?.networkIp && res.data.networkIp !== '127.0.0.1') {
                sessionStorage.setItem('lan_network_ip', res.data.networkIp);
            }
        })
        .catch(() => {});
}

export default api;
