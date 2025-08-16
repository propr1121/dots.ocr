const Document = require('../models/Document');
const ocrService = require('../services/ocrService');
const stripeService = require('../services/stripeService');

/**
 * Process document via Enterprise API
 */
const processDocument = async (req, res) => {
  try {
    const { user } = req;
    const file = req.file;

    if (!file) {
      return res.status(400).json({
        status: 'fail',
        message: 'No file uploaded'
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
      creditType: 'enterprise',
      status: 'processing',
      apiUsage: {
        isApiCall: true,
        apiKey: req.headers['x-api-key'] || req.query.api_key
      }
    });

    // Process document synchronously for API
    const result = await ocrService.processDocumentAPI(file.path, {
      apiKey: req.headers['x-api-key'] || req.query.api_key,
      ...req.body
    });

    // Calculate cost
    const cost = stripeService.calculateEnterpriseCost(1);

    if (result.success) {
      // Update document with results
      await Document.findByIdAndUpdate(document._id, {
        status: 'completed',
        ocrResult: {
          rawText: result.rawText,
          structuredData: result.structuredData,
          markdown: result.markdown,
          confidence: result.confidence,
          language: result.language,
          processingTime: result.processingTime
        },
        metadata: result.metadata,
        'apiUsage.cost': cost
      });

      // Update user usage
      await user.useCredit('enterprise');

      res.status(200).json({
        status: 'success',
        data: {
          documentId: document._id,
          text: result.rawText,
          markdown: result.markdown,
          confidence: result.confidence,
          language: result.language,
          processingTime: result.processingTime,
          metadata: result.metadata,
          billing: {
            cost: cost / 100, // Convert to dollars
            currency: 'USD'
          }
        }
      });
    } else {
      // Update document with error
      await Document.findByIdAndUpdate(document._id, {
        status: 'failed',
        error: result.error,
        'apiUsage.cost': 0 // No charge for failed processing
      });

      res.status(500).json({
        status: 'error',
        message: 'OCR processing failed',
        error: result.error
      });
    }

  } catch (error) {
    console.error('Enterprise API error:', error);
    res.status(500).json({
      status: 'error',
      message: 'Error processing document',
      error: error.message
    });
  }
};

/**
 * Get API usage statistics
 */
const getUsageStats = async (req, res) => {
  try {
    const { user } = req;
    const startDate = req.query.start_date ? new Date(req.query.start_date) : new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
    const endDate = req.query.end_date ? new Date(req.query.end_date) : new Date();

    const usage = await Document.aggregate([
      {
        $match: {
          userId: user._id,
          'apiUsage.isApiCall': true,
          createdAt: { $gte: startDate, $lte: endDate }
        }
      },
      {
        $group: {
          _id: {
            $dateToString: { format: '%Y-%m-%d', date: '$createdAt' }
          },
          count: { $sum: 1 },
          totalCost: { $sum: '$apiUsage.cost' },
          avgProcessingTime: { $avg: '$ocrResult.processingTime' }
        }
      },
      {
        $sort: { _id: 1 }
      }
    ]);

    const totalUsage = await Document.aggregate([
      {
        $match: {
          userId: user._id,
          'apiUsage.isApiCall': true,
          createdAt: { $gte: startDate, $lte: endDate }
        }
      },
      {
        $group: {
          _id: null,
          totalCalls: { $sum: 1 },
          totalCost: { $sum: '$apiUsage.cost' },
          avgProcessingTime: { $avg: '$ocrResult.processingTime' }
        }
      }
    ]);

    res.status(200).json({
      status: 'success',
      data: {
        usage,
        summary: totalUsage[0] || { totalCalls: 0, totalCost: 0, avgProcessingTime: 0 },
        period: {
          startDate,
          endDate
        }
      }
    });

  } catch (error) {
    console.error('Usage stats error:', error);
    res.status(500).json({
      status: 'error',
      message: 'Error retrieving usage statistics',
      error: error.message
    });
  }
};

/**
 * Get API key for enterprise user
 */
const getApiKey = async (req, res) => {
  try {
    const { user } = req;

    if (user.subscriptionTier !== 'enterprise') {
      return res.status(403).json({
        status: 'fail',
        message: 'Enterprise subscription required'
      });
    }

    res.status(200).json({
      status: 'success',
      data: {
        apiKey: user.apiKey,
        usage: user.usage.enterpriseUsage
      }
    });

  } catch (error) {
    res.status(500).json({
      status: 'error',
      message: 'Error retrieving API key',
      error: error.message
    });
  }
};

/**
 * Regenerate API key
 */
const regenerateApiKey = async (req, res) => {
  try {
    const { user } = req;

    if (user.subscriptionTier !== 'enterprise') {
      return res.status(403).json({
        status: 'fail',
        message: 'Enterprise subscription required'
      });
    }

    const crypto = require('crypto');
    user.apiKey = crypto.randomBytes(32).toString('hex');
    await user.save();

    res.status(200).json({
      status: 'success',
      data: {
        apiKey: user.apiKey
      }
    });

  } catch (error) {
    res.status(500).json({
      status: 'error',
      message: 'Error regenerating API key',
      error: error.message
    });
  }
};

module.exports = {
  processDocument,
  getUsageStats,
  getApiKey,
  regenerateApiKey
};