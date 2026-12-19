const mongoose = require('mongoose');
const AppError = require('../utils/AppError');
const { USER_ROLES } = require('../models/User');

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MIN_PASSWORD_LENGTH = 6;
const MAX_PASSWORD_LENGTH = 128;
const MAX_NAME_LENGTH = 100;

function isPlainObject(body) {
  return Boolean(body && typeof body === 'object' && !Array.isArray(body));
}

function createValidationError(errors) {
  const message = errors[0]?.message || 'Validation failed';
  return new AppError(message, 400, { code: 'VALIDATION_ERROR', errors });
}

function invalidBodyError() {
  return new AppError('Request body must be a JSON object', 400, {
    code: 'VALIDATION_ERROR',
  });
}

function validateNameField(rawName, errors, fieldName = 'name') {
  if (typeof rawName !== 'string' || !rawName.trim()) {
    errors.push({ field: fieldName, message: 'Name is required' });
    return undefined;
  }
  const trimmed = rawName.trim();
  if (trimmed.length < 2) {
    errors.push({ field: fieldName, message: 'Name must be at least 2 characters' });
    return undefined;
  }
  if (trimmed.length > MAX_NAME_LENGTH) {
    errors.push({
      field: fieldName,
      message: `Name cannot exceed ${MAX_NAME_LENGTH} characters`,
    });
    return undefined;
  }
  return trimmed;
}

function validateEmailField(rawEmail, errors) {
  if (typeof rawEmail !== 'string' || !rawEmail.trim()) {
    errors.push({ field: 'email', message: 'Email is required' });
    return undefined;
  }
  const normalized = rawEmail.trim().toLowerCase();
  if (normalized.length > 254 || !EMAIL_REGEX.test(normalized)) {
    errors.push({ field: 'email', message: 'Please provide a valid email address' });
    return undefined;
  }
  return normalized;
}

function validatePasswordField(rawPassword, errors, fieldName = 'password', label = 'Password') {
  if (typeof rawPassword !== 'string' || rawPassword.length === 0) {
    errors.push({ field: fieldName, message: `${label} is required` });
    return undefined;
  }
  if (rawPassword.length < MIN_PASSWORD_LENGTH) {
    errors.push({
      field: fieldName,
      message: `${label} must be at least ${MIN_PASSWORD_LENGTH} characters`,
    });
    return undefined;
  }
  if (rawPassword.length > MAX_PASSWORD_LENGTH) {
    errors.push({
      field: fieldName,
      message: `${label} cannot exceed ${MAX_PASSWORD_LENGTH} characters`,
    });
    return undefined;
  }
  return rawPassword;
}

/**
 * Validates that a route parameter is a well-formed MongoDB ObjectId.
 */
function validateObjectId(paramName = 'id') {
  return function objectIdGuard(req, res, next) {
    const value = req.params[paramName];
    if (typeof value !== 'string' || !mongoose.Types.ObjectId.isValid(value)) {
      return next(new AppError(`Invalid ${paramName} identifier`, 400, { code: 'INVALID_ID' }));
    }
    return next();
  };
}

function validateRegister(req, res, next) {
  if (!isPlainObject(req.body)) return next(invalidBodyError());
  const errors = [];

  const name = validateNameField(req.body.name, errors);
  const email = validateEmailField(req.body.email, errors);
  const password = validatePasswordField(req.body.password, errors);

  let role = 'candidate';
  if (req.body.role !== undefined && req.body.role !== null && req.body.role !== '') {
    if (typeof req.body.role !== 'string') {
      errors.push({ field: 'role', message: 'Role must be a valid string' });
    } else {
      role = req.body.role.trim().toLowerCase();
      if (!USER_ROLES.includes(role)) {
        errors.push({
          field: 'role',
          message: `Role must be one of: ${USER_ROLES.join(', ')}`,
        });
      }
    }
  }

  if (errors.length > 0) {
    return next(createValidationError(errors));
  }

  req.body = { name, email, password, role };
  return next();
}

function validateLogin(req, res, next) {
  if (!isPlainObject(req.body)) return next(invalidBodyError());
  const errors = [];

  const email = validateEmailField(req.body.email, errors);
  if (typeof req.body.password !== 'string' || req.body.password.length === 0) {
    errors.push({ field: 'password', message: 'Password is required' });
  }

  if (errors.length > 0) {
    return next(createValidationError(errors));
  }

  req.body = { email, password: req.body.password };
  return next();
}

