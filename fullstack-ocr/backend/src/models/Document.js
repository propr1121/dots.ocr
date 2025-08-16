const mongoose = require('mongoose');

const documentSchema = new mongoose.Schema({
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  filename: {
    type: String,
    required: true
  },
  originalName: {
    type: String,
    required: true
  },
  fileSize: {
    type: Number,
    required: true
  },
  mimeType: {
    type: String,
    required: true
  },
  fileUrl: {
    type: String,
    required: true
  },
  status: {
    type: String,
    enum: ['pending', 'processing', 'completed', 'failed'],
    default: 'pending'
  },
  ocrResult: {
    rawText: String,
    structuredData: mongoose.Schema.Types.Mixed,
    markdown: String,
    confidence: Number,
    language: String,
    processingTime: Number
  },
  creditType: {
    type: String,
    enum: ['free', 'pro', 'enterprise'],
    required: true
  },
  apiUsage: {
    isApiCall: {
      type: Boolean,
      default: false
    },
    apiKey: String,
    cost: Number
  },
  error: {
    message: String,
    code: String,
    timestamp: Date
  },
  metadata: {
    pageCount: Number,
    dimensions: {
      width: Number,
      height: Number
    },
    dpi: Number
  }
}, {
  timestamps: true
});

// Indexes for performance
documentSchema.index({ userId: 1, createdAt: -1 });
documentSchema.index({ status: 1 });
documentSchema.index({ 'apiUsage.apiKey': 1, createdAt: -1 });
documentSchema.index({ creditType: 1, createdAt: -1 });

// Virtual for formatted file size
documentSchema.virtual('formattedFileSize').get(function() {
  const bytes = this.fileSize;
  if (bytes === 0) return '0 Bytes';
  
  const k = 1024;
  const sizes = ['Bytes', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  
  return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
});

// Virtual for processing duration
documentSchema.virtual('processingDuration').get(function() {
  if (!this.ocrResult || !this.ocrResult.processingTime) return null;
  
  const seconds = this.ocrResult.processingTime;
  if (seconds < 60) {
    return `${seconds.toFixed(1)}s`;
  } else {
    const minutes = Math.floor(seconds / 60);
    const remainingSeconds = seconds % 60;
    return `${minutes}m ${remainingSeconds.toFixed(1)}s`;
  }
});

module.exports = mongoose.model('Document', documentSchema);