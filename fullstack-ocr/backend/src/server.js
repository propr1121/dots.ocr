const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const morgan = require('morgan');
const rateLimit = require('express-rate-limit');
const path = require('path');
const fs = require('fs');

require('dotenv').config();

// Import database connection
const connectDB = require('./database/connection');

// Import routes
const authRoutes = require('./routes/authRoutes');
const documentRoutes = require('./routes/documentRoutes');
const subscriptionRoutes = require('./routes/subscriptionRoutes');
const enterpriseRoutes = require('./routes/enterpriseRoutes');

const app = express();

// Connect to database
connectDB();

// Security middleware
app.use(helmet({
  crossOriginEmbedderPolicy: false,
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      styleSrc: ["'self'", "'unsafe-inline'", "https://fonts.googleapis.com"],
      fontSrc: ["'self'", "https://fonts.gstatic.com"],
      imgSrc: ["'self'", "data:", "https:"],
      scriptSrc: ["'self'"],
      connectSrc: ["'self'", "https://api.stripe.com"],
      frameSrc: ["https://js.stripe.com"],
    },
  },
}));

// CORS configuration
app.use(cors({
  origin: process.env.FRONTEND_URL || 'http://localhost:3000',
  credentials: true
}));

// Rate limiting
const limiter = rateLimit({
  windowMs: parseInt(process.env.RATE_LIMIT_WINDOW_MS) || 15 * 60 * 1000, // 15 minutes
  max: parseInt(process.env.RATE_LIMIT_MAX_REQUESTS) || 100,
  message: {
    status: 'error',
    message: 'Too many requests from this IP, please try again later.'
  }
});
app.use('/api/', limiter);

// More lenient rate limiting for enterprise API
const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 1000, // Higher limit for API users
  message: {
    status: 'error',
    message: 'API rate limit exceeded, please try again later.'
  }
});
app.use('/api/v1/enterprise/', apiLimiter);

// Request logging
if (process.env.NODE_ENV === 'development') {
  app.use(morgan('dev'));
} else {
  app.use(morgan('combined'));
}

// Create uploads directory if it doesn't exist
const uploadsDir = path.join(__dirname, '../uploads');
const apiUploadsDir = path.join(__dirname, '../uploads/api');

if (!fs.existsSync(uploadsDir)) {
  fs.mkdirSync(uploadsDir, { recursive: true });
}
if (!fs.existsSync(apiUploadsDir)) {
  fs.mkdirSync(apiUploadsDir, { recursive: true });
}

// Body parsing middleware
app.use('/api/v1/subscription/webhook', express.raw({ type: 'application/json' }));
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

// Cookie parser
const cookieParser = require('cookie-parser');
app.use(cookieParser());

// Health check endpoint
app.get('/health', (req, res) => {
  res.status(200).json({
    status: 'success',
    message: 'Server is running',
    timestamp: new Date().toISOString(),
    uptime: process.uptime()
  });
});

// API routes
app.use('/api/v1/auth', authRoutes);
app.use('/api/v1/documents', documentRoutes);
app.use('/api/v1/subscription', subscriptionRoutes);
app.use('/api/v1/enterprise', enterpriseRoutes);

// API documentation endpoint
app.get('/api/v1/docs', (req, res) => {
  res.json({
    status: 'success',
    data: {
      endpoints: {
        auth: {
          'POST /api/v1/auth/signup': 'Register a new user',
          'POST /api/v1/auth/login': 'Login user',
          'POST /api/v1/auth/logout': 'Logout user',
          'POST /api/v1/auth/forgotPassword': 'Request password reset',
          'PATCH /api/v1/auth/resetPassword/:token': 'Reset password',
          'PATCH /api/v1/auth/updatePassword': 'Update password (authenticated)'
        },
        documents: {
          'POST /api/v1/documents/upload': 'Upload and process document',
          'GET /api/v1/documents': 'Get user documents (paginated)',
          'GET /api/v1/documents/usage': 'Get usage statistics',
          'GET /api/v1/documents/:id': 'Get specific document',
          'DELETE /api/v1/documents/:id': 'Delete document'
        },
        subscription: {
          'GET /api/v1/subscription': 'Get subscription details',
          'POST /api/v1/subscription/create': 'Create subscription',
          'PATCH /api/v1/subscription/cancel': 'Cancel subscription',
          'PATCH /api/v1/subscription/reactivate': 'Reactivate subscription',
          'POST /api/v1/subscription/billing-portal': 'Create billing portal session'
        },
        enterprise: {
          'POST /api/v1/enterprise/ocr': 'Process document via API (requires API key)',
          'GET /api/v1/enterprise/usage': 'Get API usage statistics',
          'GET /api/v1/enterprise/api-key': 'Get API key',
          'POST /api/v1/enterprise/api-key/regenerate': 'Regenerate API key'
        }
      },
      pricing: {
        free: {
          description: '1 document every 24 hours',
          price: '$0',
          features: ['Basic OCR', 'Standard processing', '24-hour reset']
        },
        pro: {
          description: '30 documents per month',
          price: '$19.99/month',
          features: ['Advanced OCR', 'Priority processing', 'Monthly reset', 'Dashboard access']
        },
        enterprise: {
          description: 'Enterprise API with minimum charge',
          price: '$99/month minimum OR pay-as-you-go',
          features: ['$99/month base charge', 'Volume pricing: $0.05-$0.01', 'API access', 'Custom integration', 'Enterprise support']
        }
      }
    }
  });
});

// 404 handler
app.all('*', (req, res) => {
  res.status(404).json({
    status: 'fail',
    message: `Can't find ${req.originalUrl} on this server!`
  });
});

// Global error handling middleware
app.use((err, req, res, next) => {
  console.error('Error:', err);

  // Multer errors
  if (err instanceof multer.MulterError) {
    if (err.code === 'LIMIT_FILE_SIZE') {
      return res.status(400).json({
        status: 'fail',
        message: 'File too large. Maximum size is 10MB.'
      });
    }
  }

  // Mongoose validation errors
  if (err.name === 'ValidationError') {
    const errors = Object.values(err.errors).map(val => val.message);
    return res.status(400).json({
      status: 'fail',
      message: 'Validation Error',
      errors
    });
  }

  // Mongoose duplicate key error
  if (err.code === 11000) {
    const field = Object.keys(err.keyValue)[0];
    return res.status(400).json({
      status: 'fail',
      message: `${field} already exists`
    });
  }

  // JWT errors
  if (err.name === 'JsonWebTokenError') {
    return res.status(401).json({
      status: 'fail',
      message: 'Invalid token'
    });
  }

  if (err.name === 'TokenExpiredError') {
    return res.status(401).json({
      status: 'fail',
      message: 'Token expired'
    });
  }

  // Default error
  res.status(err.statusCode || 500).json({
    status: 'error',
    message: err.message || 'Something went wrong!',
    ...(process.env.NODE_ENV === 'development' && { stack: err.stack })
  });
});

const PORT = process.env.PORT || 5000;

const server = app.listen(PORT, () => {
  console.log(`Server running in ${process.env.NODE_ENV} mode on port ${PORT}`);
  console.log(`Health check: http://localhost:${PORT}/health`);
  console.log(`API docs: http://localhost:${PORT}/api/v1/docs`);
});

// Graceful shutdown
process.on('SIGTERM', () => {
  console.log('SIGTERM received. Shutting down gracefully...');
  server.close(() => {
    console.log('Process terminated');
  });
});

process.on('SIGINT', () => {
  console.log('SIGINT received. Shutting down gracefully...');
  server.close(() => {
    console.log('Process terminated');
  });
});

module.exports = app;