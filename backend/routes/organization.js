const express = require('express');
const router = express.Router();
const Organization = require('../models/Organization');
const Branch = require('../models/Branch');
const { protect } = require('../middleware/auth');
const { authorize } = require('../middleware/roleCheck');

/**
 * @route   GET /api/organizations/public
 * @desc    Get active VTU-approved colleges (public list for registration)
 * @access  Public
 */
router.get('/public', async (req, res) => {
    try {
        const colleges = await Organization.find({ status: { $in: ['active', null] } })
            .select('_id name code description status')
            .sort({ name: 1 })
            .lean();

        res.status(200).json({
            success: true,
            count: colleges.length,
            data: colleges
        });
    } catch (error) {
        console.error('Get public colleges error:', error);
        res.status(500).json({
            success: false,
            message: 'Error fetching approved colleges'
        });
    }
});

/**
 * @route   GET /api/organizations
 * @desc    Get all colleges (filters to active by default unless includeAll=true)
 * @access  Private
 */
router.get('/', protect, async (req, res) => {
    try {
        const includeAll = req.query.includeAll === 'true';
        const filter = includeAll ? {} : { status: { $in: ['active', null] } };
        const organizations = await Organization.find(filter)
            .populate('migratedTo', 'name code')
            .sort({ name: 1 });

        res.status(200).json({
            success: true,
            count: organizations.length,
            data: organizations
        });
    } catch (error) {
        console.error('Get organizations error:', error);
        res.status(500).json({
            success: false,
            message: 'Error fetching organizations',
            error: error.message
        });
    }
});

/**
 * @route   GET /api/organizations/:orgId/branches
 * @desc    Get branches for an organization
 * @access  Private
 */
router.get('/:orgId/branches', protect, async (req, res) => {
    try {
        const { orgId } = req.params;

        const branches = await Branch.find({ organizationId: orgId })
            .populate('admins', 'email')
            .sort({ name: 1 });

        res.status(200).json({
            success: true,
            count: branches.length,
            data: branches
        });
    } catch (error) {
        console.error('Get branches error:', error);
        res.status(500).json({
            success: false,
            message: 'Error fetching branches',
            error: error.message
        });
    }
});

/**
 * @route   POST /api/organizations
 * @desc    Create new organization
 * @access  Private (Super Admin only)
 */
router.post('/', protect, authorize('super_admin'), async (req, res) => {
    try {
        const { name, code, description } = req.body;

        if (!name || !code) {
            return res.status(400).json({
                success: false,
                message: 'Please provide organization name and code'
            });
        }

        const organization = await Organization.create({
            name,
            code: code.toUpperCase(),
            description
        });

        res.status(201).json({
            success: true,
            message: 'Organization created successfully',
            data: organization
        });
    } catch (error) {
        if (error.code === 11000) {
            return res.status(400).json({
                success: false,
                message: 'Organization with this name or code already exists'
            });
        }
        console.error('Create organization error:', error);
        res.status(500).json({
            success: false,
            message: 'Error creating organization',
            error: error.message
        });
    }
});

/**
 * @route   POST /api/organizations/:orgId/branches
 * @desc    Create new branch
 * @access  Private (Super Admin only)
 */
router.post('/:orgId/branches', protect, authorize('super_admin'), async (req, res) => {
    try {
        const { orgId } = req.params;
        const { name, code, description } = req.body;

        if (!name || !code) {
            return res.status(400).json({
                success: false,
                message: 'Please provide branch name and code'
            });
        }

        // Verify organization exists
        const organization = await Organization.findById(orgId);
        if (!organization) {
            return res.status(404).json({
                success: false,
                message: 'Organization not found'
            });
        }

        const branch = await Branch.create({
            name,
            code: code.toUpperCase(),
            organizationId: orgId,
            description,
            admins: []
        });

        res.status(201).json({
            success: true,
            message: 'Branch created successfully',
            data: branch
        });
    } catch (error) {
        if (error.code === 11000) {
            return res.status(400).json({
                success: false,
                message: 'Branch with this code already exists in this organization'
            });
        }
        console.error('Create branch error:', error);
        res.status(500).json({
            success: false,
            message: 'Error creating branch',
            error: error.message
        });
    }
});

module.exports = router;
