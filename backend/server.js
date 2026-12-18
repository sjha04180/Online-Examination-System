const express = require('express');
const cors = require('cors');
const env = require('./config/env');
const { connectDB } = require('./config/db');
const apiRoutes = require('./routes');
const { notFound, errorHandler } = require('./middleware/errorMiddleware');

const app = express();

// Core middleware
app.use(
  cors({
    origin: env.frontendUrl,
    credentials: true,
  })
);
app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: true }));

// API routes
app.use('/api', apiRoutes);

// Root info endpoint
app.get('/', (req, res) => {
  res.status(200).json({
    success: true,
    message: 'Online Examination System Backend API',
    healthEndpoint: '/api/health',
  });
});

// Centralized 404 and error handling
app.use(notFound);
app.use(errorHandler);

async function startServer() {
  try {
    await connectDB();
    app.listen(env.port, () => {
      console.log(
        `Backend server running in ${env.nodeEnv} mode on http://localhost:${env.port}`
      );
    });
  } catch (error) {
    console.error('Failed to start backend server:', error.message);
    process.exit(1);
  }
}

if (require.main === module) startServer();

module.exports = app;
