const multer = require('multer');
const path = require('path');
const fs = require('fs').promises;
const Document = require('../models/Document');
const ocrService = require('../services/ocrService');
const stripeService = require('../services/stripeService');

// Configure multer for file uploads
const storage = multer.diskStorage({
  destination: function (req, file, cb) {
    const uploadDir = path.join(__dirname, '../../uploads');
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
  },
  fileFilter: function (req, file, cb) {
    const validation = ocrService.validateFile(file);
    if (validation.valid) {
      cb(null, true);
    } else {
      cb(new Error(validation.error), false);
    }
  }
});

/**
 * Upload and process document
 */
const uploadDocument = async (req, res) => {
  try {
    const { user } = req;
    const file = req.file;

    if (!file) {
      return res.status(400).json({
        status: 'fail',
        message: 'No file uploaded'
      });
    }

    // Determine credit type and check availability
    let creditType = 'free';
    if (user.subscriptionTier === 'pro' && user.hasProCredits) {
      creditType = 'pro';
    } else if (user.subscriptionTier === 'enterprise') {
      creditType = 'enterprise';
    } else if (!user.hasFreeCredits) {
      // Clean up uploaded file if no credits
      await fs.unlink(file.path);
      return res.status(403).json({
        status: 'fail',
        message: 'No credits available. Upgrade to Pro or wait for free credit reset.'
      });
    }

    // Create document record
    const document = await Document.create({
      userId: user._id,
      filename: file.filename,
      originalName: file.originalname,
      fileSize: file.size,
      mimeType: file.mimetype,
      fileUrl: file.path,
      creditType: creditType,
      status: 'pending'
    });

    // Use credit
    await user.useCredit(creditType);

    // Process document asynchronously
    processDocumentAsync(document._id, file.path, req.body.options || {});

    res.status(201).json({
      status: 'success',
      data: {
        document: {
          id: document._id,
          filename: document.originalName,
          status: document.status,
          creditType: document.creditType
        }
      }
    });

  } catch (error) {
    console.error('Upload error:', error);
    
    // Clean up file if error occurred
    if (req.file) {
      try {
        await fs.unlink(req.file.path);
      } catch (unlinkError) {
        console.error('Error cleaning up file:', unlinkError);
      }
    }

    res.status(500).json({
      status: 'error',
      message: 'Error uploading document',
      error: error.message
    });
  }
};

/**
 * Process document asynchronously
 */
const processDocumentAsync = async (documentId, filePath, options) => {
  try {
    // Update status to processing
    await Document.findByIdAndUpdate(documentId, { status: 'processing' });

    // Process with OCR service
    const result = await ocrService.processDocument(filePath, options);

    if (result.success) {
      // Update document with results
      await Document.findByIdAndUpdate(documentId, {
        status: 'completed',
        ocrResult: {
          rawText: result.rawText,
          structuredData: result.structuredData,
          markdown: result.markdown,
          confidence: result.confidence,
          language: result.language,
          processingTime: result.processingTime
        },
        metadata: result.metadata
      });
    } else {
      // Update document with error
      await Document.findByIdAndUpdate(documentId, {
        status: 'failed',
        error: result.error
      });
    }

    // Clean up temporary file
    try {
      await fs.unlink(filePath);
    } catch (unlinkError) {
      console.error('Error cleaning up processed file:', unlinkError);
    }

  } catch (error) {
    console.error('Processing error:', error);
    
    // Update document with error
    await Document.findByIdAndUpdate(documentId, {
      status: 'failed',
      error: {
        message: error.message,
        code: 'PROCESSING_ERROR',
        timestamp: new Date()
      }
    });
  }
};

/**
 * Get document by ID
 */
const getDocument = async (req, res) => {
  try {
    const { id } = req.params;
    const { user } = req;

    const document = await Document.findOne({ 
      _id: id, 
      userId: user._id 
    });

    if (!document) {
      return res.status(404).json({
        status: 'fail',
        message: 'Document not found'
      });
    }

    res.status(200).json({
      status: 'success',
      data: { document }
    });

  } catch (error) {
    res.status(500).json({
      status: 'error',
      message: 'Error retrieving document',
      error: error.message
    });
  }
};

/**
 * Get user's documents with pagination
 */
const getUserDocuments = async (req, res) => {
  try {
    const { user } = req;
    const page = parseInt(req.query.page) || 1;
    const limit = parseInt(req.query.limit) || 10;
    const skip = (page - 1) * limit;

    const filter = { userId: user._id };
    
    // Add status filter if provided
    if (req.query.status) {
      filter.status = req.query.status;
    }

    const documents = await Document.find(filter)
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .select('-ocrResult.structuredData'); // Exclude large structured data

    const total = await Document.countDocuments(filter);

    res.status(200).json({
      status: 'success',
      data: {
        documents,
        pagination: {
          currentPage: page,
          totalPages: Math.ceil(total / limit),
          totalDocuments: total,
          hasNextPage: page < Math.ceil(total / limit),
          hasPrevPage: page > 1
        }
      }
    });

  } catch (error) {
    res.status(500).json({
      status: 'error',
      message: 'Error retrieving documents',
      error: error.message
    });
  }
};

/**
 * Delete document
 */
const deleteDocument = async (req, res) => {
  try {
    const { id } = req.params;
    const { user } = req;

    const document = await Document.findOne({ 
      _id: id, 
      userId: user._id 
    });

    if (!document) {
      return res.status(404).json({
        status: 'fail',
        message: 'Document not found'
      });
    }

    // Delete file if it exists
    try {
      await fs.unlink(document.fileUrl);
    } catch (fileError) {
      console.warn('File already deleted or not found:', fileError.message);
    }

    // Delete document record
    await Document.findByIdAndDelete(id);

    res.status(204).json({
      status: 'success',
      data: null
    });

  } catch (error) {
    res.status(500).json({
      status: 'error',
      message: 'Error deleting document',
      error: error.message
    });
  }
};

/**
 * Get user's usage statistics
 */
const getUsageStats = async (req, res) => {
  try {
    const { user } = req;

    // Get current month's usage
    const startOfMonth = new Date();
    startOfMonth.setDate(1);
    startOfMonth.setHours(0, 0, 0, 0);

    const monthlyUsage = await Document.aggregate([
      {
        $match: {
          userId: user._id,
          createdAt: { $gte: startOfMonth }
        }
      },
      {
        $group: {
          _id: '$creditType',
          count: { $sum: 1 }
        }
      }
    ]);

    // Get total usage
    const totalUsage = await Document.aggregate([
      {
        $match: { userId: user._id }
      },
      {
        $group: {
          _id: '$creditType',
          count: { $sum: 1 }
        }
      }
    ]);

    res.status(200).json({
      status: 'success',
      data: {
        user: {
          subscriptionTier: user.subscriptionTier,
          freeCreditsUsed: user.usage.freeCreditsUsed,
          freeCreditsResetDate: user.usage.freeCreditsResetDate,
          proCreditsUsed: user.usage.proCreditsUsed,
          proCreditsResetDate: user.usage.proCreditsResetDate,
          enterpriseUsage: user.usage.enterpriseUsage,
          hasFreeCredits: user.hasFreeCredits,
          hasProCredits: user.hasProCredits
        },
        monthlyUsage,
        totalUsage
      }
    });

  } catch (error) {
    res.status(500).json({
      status: 'error',
      message: 'Error retrieving usage statistics',
      error: error.message
    });
  }
};

module.exports = {
  upload,
  uploadDocument,
  getDocument,
  getUserDocuments,
  deleteDocument,
  getUsageStats
};