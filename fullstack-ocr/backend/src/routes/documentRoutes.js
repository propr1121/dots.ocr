const express = require('express');
const documentController = require('../controllers/documentController');
const { protect } = require('../middleware/auth');

const router = express.Router();

// All routes are protected
router.use(protect);

router.post('/upload', 
  documentController.upload.single('document'), 
  documentController.uploadDocument
);

router.get('/', documentController.getUserDocuments);
router.get('/usage', documentController.getUsageStats);
router.get('/:id', documentController.getDocument);
router.delete('/:id', documentController.deleteDocument);

module.exports = router;