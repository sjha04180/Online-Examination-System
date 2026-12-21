const asyncHandler = require('../utils/asyncHandler');
const { sendSuccess } = require('../utils/response');
const userService = require('../services/userService');
const { recordAuditLog } = require('../services/auditService');

/**
 * GET /api/users (admin only)
 */
const listUsers = asyncHandler(async (req, res) => {
  const { users, pagination } = await userService.listUsers(req.query);

  return sendSuccess(res, {
    statusCode: 200,
    message: 'Users retrieved successfully',
    data: { users },
    pagination,
  });
});

/**
 * POST /api/users (admin only)
 */
const createUser = asyncHandler(async (req, res) => {
  const user = await userService.createUserAsAdmin(req.body, req.user._id);

  await recordAuditLog({
    actor: req.user,
    action: 'USER_CREATED',
    targetType: 'User',
    targetId: user.id,
    summary: `Admin created ${user.role} account (${user.email})`,
    req,
  });

  return sendSuccess(res, {
    statusCode: 201,
    message: 'User created successfully',
    data: { user },
  });
});

/**
 * GET /api/users/:id (admin or account owner)
 */
const getUser = asyncHandler(async (req, res) => {
  const user = await userService.getUserById(req.params.id);

  return sendSuccess(res, {
    statusCode: 200,
    message: 'User retrieved successfully',
    data: { user },
  });
});

/**
 * PATCH /api/users/:id (admin only)
 */
const updateUser = asyncHandler(async (req, res) => {
  const user = await userService.updateUserAsAdmin(
    req.params.id,
    req.body,
    req.user._id
  );

  await recordAuditLog({
    actor: req.user,
    action: 'USER_UPDATED',
    targetType: 'User',
    targetId: user.id,
    summary: `Admin updated user ${user.email} (role: ${user.role}, active: ${user.isActive})`,
    metadata: { role: user.role, isActive: user.isActive },
    req,
  });

  return sendSuccess(res, {
    statusCode: 200,
    message: 'User updated successfully',
    data: { user },
  });
});

/**
 * PATCH /api/users/:id/status (admin only)
 */
const updateUserStatus = asyncHandler(async (req, res) => {
  const user = await userService.updateUserAsAdmin(
    req.params.id,
    { isActive: req.body.isActive },
    req.user._id
  );

  await recordAuditLog({
    actor: req.user,
    action: 'USER_STATUS_CHANGED',
    targetType: 'User',
    targetId: user.id,
    summary: `Admin ${user.isActive ? 'activated' : 'deactivated'} account (${user.email})`,
    metadata: { isActive: user.isActive },
    req,
  });

  return sendSuccess(res, {
    statusCode: 200,
    message: user.isActive ? 'User activated successfully' : 'User deactivated successfully',
    data: { user },
  });
});

module.exports = {
  listUsers,
  createUser,
  getUser,
  updateUser,
  updateUserStatus,
};
