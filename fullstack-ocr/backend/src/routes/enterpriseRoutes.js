const express = require('express');
const multer = require('multer');
const path = require('path');
const enterpriseController = require('../controllers/enterpriseController');
const { protectAPI, protect } = require('../middleware/auth');

const router = express.Router();

// Configure multer for API uploads
const storage = multer.diskStorage({
  destination: function (req, file, cb) {
    const uploadDir = path.join(__dirname, '../../uploads/api');
    cb(null, uploadDir);
  },
  filename: function (req, file, cb) {
    const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
    cb(null, file.fieldname + '-' + uniqueSuffix + path.extname(file.originalname));
  }
});

const upload = multer({ 
  storage: storage,
  limits: {
    fileSize: 10 * 1024 * 1024, // 10MB limit
  }
});

// API routes (require API key authentication)
router.post('/ocr', 
  protectAPI,
  upload.single('document'), 
  enterpriseController.processDocument
);

router.get('/usage', protectAPI, enterpriseController.getUsageStats);

// Management routes (require standard authentication)
router.use(protect);
router.get('/api-key', enterpriseController.getApiKey);
router.post('/api-key/regenerate', enterpriseController.regenerateApiKey);

module.exports = router;