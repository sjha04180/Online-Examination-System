const User = require('../models/User');
const { USER_ROLES } = require('../models/User');
const AppError = require('../utils/AppError');
const { formatUserResponse } = require('./authService');

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function parsePositiveInt(raw, fallback, max, label) {
  if (raw === undefined || raw === '') return fallback;
  if (typeof raw !== 'string' || !/^[1-9]\d{0,4}$/.test(raw)) {
    throw new AppError(`Invalid ${label} parameter`, 400, { code: 'INVALID_QUERY' });
  }
  const value = Number(raw);
  if (value > max) {
    throw new AppError(`${label} cannot exceed ${max}`, 400, { code: 'INVALID_QUERY' });
  }
  return value;
}

/**
 * Lists users with safe filters and pagination (admin only).
 */
async function listUsers(query = {}) {
  const filter = {};

  if (query.role !== undefined && query.role !== '') {
    if (typeof query.role !== 'string' || !USER_ROLES.includes(query.role.toLowerCase())) {
      throw new AppError(`Invalid role filter. Expected: ${USER_ROLES.join(', ')}`, 400);
    }
    filter.role = query.role.toLowerCase();
  }

  if (query.isActive !== undefined && query.isActive !== '') {
    if (query.isActive !== 'true' && query.isActive !== 'false') {
      throw new AppError('Invalid isActive filter. Expected true or false', 400);
    }
    filter.isActive = query.isActive === 'true';
  }

  if (query.q !== undefined && query.q !== '') {
    if (typeof query.q !== 'string' || query.q.length > 100) {
      throw new AppError('Invalid search query', 400);
    }
    const pattern = escapeRegex(query.q.trim());
    if (pattern) {
      filter.$or = [
        { name: { $regex: pattern, $options: 'i' } },
        { email: { $regex: pattern, $options: 'i' } },
      ];
    }
  }

  const page = parsePositiveInt(query.page, 1, 10000, 'page');
  const limit = parsePositiveInt(query.limit, 20, 100, 'limit');

  const [users, total] = await Promise.all([
    User.find(filter)
      .select('-password')
      .sort({ createdAt: -1, _id: -1 })
      .skip((page - 1) * limit)
      .limit(limit),
    User.countDocuments(filter),
  ]);

  return {
    users: users.map(formatUserResponse),
    pagination: {
      page,
      limit,
      total,
      hasNext: page * limit < total,
    },
  };
}

/**
 * Retrieves a single sanitized user record.
 */
async function getUserById(userId) {
  const user = await User.findById(userId).select('-password');
  if (!user) {
    throw new AppError('User not found', 404);
  }
  return formatUserResponse(user);
}

/**
 * Provisions a new user account on behalf of an administrator.
 */
async function createUserAsAdmin({ name, email, password, role, isActive }, adminId) {
  const normalizedEmail = email.trim().toLowerCase();
  const existing = await User.findOne({ email: normalizedEmail });
  if (existing) {
    throw new AppError('An account with this email already exists', 409, {
      code: 'EMAIL_EXISTS',
    });
  }

  const user = await User.create({
    name: name.trim(),
    email: normalizedEmail,
    password,
    role,
    isActive,
    createdBy: adminId,
  });

  return formatUserResponse(user);
}

/**
 * Updates name, role, or active status for a user (admin only).
 * Guards against an admin accidentally locking out or demoting themselves.
 */
async function updateUserAsAdmin(targetUserId, updates, actingAdminId) {
  const user = await User.findById(targetUserId).select('-password');
  if (!user) {
    throw new AppError('User not found', 404);
  }

  const isSelf = String(user._id) === String(actingAdminId);
  if (isSelf && updates.isActive === false) {
    throw new AppError('Administrators cannot deactivate their own account', 409, {
      code: 'SELF_LOCKOUT_PREVENTED',
    });
  }
  if (isSelf && updates.role !== undefined && updates.role !== 'admin') {
    throw new AppError('Administrators cannot remove their own admin role', 409, {
      code: 'SELF_DEMOTION_PREVENTED',
    });
  }

  if (updates.name !== undefined) {
    user.name = updates.name.trim();
  }
  if (updates.role !== undefined) {
    user.role = updates.role;
  }
  if (updates.isActive !== undefined) {
    user.isActive = updates.isActive;
  }

  await user.save();
  return formatUserResponse(user);
}

module.exports = {
  listUsers,
  getUserById,
  createUserAsAdmin,
  updateUserAsAdmin,
};
