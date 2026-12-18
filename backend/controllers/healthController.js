const env = require('../config/env');
const { getDatabaseStatus } = require('../config/db');

/**
 * GET /api/health
 * Reports API and MongoDB connection health status.
 */
function getHealthStatus(req, res) {
  const database = getDatabaseStatus();
  const isDbConnected = database.readyState === 1;

  res.status(200).json({
    success: true,
    message: 'Online Examination System API is running',
    data: {
      service: 'online-exam-system-backend',
      status: isDbConnected ? 'healthy' : 'degraded',
      environment: env.nodeEnv,
      uptimeSeconds: Math.floor(process.uptime()),
      timestamp: new Date().toISOString(),
      database,
    },
  });
}

module.exports = {
  getHealthStatus,
};
