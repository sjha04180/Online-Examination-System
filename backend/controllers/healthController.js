const env = require('../config/env');
const { getDatabaseStatus, isDatabaseConnected } = require('../config/db');
const { sendSuccess } = require('../utils/response');
const Exam = require('../models/Exam');
const Question = require('../models/Question');
const Attempt = require('../models/Attempt');
const User = require('../models/User');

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

/**
 * GET /api/health/stats
 * Public, non-sensitive aggregate database metrics for the landing page.
 */
async function getPublicStats(req, res) {
  if (!isDatabaseConnected()) {
    return sendSuccess(res, {
      statusCode: 200,
      message: 'Platform metrics unavailable while database is disconnected',
      data: {
        connected: false,
        publishedExams: 0,
        activeQuestions: 0,
        submittedAttempts: 0,
        registeredUsers: 0,
      },
    });
  }

  const [publishedExams, activeQuestions, submittedAttempts, registeredUsers] =
    await Promise.all([
      Exam.countDocuments({ status: 'published' }),
      Question.countDocuments({ archivedAt: null }),
      Attempt.countDocuments({
        status: { $in: ['submitted', 'auto_submitted', 'evaluated'] },
      }),
      User.countDocuments({ isActive: true }),
    ]);

  return sendSuccess(res, {
    statusCode: 200,
    message: 'Public platform statistics retrieved',
    data: {
      connected: true,
      publishedExams,
      activeQuestions,
      submittedAttempts,
      registeredUsers,
    },
  });
}

module.exports = {
  getHealthStatus,
  getReadinessStatus,
  getPublicStats,
};
