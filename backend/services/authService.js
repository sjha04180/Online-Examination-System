const User = require('../models/User');
const AppError = require('../utils/AppError');
const { signToken } = require('../utils/jwt');

const SELF_REGISTER_ROLES = ['candidate', 'examiner'];

function formatUserResponse(user) {
  return {
    id: user._id,
    name: user.name,
    email: user.email,
    role: user.role,
    isActive: user.isActive,
    lastLoginAt: user.lastLoginAt,
    createdAt: user.createdAt,
  };
}

/**
 * Registers a new user account and returns the sanitized user plus JWT.
 */
async function registerUser({ name, email, password, role }) {
  if (!name || !email || !password) {
    throw new AppError('Name, email, and password are required', 400);
  }

  const assignedRole = role ? String(role).toLowerCase() : 'candidate';
  if (!SELF_REGISTER_ROLES.includes(assignedRole)) {
    throw new AppError(
      'Self-registration is only permitted for candidate or examiner roles',
      403
    );
  }

  const existingUser = await User.findOne({ email: String(email).toLowerCase() });
  if (existingUser) {
    throw new AppError('An account with this email already exists', 409);
  }

  const user = await User.create({
    name,
    email,
    password,
    role: assignedRole,
  });

  const token = signToken({ id: user._id, role: user.role });

  return {
    user: formatUserResponse(user),
    token,
  };
}

/**
 * Authenticates an existing user and returns the sanitized user plus JWT.
 */
async function loginUser({ email, password }) {
  if (!email || !password) {
    throw new AppError('Email and password are required', 400);
  }

  const user = await User.findOne({ email: String(email).toLowerCase() }).select(
    '+password'
  );

  if (!user) {
    throw new AppError('Invalid email or password', 401);
  }

  if (!user.isActive) {
    throw new AppError('Account is deactivated. Contact an administrator.', 403);
  }

  const isPasswordValid = await user.comparePassword(password);
  if (!isPasswordValid) {
    throw new AppError('Invalid email or password', 401);
  }

  user.lastLoginAt = new Date();
  await user.save();

  const token = signToken({ id: user._id, role: user.role });

  return {
    user: formatUserResponse(user),
    token,
  };
}

module.exports = {
  registerUser,
  loginUser,
  formatUserResponse,
};
