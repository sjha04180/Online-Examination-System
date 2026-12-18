const jwt = require('jsonwebtoken');
const env = require('../config/env');
const AppError = require('./AppError');

function assertJwtSecret() {
  if (!env.jwtSecret) {
    throw new AppError(
      'JWT_SECRET is not configured in environment variables.',
      500
    );
  }
}

/**
 * Generates a signed JWT for the given payload.
 */
function signToken(payload) {
  assertJwtSecret();
  return jwt.sign(payload, env.jwtSecret, {
    expiresIn: env.jwtExpiresIn,
  });
}

/**
 * Verifies and decodes a JWT string.
 */
function verifyToken(token) {
  assertJwtSecret();
  return jwt.verify(token, env.jwtSecret);
}

module.exports = {
  signToken,
  verifyToken,
};
