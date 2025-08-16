const { PythonShell } = require('python-shell');
const path = require('path');
const fs = require('fs').promises;
const axios = require('axios');

class OCRService {
  constructor() {
    this.ocrServiceUrl = process.env.OCR_SERVICE_URL || 'http://localhost:8000';
    this.modelName = process.env.OCR_MODEL_NAME || 'model';
    this.dotsOcrPath = path.join(__dirname, '../../../..', 'dots_ocr');
  }

  /**
   * Process document using dots.ocr via VLLM server
   * @param {string} filePath - Path to the uploaded file
   * @param {Object} options - Processing options
   * @returns {Promise<Object>} OCR results
   */
  async processDocument(filePath, options = {}) {
    const startTime = Date.now();
    
    try {
      // Check if VLLM server is running
      const isServerRunning = await this.checkVLLMServer();
      
      if (!isServerRunning) {
        throw new Error('OCR service is not available. Please ensure the VLLM server is running.');
      }

      // Prepare Python script arguments
      const pythonArgs = {
        mode: 'pythonPath',
        pythonPath: 'python3',
        scriptPath: this.dotsOcrPath,
        args: [
          '--input_path', filePath,
          '--output_dir', path.dirname(filePath),
          '--ip', this.ocrServiceUrl.replace('http://', '').replace(':8000', ''),
          '--port', '8000',
          '--model_name', this.modelName,
          '--prompt_mode', options.promptMode || 'ocr_with_layout',
          '--dpi', options.dpi || '200',
          '--max_completion_tokens', options.maxTokens || '16384'
        ]
      };

      // Run the OCR processing
      const results = await new Promise((resolve, reject) => {
        PythonShell.run('parser.py', pythonArgs, (err, results) => {
          if (err) {
            reject(err);
          } else {
            resolve(results);
          }
        });
      });

      // Parse the output (dots.ocr typically outputs JSON)
      const processingTime = (Date.now() - startTime) / 1000;
      
      // Try to read the output file
      const outputPath = path.join(path.dirname(filePath), 'output.json');
      let ocrData = {};
      
      try {
        const outputContent = await fs.readFile(outputPath, 'utf8');
        ocrData = JSON.parse(outputContent);
      } catch (readError) {
        console.warn('Could not read OCR output file, using basic results');
        ocrData = {
          rawText: results ? results.join('\n') : '',
          structuredData: null
        };
      }

      return {
        success: true,
        rawText: ocrData.rawText || '',
        structuredData: ocrData.structuredData || null,
        markdown: ocrData.markdown || this.convertToMarkdown(ocrData.rawText || ''),
        confidence: ocrData.confidence || 0.85,
        language: ocrData.language || 'auto-detected',
        processingTime: processingTime,
        metadata: {
          pageCount: ocrData.pageCount || 1,
          dimensions: ocrData.dimensions || { width: 0, height: 0 },
          dpi: options.dpi || 200
        }
      };

    } catch (error) {
      console.error('OCR processing error:', error);
      return {
        success: false,
        error: {
          message: error.message,
          code: 'OCR_PROCESSING_ERROR',
          timestamp: new Date()
        },
        processingTime: (Date.now() - startTime) / 1000
      };
    }
  }

  /**
   * Check if VLLM server is running
   * @returns {Promise<boolean>}
   */
  async checkVLLMServer() {
    try {
      const response = await axios.get(`${this.ocrServiceUrl}/health`, {
        timeout: 5000
      });
      return response.status === 200;
    } catch (error) {
      // Try alternative health check endpoint
      try {
        const response = await axios.get(`${this.ocrServiceUrl}/v1/models`, {
          timeout: 5000
        });
        return response.status === 200;
      } catch (altError) {
        console.warn('VLLM server health check failed:', error.message);
        return false;
      }
    }
  }

  /**
   * Process document via direct API call (for enterprise users)
   * @param {string} filePath - Path to the uploaded file
   * @param {Object} options - Processing options
   * @returns {Promise<Object>} OCR results
   */
  async processDocumentAPI(filePath, options = {}) {
    const startTime = Date.now();
    
    try {
      const formData = new FormData();
      const fileBuffer = await fs.readFile(filePath);
      const blob = new Blob([fileBuffer]);
      formData.append('file', blob, path.basename(filePath));
      formData.append('prompt_mode', options.promptMode || 'ocr_with_layout');
      formData.append('dpi', options.dpi || '200');

      const response = await axios.post(`${this.ocrServiceUrl}/v1/ocr`, formData, {
        headers: {
          'Content-Type': 'multipart/form-data',
          'Authorization': `Bearer ${options.apiKey || ''}`
        },
        timeout: 60000 // 60 seconds timeout
      });

      const processingTime = (Date.now() - startTime) / 1000;

      return {
        success: true,
        ...response.data,
        processingTime: processingTime
      };

    } catch (error) {
      console.error('API OCR processing error:', error);
      return {
        success: false,
        error: {
          message: error.response?.data?.message || error.message,
          code: error.response?.status || 'API_ERROR',
          timestamp: new Date()
        },
        processingTime: (Date.now() - startTime) / 1000
      };
    }
  }

  /**
   * Convert raw text to basic markdown format
   * @param {string} text 
   * @returns {string}
   */
  convertToMarkdown(text) {
    if (!text) return '';
    
    // Basic markdown conversion
    let markdown = text
      .split('\n')
      .map(line => {
        line = line.trim();
        if (!line) return '';
        
        // Convert headers (assume lines in ALL CAPS are headers)
        if (line === line.toUpperCase() && line.length > 3) {
          return `## ${line}`;
        }
        
        return line;
      })
      .join('\n\n');

    return markdown;
  }

  /**
   * Get supported file types
   * @returns {Array<string>}
   */
  getSupportedFileTypes() {
    return [
      'image/jpeg',
      'image/jpg', 
      'image/png',
      'image/gif',
      'image/bmp',
      'image/tiff',
      'application/pdf'
    ];
  }

  /**
   * Validate file for OCR processing
   * @param {Object} file - Multer file object
   * @returns {Object} Validation result
   */
  validateFile(file) {
    const supportedTypes = this.getSupportedFileTypes();
    const maxSize = 10 * 1024 * 1024; // 10MB

    if (!supportedTypes.includes(file.mimetype)) {
      return {
        valid: false,
        error: `Unsupported file type. Supported types: ${supportedTypes.join(', ')}`
      };
    }

    if (file.size > maxSize) {
      return {
        valid: false,
        error: 'File size too large. Maximum size is 10MB.'
      };
    }

    return { valid: true };
  }
}

module.exports = new OCRService();