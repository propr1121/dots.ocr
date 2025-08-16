# DocParser - Full-Stack OCR Application

A powerful, full-stack web application for OCR document processing with multilingual support, subscription management, and enterprise API access.

## Features

### 🌟 Core Features
- **Multilingual OCR**: Parse documents in any language using state-of-the-art AI
- **Smart Layout Detection**: Preserve document structure and formatting
- **Multiple File Formats**: Support for PDF, JPEG, PNG, GIF, BMP, TIFF
- **Real-time Processing**: Get OCR results in seconds

### 💰 Subscription Tiers
- **Free**: 1 document every 24 hours
- **Pro ($19.99/month)**: 30 documents per month
- **Enterprise**: $99/month minimum OR pay-as-you-go ($0.01-0.05 per document)

### 🔧 Technical Features
- **Modern Tech Stack**: Next.js, Node.js, MongoDB, Stripe
- **Secure Authentication**: JWT-based with password hashing
- **Credit System**: Automatic reset for free/pro users
- **Enterprise API**: Volume-based pricing with API keys
- **Responsive Design**: Mobile-friendly interface
- **Real-time Updates**: Live processing status

## Architecture

### Frontend (Next.js)
- React 18 with TypeScript
- Tailwind CSS for styling
- Framer Motion for animations
- React Hook Form for forms
- Axios for API calls

### Backend (Node.js/Express)
- RESTful API design
- MongoDB with Mongoose ODM
- JWT authentication
- Stripe integration
- File upload with Multer
- Rate limiting and security

### OCR Integration
- Built on existing dots.ocr technology
- Supports VLLM server integration
- Python-based processing pipeline
- Structured data extraction

## Getting Started

### Prerequisites
- Node.js 18+
- MongoDB
- Python 3.8+ (for OCR service)
- Stripe account (for payments)

### Installation

1. **Clone the repository**
   ```bash
   git clone <repository-url>
   cd fullstack-ocr
   ```

2. **Backend Setup**
   ```bash
   cd backend
   npm install
   cp .env.example .env
   # Edit .env with your configuration
   ```

3. **Frontend Setup**
   ```bash
   cd frontend
   npm install
   cp .env.local.example .env.local
   # Edit .env.local with your configuration
   ```

4. **Database Setup**
   ```bash
   # Start MongoDB
   mongod
   
   # Run database migrations (if any)
   cd backend
   npm run migrate
   ```

5. **OCR Service Setup**
   ```bash
   # Install dots.ocr dependencies
   pip install -r requirements.txt
   
   # Start VLLM server (see dots.ocr documentation)
   # This should run on http://localhost:8000
   ```

### Development

1. **Start the backend**
   ```bash
   cd backend
   npm run dev
   ```

2. **Start the frontend**
   ```bash
   cd frontend
   npm run dev
   ```

3. **Access the application**
   - Frontend: http://localhost:3000
   - Backend API: http://localhost:5000
   - API Documentation: http://localhost:5000/api/v1/docs

### Docker Deployment

1. **Create environment file**
   ```bash
   cp .env.example .env
   # Edit .env with your production values
   ```

2. **Start with Docker Compose**
   ```bash
   docker-compose up -d
   ```

3. **Access the application**
   - Application: http://localhost
   - Ensure your OCR service is accessible at the configured URL

## Environment Variables

### Backend (.env)
```env
PORT=5000
NODE_ENV=production
MONGODB_URI=mongodb://localhost:27017/ocr_app
JWT_SECRET=your_jwt_secret_key
STRIPE_SECRET_KEY=sk_live_your_stripe_secret
STRIPE_WEBHOOK_SECRET=whsec_your_webhook_secret
OCR_SERVICE_URL=http://localhost:8000
FRONTEND_URL=https://yourdomain.com
```

### Frontend (.env.local)
```env
NEXT_PUBLIC_API_URL=https://api.yourdomain.com/api/v1
NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY=pk_live_your_stripe_publishable
```

## API Documentation

### Authentication Endpoints
- `POST /api/v1/auth/signup` - User registration
- `POST /api/v1/auth/login` - User login
- `POST /api/v1/auth/logout` - User logout
- `POST /api/v1/auth/forgotPassword` - Password reset request
- `PATCH /api/v1/auth/resetPassword/:token` - Password reset

### Document Processing
- `POST /api/v1/documents/upload` - Upload and process document
- `GET /api/v1/documents` - Get user documents
- `GET /api/v1/documents/:id` - Get specific document
- `DELETE /api/v1/documents/:id` - Delete document
- `GET /api/v1/documents/usage` - Get usage statistics

### Subscription Management
- `GET /api/v1/subscription` - Get subscription details
- `POST /api/v1/subscription/create` - Create subscription
- `PATCH /api/v1/subscription/cancel` - Cancel subscription
- `POST /api/v1/subscription/billing-portal` - Billing portal access

### Enterprise API
- `POST /api/v1/enterprise/ocr` - Process document via API
- `GET /api/v1/enterprise/usage` - Get API usage statistics
- `GET /api/v1/enterprise/api-key` - Get API key
- `POST /api/v1/enterprise/api-key/regenerate` - Regenerate API key

## Stripe Integration

### Setup
1. Create a Stripe account and get API keys
2. Create product and price objects for Pro subscription
3. Set up webhook endpoints for subscription events
4. Configure environment variables

### Webhook Events
- `customer.subscription.updated` - Subscription status changes
- `customer.subscription.deleted` - Subscription cancellation
- `invoice.payment_succeeded` - Successful payment
- `invoice.payment_failed` - Failed payment

## Security Features

- JWT-based authentication
- Password hashing with bcrypt
- Rate limiting
- CORS configuration
- Input validation
- File type and size validation
- API key authentication for enterprise
- Helmet.js security headers

## Monitoring and Logging

- Health check endpoints
- Request logging with Morgan
- Error handling and logging
- Docker health checks

## Contributing

1. Fork the repository
2. Create a feature branch
3. Make your changes
4. Add tests if applicable
5. Submit a pull request

## License

This project is licensed under the MIT License - see the LICENSE file for details.

## Support

For support and questions:
- Check the API documentation at `/api/v1/docs`
- Review the existing issues
- Contact support for enterprise customers

## Roadmap

- [ ] Email notifications
- [ ] Advanced analytics dashboard
- [ ] Bulk document processing
- [ ] Document templates
- [ ] Advanced API features
- [ ] Mobile app