const asyncHandler = require('../utils/asyncHandler');
const { sendSuccess } = require('../utils/response');
const authService = require('../services/authService');
const { recordAuditLog } = require('../services/auditService');

/**
 * POST /api/auth/register
 */
const register = asyncHandler(async (req, res) => {
  const { name, email, password, role } = req.body;
  const result = await authService.registerUser({ name, email, password, role });

  await recordAuditLog({
    actor: result.user,
    action: 'USER_REGISTERED',
    targetType: 'User',
    targetId: result.user.id,
    summary: `Registered ${result.user.role} account (${result.user.email})`,
    req,
  });

  return sendSuccess(res, {
    statusCode: 201,
    message: 'User registered successfully',
    data: result,
  });
});

/**
 * POST /api/auth/login
 */
const login = asyncHandler(async (req, res) => {
  const { email, password } = req.body;
  const result = await authService.loginUser({ email, password });

  await recordAuditLog({
    actor: result.user,
    action: 'USER_LOGIN',
    targetType: 'User',
    targetId: result.user.id,
    summary: `User signed in (${result.user.email})`,
    req,
  });

  return sendSuccess(res, {
    statusCode: 200,
    message: 'Login successful',
    data: result,
  });
});

/**
 * GET /api/auth/me
 */
const getMe = asyncHandler(async (req, res) => {
  return sendSuccess(res, {
    statusCode: 200,
    message: 'Authenticated user retrieved',
    data: {
      user: authService.formatUserResponse(req.user),
    },
  });
});

/**
 * PATCH /api/auth/me
 */
const updateMe = asyncHandler(async (req, res) => {
  const user = await authService.updateOwnProfile(req.user._id, {
    name: req.body.name,
  });

  await recordAuditLog({
    actor: req.user,
    action: 'PROFILE_UPDATED',
    targetType: 'User',
    targetId: req.user._id,
    summary: `Updated profile details (${req.user.email})`,
    req,
  });

  return sendSuccess(res, {
    statusCode: 200,
    message: 'Profile updated successfully',
    data: { user },
  });
});

/**
 * POST /api/auth/change-password
 */
const changePassword = asyncHandler(async (req, res) => {
  const result = await authService.changeOwnPassword(req.user._id, {
    currentPassword: req.body.currentPassword,
    newPassword: req.body.newPassword,
  });

  await recordAuditLog({
    actor: req.user,
    action: 'PASSWORD_CHANGED',
    targetType: 'User',
    targetId: req.user._id,
    summary: `Changed account password (${req.user.email})`,
    req,
  });

  return sendSuccess(res, {
    statusCode: 200,
    message: 'Password updated successfully',
    data: result,
  });
});

/**
 * POST /api/auth/logout
 * Stateless JWT logout confirmation; client discards the stored token.
 */
const logout = asyncHandler(async (req, res) => {
  return sendSuccess(res, {
    statusCode: 200,
    message: 'Logged out successfully',
    data: null,
  });
});

module.exports = {
  register,
  login,
  getMe,
  updateMe,
  changePassword,
  logout,
};
