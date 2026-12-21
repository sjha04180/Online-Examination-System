const path = require('path');
const fs = require('fs');
const dotenv = require('dotenv');

// Load backend/.env first if it exists, otherwise fall back to repository root .env
const localEnvPath = path.resolve(__dirname, '..', '.env');
const rootEnvPath = path.resolve(__dirname, '..', '..', '.env');

if (fs.existsSync(localEnvPath)) {
  dotenv.config({ path: localEnvPath });
} else if (fs.existsSync(rootEnvPath)) {
  dotenv.config({ path: rootEnvPath });
} else {
  dotenv.config();
}

const PLACEHOLDER_JWT_SECRETS = new Set([
  'replace_with_a_secure_random_secret_key',
  'YOUR_NEW_RANDOM_SECRET',
  'changeme',
  'secret',
]);

function resolveMongoDbName(uri, explicitDbName) {
  if (explicitDbName && explicitDbName.trim()) {
    return explicitDbName.trim();
  }
  if (!uri) return 'online_exam_system';
  const withoutQuery = uri.split('?')[0];
  const schemeIdx = withoutQuery.indexOf('://');
  const afterScheme = schemeIdx >= 0 ? withoutQuery.slice(schemeIdx + 3) : withoutQuery;
  const slashIdx = afterScheme.indexOf('/');
  const pathSegment = slashIdx >= 0 ? afterScheme.slice(slashIdx + 1).replace(/^\/+|\/+$/g, '') : '';
  return pathSegment || 'online_exam_system';
}

function parseOrigins(rawValue) {
  const value = rawValue || 'http://localhost:3000';
  return value
    .split(',')
    .map((origin) => origin.trim().replace(/\/+$/, ''))
    .filter(Boolean);
}

/**
 * Environment accessors read live process.env values so test suites can
 * override variables cleanly without stale module-load snapshots.
 */
const env = {
  get nodeEnv() {
    return process.env.NODE_ENV || 'development';
  },
  get port() {
    const parsed = Number(process.env.PORT);
    return Number.isInteger(parsed) && parsed > 0 ? parsed : 5000;
  },
  get mongodbUri() {
    return (process.env.MONGODB_URI || '').trim();
  },
  get mongodbDbName() {
    return resolveMongoDbName(this.mongodbUri, process.env.MONGODB_DB_NAME);
  },
  get jwtSecret() {
    return process.env.JWT_SECRET || '';
  },
  get jwtExpiresIn() {
    return process.env.JWT_EXPIRES_IN || '7d';
  },
  get frontendUrl() {
    return (process.env.FRONTEND_URL || 'http://localhost:3000').trim();
  },
  get corsOrigins() {
    return parseOrigins(process.env.FRONTEND_URL);
  },
  get allowExaminerSelfRegistration() {
    const raw = process.env.ALLOW_EXAMINER_SELF_REGISTRATION;
    if (raw === undefined || raw === '') {
      // Preserve starter/dev workflow; require explicit opt-in in production.
      return this.nodeEnv !== 'production';
    }
    return raw.toLowerCase() === 'true';
  },
};

/**
 * Validates required startup environment variables before binding the server.
 * Not called on module import so tests can import the Express app safely.
 */
function validateStartupEnv() {
  const errors = [];

  if (!env.mongodbUri) {
    errors.push('MONGODB_URI is not configured.');
  }

  if (!env.jwtSecret) {
    errors.push('JWT_SECRET is not configured.');
  } else if (
    env.nodeEnv === 'production' &&
    (env.jwtSecret.length < 32 || PLACEHOLDER_JWT_SECRETS.has(env.jwtSecret))
  ) {
    errors.push(
      'JWT_SECRET must be a non-placeholder secret of at least 32 characters in production.'
    );
  }

  if (errors.length > 0) {
    throw new Error(`Invalid environment configuration: ${errors.join(' ')}`);
  }

  if (
    env.nodeEnv !== 'production' &&
    env.jwtSecret &&
    PLACEHOLDER_JWT_SECRETS.has(env.jwtSecret)
  ) {
    console.warn(
      'Warning: JWT_SECRET is using a placeholder value. Replace it with a strong random secret.'
    );
  }
}

module.exports = env;
module.exports.validateStartupEnv = validateStartupEnv;
module.exports.parseOrigins = parseOrigins;
module.exports.resolveMongoDbName = resolveMongoDbName;
