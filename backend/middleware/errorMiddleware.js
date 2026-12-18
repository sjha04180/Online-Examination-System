const env = require('../config/env');
const AppError = require('../utils/AppError');

const DATABASE_ERROR_NAMES = new Set([
  'MongoNetworkError',
  'MongoNetworkTimeoutError',
  'MongoServerSelectionError',
  'MongooseServerSelectionError',
  'MongoNotConnectedError',
]);

/**
 * Handles requests to undefined API routes.
 */
function notFound(req, res, next) {
  next(new AppError(`Route not found: ${req.method} ${req.originalUrl}`, 404));
}

/**
 * Centralized Express error handler.
 * Never exposes password hashes, connection strings, sensitive DB errors, or
 * production stack traces.
 */
function errorHandler(err, req, res, next) {
  let statusCode = err.statusCode || 500;
  let message = err.message || 'Internal server error';
  let code = err.code;
  let errors = err.errors;

  // Malformed JSON request body
  if (err instanceof SyntaxError && err.status === 400 && 'body' in err) {
    statusCode = 400;
    message = 'Invalid JSON payload';
    code = 'INVALID_JSON';
  }

  // Request body exceeded configured size limit
  if (err.type === 'entity.too.large') {
    statusCode = 413;
    message = 'Request payload exceeds the allowed size limit';
    code = 'PAYLOAD_TOO_LARGE';
  }

  // Mongoose invalid ObjectId
  if (err.name === 'CastError') {
    statusCode = 400;
    message = `Invalid ${err.path}`;
    code = 'INVALID_ID';
  }

  // Mongoose duplicate key error
  if (err.code === 11000) {
    statusCode = 409;
    const duplicateField = Object.keys(err.keyValue || {})[0] || 'field';
    message = `Duplicate value for ${duplicateField}`;
    code = 'DUPLICATE_KEY';
  }

  // Mongoose validation error
  if (err.name === 'ValidationError') {
    statusCode = 400;
    errors = Object.values(err.errors || {}).map((item) => ({
      field: item.path,
      message: item.message,
    }));
    message = errors.map((item) => item.message).join(', ') || 'Validation failed';
    code = 'VALIDATION_ERROR';
  }

  // JWT errors
  if (err.name === 'JsonWebTokenError') {
    statusCode = 401;
    message = 'Invalid authentication token';
    code = 'INVALID_TOKEN';
  }

  if (err.name === 'TokenExpiredError') {
    statusCode = 401;
    message = 'Authentication token has expired';
    code = 'TOKEN_EXPIRED';
  }

  // MongoDB connectivity / outage errors
  if (DATABASE_ERROR_NAMES.has(err.name)) {
    statusCode = 503;
    message = 'Database service is temporarily unavailable';
    code = 'DATABASE_UNAVAILABLE';
  }

  // Never leak unexpected internal error details in production
  if (!err.isOperational && statusCode >= 500 && env.nodeEnv === 'production') {
    message = 'Internal server error';
    errors = undefined;
  }

  // Avoid passing raw numeric Mongo error codes as API string codes
  const responseCode = typeof code === 'string' ? code : undefined;

  const responseBody = {
    success: false,
    message,
    ...(responseCode && { code: responseCode }),
    ...(Array.isArray(errors) && errors.length > 0 && { errors }),
    ...(env.nodeEnv === 'development' && { stack: err.stack }),
  };

  res.status(statusCode).json(responseBody);
}

module.exports = {
  notFound,
  errorHandler,
};
