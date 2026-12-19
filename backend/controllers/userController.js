const asyncHandler = require('../utils/asyncHandler');
const { sendSuccess } = require('../utils/response');
const userService = require('../services/userService');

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
