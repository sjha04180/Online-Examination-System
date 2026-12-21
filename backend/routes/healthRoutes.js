const express = require('express');
const {
  getHealthStatus,
  getReadinessStatus,
  getPublicStats,
} = require('../controllers/healthController');
const asyncHandler = require('../utils/asyncHandler');

const router = express.Router();

router.get('/', getHealthStatus);
router.get('/ready', getReadinessStatus);
router.get('/stats', asyncHandler(getPublicStats));

module.exports = router;
