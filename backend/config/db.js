const mongoose = require('mongoose');
const env = require('./env');

const READY_STATES = {
  0: 'disconnected',
  1: 'connected',
  2: 'connecting',
  3: 'disconnecting',
};

let listenersRegistered = false;

/**
 * Removes embedded credentials from MongoDB connection strings before logging.
 */
function sanitizeMongoError(message) {
  if (!message) return 'Unknown database error';
  return String(message).replace(/mongodb(\+srv)?:\/\/[^@\s]+@/gi, 'mongodb$1://***@');
}

function registerConnectionListeners() {
  if (listenersRegistered) return;
  listenersRegistered = true;

  mongoose.connection.on('error', (err) => {
    console.error('MongoDB connection error:', sanitizeMongoError(err.message));
  });

  mongoose.connection.on('disconnected', () => {
    if (env.nodeEnv !== 'test') {
      console.warn('MongoDB disconnected');
    }
  });

  mongoose.connection.on('reconnected', () => {
    if (env.nodeEnv !== 'test') {
      console.log('MongoDB reconnected');
    }
  });
}

/**
 * Establishes the MongoDB connection using Mongoose.
 */
async function connectDB() {
  if (!env.mongodbUri) {
    throw new Error(
      'MONGODB_URI is not defined. Please configure it in your .env file.'
    );
  }

  registerConnectionListeners();

  try {
    const conn = await mongoose.connect(env.mongodbUri, {
      dbName: env.mongodbDbName,
      serverSelectionTimeoutMS: 5000,
    });
    console.log(`MongoDB connected: ${conn.connection.host}/${conn.connection.name}`);
    return conn;
  } catch (error) {
    throw new Error(`MongoDB connection failed: ${sanitizeMongoError(error.message)}`);
  }
}

/**
 * Cleanly closes the active MongoDB connection.
 */
async function disconnectDB() {
  if (mongoose.connection.readyState !== 0) {
    await mongoose.disconnect();
  }
}

function isDatabaseConnected() {
  return mongoose.connection.readyState === 1;
}

/**
 * Returns the current Mongoose connection status for health checks.
 */
function getDatabaseStatus() {
  const stateCode = mongoose.connection.readyState;
  return {
    state: READY_STATES[stateCode] || 'unknown',
    readyState: stateCode,
    host: mongoose.connection.host || null,
    name: mongoose.connection.name || null,
  };
}

module.exports = {
  connectDB,
  disconnectDB,
  isDatabaseConnected,
  getDatabaseStatus,
  sanitizeMongoError,
};
