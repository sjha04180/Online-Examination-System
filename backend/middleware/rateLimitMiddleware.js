const { rateLimit } = require('express-rate-limit');
const env = require('../config/env');

function createRateLimiter({ windowMs, max, message }) {
  return rateLimit({
    windowMs,
    max,
    standardHeaders: true,
    legacyHeaders: false,
    handler(req, res) {
      res.status(429).json({
        success: false,
        message,
        code: 'RATE_LIMIT_EXCEEDED',
      });
    },
  });
}

const authRateLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: env.nodeEnv === 'production' ? 25 : 150,
  message: 'Too many authentication attempts. Please try again in a few minutes.',
});

const answerAutosaveRateLimiter = createRateLimiter({
  windowMs: 60 * 1000,
  max: env.nodeEnv === 'production' ? 180 : 600,
  message: 'Too many answer save requests. Please wait a moment and retry.',
});

module.exports = {
  authRateLimiter,
  answerAutosaveRateLimiter,
};
