const express = require('express');
const subscriptionController = require('../controllers/subscriptionController');
const { protect } = require('../middleware/auth');

const router = express.Router();

// Webhook route (no auth required)
router.post('/webhook', express.raw({ type: 'application/json' }), subscriptionController.handleWebhook);

// Protected routes
router.use(protect);

router.get('/', subscriptionController.getSubscription);
router.get('/enterprise-billing', subscriptionController.getEnterpriseBilling);
router.post('/create', subscriptionController.createSubscription);
router.patch('/cancel', subscriptionController.cancelSubscription);
router.patch('/reactivate', subscriptionController.reactivateSubscription);
router.post('/billing-portal', subscriptionController.createBillingPortal);

module.exports = router;