const jwt = require('jsonwebtoken');
const env = require('../config/env');
const AppError = require('./AppError');

const JWT_ALGORITHM = 'HS256';

function assertJwtSecret() {
  if (!env.jwtSecret) {
    throw new AppError(
      'JWT_SECRET is not configured in environment variables.',
      500
    );
  }
}

/**
 * Generates a signed JWT for the given payload using HS256.
 */
function signToken(payload, options = {}) {
  assertJwtSecret();
  return jwt.sign(payload, env.jwtSecret, {
    algorithm: JWT_ALGORITHM,
    expiresIn: options.expiresIn || env.jwtExpiresIn,
  });
}

/**
 * Verifies and decodes a JWT string using an explicit algorithm allowlist.
 */
function verifyToken(token) {
  assertJwtSecret();
  if (typeof token !== 'string' || !token.trim()) {
    throw new AppError('Invalid authentication token', 401);
  }
  return jwt.verify(token, env.jwtSecret, {
    algorithms: [JWT_ALGORITHM],
  });
}

module.exports = {
  signToken,
  verifyToken,
  JWT_ALGORITHM,
};
