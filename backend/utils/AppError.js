/**
 * Operational application error with HTTP status code and optional metadata.
 */
class AppError extends Error {
  constructor(message, statusCode = 500, options = {}) {
    super(message);
    this.statusCode = statusCode;
    this.isOperational = true;
    if (options.code) {
      this.code = options.code;
    }
    if (options.errors) {
      this.errors = options.errors;
    }
    Error.captureStackTrace(this, this.constructor);
  }
}

module.exports = AppError;
