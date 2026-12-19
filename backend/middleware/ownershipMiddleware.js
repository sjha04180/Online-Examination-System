const mongoose = require('mongoose');
const AppError = require('../utils/AppError');
const asyncHandler = require('../utils/asyncHandler');

/**
 * Extracts a comparable string ID from either a raw ObjectId/string or a
 * populated Mongoose document.
 */
function toIdString(value) {
  if (!value) return null;
  if (typeof value === 'object' && value._id) {
    return String(value._id);
  }
  return String(value);
}

/**
 * Checks whether the given user owns the target document via ownerField.
 */
function isOwner(resource, user, ownerField = 'createdBy') {
  if (!resource || !user) return false;
  const ownerId = toIdString(resource[ownerField]);
  const userId = toIdString(user._id || user.id);
  return Boolean(ownerId && userId && ownerId === userId);
}

/**
 * Builds a MongoDB ownership filter for list/detail queries.
 * Admins receive an empty filter (full scope); non-admins are scoped to ownerField.
 */
function buildOwnerScope(user, ownerField = 'createdBy') {
  if (!user) {
    throw new AppError('Authentication required before building ownership scope', 401);
  }
  if (user.role === 'admin') {
    return {};
  }
  return { [ownerField]: user._id || user.id };
}

/**
 * Restricts route access to the target user themselves or an administrator.
 */
function requireSelfOrAdmin(paramName = 'id') {
  return function selfOrAdminGuard(req, res, next) {
    if (!req.user) {
      return next(new AppError('Authentication required', 401));
    }

    const targetId = req.params[paramName];
    if (!mongoose.Types.ObjectId.isValid(targetId)) {
      return next(new AppError(`Invalid ${paramName} identifier`, 400));
    }

    if (req.user.role === 'admin' || toIdString(req.user._id || req.user.id) === String(targetId)) {
      return next();
    }

    return next(new AppError('Forbidden: you can only access your own account', 403));
  };
}

/**
 * Loads a resource by route parameter and allows access only to the owner or an admin.
 * Attaches the loaded document to req.resource for downstream handlers.
 */
function requireOwnershipOrAdmin({
  Model,
  paramName = 'id',
  ownerField = 'createdBy',
  resourceName = 'Resource',
  select = '',
  notFoundMessage,
  forbiddenMessage,
}) {
  return asyncHandler(async (req, res, next) => {
    if (!req.user) {
      throw new AppError('Authentication required', 401);
    }

    const targetId = req.params[paramName];
    if (!mongoose.Types.ObjectId.isValid(targetId)) {
      throw new AppError(`Invalid ${paramName} identifier`, 400);
    }

    let query = Model.findById(targetId);
    if (select && typeof query.select === 'function') {
      query = query.select(select);
    }

    const resource = await query;
    if (!resource) {
      throw new AppError(notFoundMessage || `${resourceName} not found`, 404);
    }

    if (req.user.role !== 'admin' && !isOwner(resource, req.user, ownerField)) {
      throw new AppError(
        forbiddenMessage || `Forbidden: you do not have access to this ${resourceName.toLowerCase()}`,
        403
      );
    }

    req.resource = resource;
    next();
  });
}

module.exports = {
  isOwner,
  buildOwnerScope,
  requireSelfOrAdmin,
  requireOwnershipOrAdmin,
  toIdString,
};