function validateUpdateProfile(req, res, next) {
  if (!isPlainObject(req.body)) return next(invalidBodyError());
  const errors = [];
  const name = validateNameField(req.body.name, errors);

  if (req.body.role !== undefined) {
    errors.push({ field: 'role', message: 'Role cannot be changed from profile settings' });
  }
  if (req.body.isActive !== undefined) {
    errors.push({
      field: 'isActive',
      message: 'Account status cannot be changed from profile settings',
    });
  }

  if (errors.length > 0) {
    return next(createValidationError(errors));
  }

  req.body = { name };
  return next();
}

function validateChangePassword(req, res, next) {
  if (!isPlainObject(req.body)) return next(invalidBodyError());
  const errors = [];

  if (
    typeof req.body.currentPassword !== 'string' ||
    req.body.currentPassword.length === 0
  ) {
    errors.push({ field: 'currentPassword', message: 'Current password is required' });
  }

  const newPassword = validatePasswordField(
    req.body.newPassword,
    errors,
    'newPassword',
    'New password'
  );

  if (
    errors.length === 0 &&
    req.body.currentPassword === newPassword
  ) {
    errors.push({
      field: 'newPassword',
      message: 'New password must be different from the current password',
    });
  }

  if (errors.length > 0) {
    return next(createValidationError(errors));
  }

  req.body = {
    currentPassword: req.body.currentPassword,
    newPassword,
  };
  return next();
}

function validateAdminCreateUser(req, res, next) {
  if (!isPlainObject(req.body)) return next(invalidBodyError());
  const errors = [];

  const name = validateNameField(req.body.name, errors);
  const email = validateEmailField(req.body.email, errors);
  const password = validatePasswordField(req.body.password, errors);

  let role = 'candidate';
  if (req.body.role !== undefined) {
    if (typeof req.body.role !== 'string') {
      errors.push({ field: 'role', message: 'Role must be a valid string' });
    } else {
      role = req.body.role.trim().toLowerCase();
      if (!USER_ROLES.includes(role)) {
        errors.push({
          field: 'role',
          message: `Role must be one of: ${USER_ROLES.join(', ')}`,
        });
      }
    }
  }

  let isActive = true;
  if (req.body.isActive !== undefined) {
    if (typeof req.body.isActive !== 'boolean') {
      errors.push({ field: 'isActive', message: 'isActive must be a boolean' });
    } else {
      isActive = req.body.isActive;
    }
  }

  if (errors.length > 0) {
    return next(createValidationError(errors));
  }

  req.body = { name, email, password, role, isActive };
  return next();
}

function validateAdminUpdateUser(req, res, next) {
  if (!isPlainObject(req.body)) return next(invalidBodyError());
  const errors = [];
  const updates = {};

  if (req.body.name !== undefined) {
    const name = validateNameField(req.body.name, errors);
    if (name !== undefined) updates.name = name;
  }

  if (req.body.role !== undefined) {
    if (typeof req.body.role !== 'string') {
      errors.push({ field: 'role', message: 'Role must be a valid string' });
    } else {
      const role = req.body.role.trim().toLowerCase();
      if (!USER_ROLES.includes(role)) {
        errors.push({
          field: 'role',
          message: `Role must be one of: ${USER_ROLES.join(', ')}`,
        });
      } else {
        updates.role = role;
      }
    }
  }

  if (req.body.isActive !== undefined) {
    if (typeof req.body.isActive !== 'boolean') {
      errors.push({ field: 'isActive', message: 'isActive must be a boolean' });
    } else {
      updates.isActive = req.body.isActive;
    }
  }

  if (req.body.password !== undefined) {
    errors.push({
      field: 'password',
      message: 'Password cannot be modified through this endpoint',
    });
  }

  if (Object.keys(updates).length === 0 && errors.length === 0) {
    errors.push({
      field: 'body',
      message: 'Provide at least one updatable field: name, role, or isActive',
    });
  }

  if (errors.length > 0) {
    return next(createValidationError(errors));
  }

  req.body = updates;
  return next();
}

function validateUserStatusUpdate(req, res, next) {
  if (!isPlainObject(req.body)) return next(invalidBodyError());
  if (typeof req.body.isActive !== 'boolean') {
    return next(
      createValidationError([
        { field: 'isActive', message: 'isActive must be a boolean value' },
      ])
    );
  }
  req.body = { isActive: req.body.isActive };
  return next();
}

module.exports = {
  validateObjectId,
  validateRegister,
  validateLogin,
  validateUpdateProfile,
  validateChangePassword,
  validateAdminCreateUser,
  validateAdminUpdateUser,
  validateUserStatusUpdate,
  MIN_PASSWORD_LENGTH,
  MAX_PASSWORD_LENGTH,
  MAX_NAME_LENGTH,
};
