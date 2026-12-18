const AppError = require('../utils/AppError');

/**
 * Restricts route access to users whose role is included in allowedRoles.
 * Usage: authorize('admin', 'examiner')
 */
function authorize(...allowedRoles) {
  return function roleGuard(req, res, next) {
    if (!req.user) {
      return next(new AppError('Authentication required before role check', 401));
    }

    if (!allowedRoles.includes(req.user.role)) {
      return next(
        new AppError(
          `Forbidden: role '${req.user.role}' does not have access to this resource`,
          403
        )
      );
    }

    return next();
  };
}

module.exports = {
  authorize,
};
