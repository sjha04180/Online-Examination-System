const mongoose = require('mongoose');
const env = require('./env');

const READY_STATES = {
  0: 'disconnected',
  1: 'connected',
  2: 'connecting',
  3: 'disconnecting',
};

/**
 * Establishes the MongoDB connection using Mongoose.
 */
async function connectDB() {
  if (!env.mongodbUri) {
    throw new Error(
      'MONGODB_URI is not defined. Please configure it in your .env file.'
    );
  }

  const conn = await mongoose.connect(env.mongodbUri);
  console.log(`MongoDB connected: ${conn.connection.host}/${conn.connection.name}`);
  return conn;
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
  getDatabaseStatus,
};
