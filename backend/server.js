const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const env = require('./config/env');
const { validateStartupEnv } = require('./config/env');
const { connectDB, disconnectDB } = require('./config/db');
const apiRoutes = require('./routes');
const AppError = require('./utils/AppError');
const { notFound, errorHandler } = require('./middleware/errorMiddleware');
const { sanitizeInput } = require('./middleware/sanitizeMiddleware');

const app = express();

// Trust first reverse-proxy hop (Render / Vercel / Nginx) for accurate client IP & rate limiting
app.set('trust proxy', 1);

// Hide Express fingerprint header
app.disable('x-powered-by');

// Security headers via Helmet + explicit policy alignment
app.use(
  helmet({
    contentSecurityPolicy: false,
    crossOriginResourcePolicy: { policy: 'cross-origin' },
    frameguard: { action: 'deny' },
    referrerPolicy: { policy: 'no-referrer' },
  })
);

// CORS configuration supporting single or comma-separated FRONTEND_URL origins
app.use(
  cors({
    origin(origin, callback) {
      if (!origin) {
        return callback(null, true);
      }
      const normalizedOrigin = origin.replace(/\/+$/, '');
      if (env.corsOrigins.includes(normalizedOrigin)) {
        return callback(null, true);
      }
      return callback(new AppError('Origin not allowed by CORS policy', 403));
    },
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization'],
  })
);

// Request body parsing & NoSQL operator sanitization
app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: true, limit: '1mb' }));
app.use(sanitizeInput);

// API routes
app.use('/api', apiRoutes);

// Root info endpoint
app.get('/', (req, res) => {
  res.status(200).json({
    success: true,
    message: 'Online Examination System Backend API',
    healthEndpoint: '/api/health',
    readinessEndpoint: '/api/health/ready',
  });
});

// Centralized 404 and error handling
app.use(notFound);
app.use(errorHandler);

let activeServer = null;

async function shutdown(signal) {
  console.log(`Received ${signal}. Shutting down gracefully...`);
  if (activeServer) {
    await new Promise((resolve) => activeServer.close(resolve));
  }
  await disconnectDB();
  process.exit(0);
}

async function startServer() {
  try {
    validateStartupEnv();
    await connectDB();
    activeServer = app.listen(env.port, () => {
      console.log(
        `Backend server running in ${env.nodeEnv} mode on http://localhost:${env.port}`
      );
    });

    process.once('SIGTERM', () => shutdown('SIGTERM'));
    process.once('SIGINT', () => shutdown('SIGINT'));
  } catch (error) {
    console.error('Failed to start backend server:', error.message);
    process.exit(1);
  }
}

if (require.main === module) startServer();

module.exports = app;
