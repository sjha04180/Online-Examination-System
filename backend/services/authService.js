const User = require('../models/User');
const env = require('../config/env');
const AppError = require('../utils/AppError');
const { signToken } = require('../utils/jwt');

function getAllowedSelfRegisterRoles() {
  return env.allowExaminerSelfRegistration
    ? ['candidate', 'examiner']
    : ['candidate'];
}

function formatUserResponse(user) {
  return {
    id: user._id,
    name: user.name,
    email: user.email,
    role: user.role,
    isActive: user.isActive,
    createdBy: user.createdBy || null,
    lastLoginAt: user.lastLoginAt || null,
    createdAt: user.createdAt,
    updatedAt: user.updatedAt,
  };
}

/**
 * Registers a new user account and returns the sanitized user plus JWT.
 * Public self-registration for 'admin' is always rejected.
 * 'examiner' self-registration follows env.allowExaminerSelfRegistration.
 */
async function registerUser({ name, email, password, role }) {
  if (typeof name !== 'string' || typeof email !== 'string' || typeof password !== 'string') {
    throw new AppError('Name, email, and password are required', 400);
  }

  const trimmedName = name.trim();
  const normalizedEmail = email.trim().toLowerCase();

  if (!trimmedName || !normalizedEmail || !password) {
    throw new AppError('Name, email, and password are required', 400);
  }

  const assignedRole = role ? String(role).trim().toLowerCase() : 'candidate';
  const allowedRoles = getAllowedSelfRegisterRoles();

  if (!allowedRoles.includes(assignedRole)) {
    const message =
      assignedRole === 'admin'
        ? 'Self-registration is not permitted for the admin role'
        : `Self-registration is only permitted for: ${allowedRoles.join(', ')}`;
    throw new AppError(message, 403, { code: 'ROLE_NOT_ALLOWED' });
  }

  const existingUser = await User.findOne({ email: normalizedEmail });
  if (existingUser) {
    throw new AppError('An account with this email already exists', 409, {
      code: 'EMAIL_EXISTS',
    });
  }

  const user = await User.create({
    name: trimmedName,
    email: normalizedEmail,
    password,
    role: assignedRole,
  });

  const token = signToken({ id: String(user._id), role: user.role });

  return {
    user: formatUserResponse(user),
    token,
  };
}

/**
 * Authenticates an existing user and returns the sanitized user plus JWT.
 */
async function loginUser({ email, password }) {
  if (typeof email !== 'string' || typeof password !== 'string' || !email.trim() || !password) {
    throw new AppError('Email and password are required', 400);
  }

  const normalizedEmail = email.trim().toLowerCase();
  const user = await User.findOne({ email: normalizedEmail }).select('+password');

  if (!user) {
    throw new AppError('Invalid email or password', 401, {
      code: 'INVALID_CREDENTIALS',
    });
  }

  if (!user.isActive) {
    throw new AppError('Account is deactivated. Contact an administrator.', 403, {
      code: 'ACCOUNT_DEACTIVATED',
    });
  }

  const isPasswordValid = await user.comparePassword(password);
  if (!isPasswordValid) {
    throw new AppError('Invalid email or password', 401, {
      code: 'INVALID_CREDENTIALS',
    });
  }

  user.lastLoginAt = new Date();
  await user.save();

  const token = signToken({ id: String(user._id), role: user.role });

  return {
    user: formatUserResponse(user),
    token,
  };
}

/**
 * Updates allowed self-service profile fields for the authenticated user.
 */
async function updateOwnProfile(userId, { name }) {
  const user = await User.findById(userId).select('-password');
  if (!user) {
    throw new AppError('User not found', 404);
  }

  user.name = String(name).trim();
  await user.save();

  return formatUserResponse(user);
}

/**
 * Verifies the user's current password, replaces it with a new hashed password,
 * records passwordChangedAt to invalidate older tokens, and returns a fresh JWT.
 */
async function changeOwnPassword(userId, { currentPassword, newPassword }) {
  const user = await User.findById(userId).select('+password');
  if (!user) {
    throw new AppError('User not found', 404);
  }

  const isPasswordValid = await user.comparePassword(currentPassword);
  if (!isPasswordValid) {
    throw new AppError('Current password is incorrect', 401, {
      code: 'INVALID_CREDENTIALS',
    });
  }

  user.password = newPassword;
  user.passwordChangedAt = new Date();
  await user.save();

  const token = signToken({ id: String(user._id), role: user.role });

  return {
    user: formatUserResponse(user),
    token,
  };
}

module.exports = {
  registerUser,
  loginUser,
  updateOwnProfile,
  changeOwnPassword,
  formatUserResponse,
  getAllowedSelfRegisterRoles,
};
