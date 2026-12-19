const mongoose = require('mongoose');
const AppError = require('../utils/AppError');
const asyncHandler = require('../utils/asyncHandler');
const { verifyToken } = require('../utils/jwt');
const User = require('../models/User');

function extractBearerToken(authHeader) {
  if (typeof authHeader !== 'string') {
    return null;
  }

  const parts = authHeader.trim().split(/\s+/);
  if (parts.length !== 2 || parts[0] !== 'Bearer' || !parts[1]) {
    return null;
  }

  return parts[1];
}

/**
 * Verifies the Bearer JWT from the Authorization header and attaches req.user.
 */
const protect = asyncHandler(async (req, res, next) => {
  const token = extractBearerToken(req.headers.authorization);

  if (!token) {
    throw new AppError('Not authorized: missing authentication token', 401);
  }

  const decoded = verifyToken(token);

  if (!decoded || typeof decoded.id !== 'string' || !mongoose.Types.ObjectId.isValid(decoded.id)) {
    throw new AppError('Not authorized: invalid authentication token', 401);
  }

  const user = await User.findById(decoded.id).select('-password');
  if (!user) {
    throw new AppError('Not authorized: user no longer exists', 401);
  }

  if (!user.isActive) {
    throw new AppError('Account is deactivated. Contact an administrator.', 403);
  }

  // Reject tokens issued before the user's most recent password change.
  if (user.passwordChangedAt && typeof decoded.iat === 'number') {
    const changedAtSeconds = Math.floor(user.passwordChangedAt.getTime() / 1000);
    if (decoded.iat < changedAtSeconds) {
      throw new AppError(
        'Not authorized: password was recently changed. Please sign in again.',
        401
      );
    }
  }

  req.user = user;
  next();
});

module.exports = {
  protect,
  extractBearerToken,
};
