require('dotenv').config();
const express = require('express');
const cors = require('cors');
const path = require('path');
const os = require('os');
const connectDB = require('./config/db');

// Import routes
const authRoutes = require('./routes/auth');
const resendVerificationRoutes = require('./routes/resendVerification');
const organizationRoutes = require('./routes/organization');
const superAdminRoutes = require('./routes/superAdmin');
const orgAdminRoutes = require('./routes/orgAdmin');
const studentRoutes = require('./routes/student');
const verificationRoutes = require('./routes/verification');
const blockchainService = require('./utils/blockchainService');
const blockchainQueue = require('./utils/blockchainQueue');

// Initialize express app
const app = express();

// Connect to database
connectDB();

// Middleware
app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use('/uploads', express.static(path.join(__dirname, 'uploads')));

// Request logging middleware
app.use((req, res, next) => {
    console.log(`${new Date().toISOString()} - ${req.method} ${req.path}`);
    next();
});

// Routes
app.use('/api/auth', authRoutes);
app.use('/api/auth', resendVerificationRoutes);
app.use('/api/organizations', organizationRoutes);
app.use('/api/super-admin', superAdminRoutes);
app.use('/api/org-admin', orgAdminRoutes);
app.use('/api/student', studentRoutes);
app.use('/api/verify', verificationRoutes);

// Network IP resolution for mobile QR code reachability
function getLocalNetworkIp() {
    try {
        const interfaces = os.networkInterfaces();
        for (const name of Object.keys(interfaces)) {
            for (const iface of interfaces[name]) {
                if (iface.family === 'IPv4' && !iface.internal) {
                    return iface.address;
                }
            }
        }
    } catch (e) {
        console.error('Error detecting network IP:', e);
    }
    return '127.0.0.1';
}

app.get('/api/network-ip', (req, res) => {
    res.json({
        success: true,
        networkIp: getLocalNetworkIp()
    });
});

// Health check route
app.get('/health', (req, res) => {
    res.status(200).json({
        success: true,
        message: 'Server is running',
        networkIp: getLocalNetworkIp(),
        timestamp: new Date().toISOString()
    });
});

// 404 handler
app.use((req, res) => {
    res.status(404).json({
        success: false,
        message: 'Route not found'
    });
});

// Global error handler
app.use((err, req, res, next) => {
    console.error('Error:', err);
    res.status(err.status || 500).json({
        success: false,
        message: err.message || 'Internal server error',
        error: process.env.NODE_ENV === 'development' ? err : {}
    });
});

const DEFAULT_PORT = Number(process.env.PORT) || 5000;
const MAX_PORT_ATTEMPTS = 10;

function startServer(port, attemptsLeft) {
    const server = app.listen(port, () => {
        console.log(`
╔═══════════════════════════════════════════════════════════╗
║   Student Academic Records Blockchain System - Backend   ║
║                                                           ║
║   Server running on port ${port}                            ║
║   Environment: ${process.env.NODE_ENV || 'development'}                              ║
║   Database: ${process.env.MONGODB_URI ? 'Connected' : 'Not configured'}                                    ║
║                                                           ║
║   API Documentation: http://localhost:${port}/health         ║
╚═══════════════════════════════════════════════════════════╝
  `);

  blockchainService.initialize()
      .then((connected) => {
          if (!connected || blockchainQueue.getQueueSize() === 0) {
              return;
          }
          return blockchainService.loadContract()
              .then(() => blockchainQueue.processQueue(blockchainService))
              .then((result) => console.log('Blockchain queue recovery:', result));
      })
      .catch((error) => console.error('Blockchain queue recovery failed:', error.message));
    });

    server.on('error', (err) => {
        if (err.code === 'EADDRINUSE' && attemptsLeft > 1) {
            const nextPort = port + 1;
            console.warn(`Port ${port} is in use. Retrying on port ${nextPort}...`);
            startServer(nextPort, attemptsLeft - 1);
            return;
        }

        console.error('Failed to start server:', err.message);
        process.exit(1);
    });
}

startServer(DEFAULT_PORT, MAX_PORT_ATTEMPTS);

module.exports = app;
