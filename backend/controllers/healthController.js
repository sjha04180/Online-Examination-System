const env = require('../config/env');
const { getDatabaseStatus, isDatabaseConnected } = require('../config/db');
const { sendSuccess } = require('../utils/response');

function buildHealthPayload() {
  const database = getDatabaseStatus();
  const connected = isDatabaseConnected();

  return {
    connected,
    payload: {
      service: 'online-exam-system-backend',
      status: connected ? 'healthy' : 'degraded',
      environment: env.nodeEnv,
      uptimeSeconds: Math.floor(process.uptime()),
      timestamp: new Date().toISOString(),
      database,
    },
  };
}

/**
 * GET /api/health
 * Reports API and MongoDB connection health status.
 */
function getHealthStatus(req, res) {
  const { payload } = buildHealthPayload();

  return sendSuccess(res, {
    statusCode: 200,
    message: 'Online Examination System API is running',
    data: payload,
  });
}

/**
 * GET /api/health/ready
 * Readiness probe returning 503 when MongoDB is disconnected.
 */
function getReadinessStatus(req, res) {
  const { connected, payload } = buildHealthPayload();

  if (!connected) {
    return res.status(503).json({
      success: false,
      message: 'Database service is not ready',
      data: payload,
    });
  }

  return sendSuccess(res, {
    statusCode: 200,
    message: 'Service is ready',
    data: payload,
  });
}

module.exports = {
  getHealthStatus,
  getReadinessStatus,
};
