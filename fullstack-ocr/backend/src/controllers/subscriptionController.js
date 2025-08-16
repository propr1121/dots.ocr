const stripeService = require('../services/stripeService');
const User = require('../models/User');

/**
 * Create subscription
 */
const createSubscription = async (req, res) => {
  try {
    const { priceId, paymentMethodId } = req.body;
    const { user } = req;

    if (!priceId || !paymentMethodId) {
      return res.status(400).json({
        status: 'fail',
        message: 'Price ID and payment method ID are required'
      });
    }

    const subscription = await stripeService.createSubscription(
      user, 
      priceId, 
      paymentMethodId
    );

    res.status(201).json({
      status: 'success',
      data: { subscription }
    });

  } catch (error) {
    console.error('Subscription creation error:', error);
    res.status(500).json({
      status: 'error',
      message: 'Error creating subscription',
      error: error.message
    });
  }
};

/**
 * Cancel subscription
 */
const cancelSubscription = async (req, res) => {
  try {
    const { user } = req;

    const subscription = await stripeService.cancelSubscription(user);

    res.status(200).json({
      status: 'success',
      data: { subscription }
    });

  } catch (error) {
    console.error('Subscription cancellation error:', error);
    res.status(500).json({
      status: 'error',
      message: 'Error canceling subscription',
      error: error.message
    });
  }
};

/**
 * Reactivate subscription
 */
const reactivateSubscription = async (req, res) => {
  try {
    const { user } = req;

    const subscription = await stripeService.reactivateSubscription(user);

    res.status(200).json({
      status: 'success',
      data: { subscription }
    });

  } catch (error) {
    console.error('Subscription reactivation error:', error);
    res.status(500).json({
      status: 'error',
      message: 'Error reactivating subscription',
      error: error.message
    });
  }
};

/**
 * Create billing portal session
 */
const createBillingPortal = async (req, res) => {
  try {
    const { user } = req;
    const { returnUrl } = req.body;

    if (!user.customerId) {
      return res.status(400).json({
        status: 'fail',
        message: 'User has no customer ID'
      });
    }

    const session = await stripeService.createBillingPortalSession(
      user.customerId,
      returnUrl || `${process.env.FRONTEND_URL}/settings`
    );

    res.status(200).json({
      status: 'success',
      data: { url: session.url }
    });

  } catch (error) {
    console.error('Billing portal error:', error);
    res.status(500).json({
      status: 'error',
      message: 'Error creating billing portal session',
      error: error.message
    });
  }
};

/**
 * Get subscription details
 */
const getSubscription = async (req, res) => {
  try {
    const { user } = req;

    // Get enterprise billing summary if applicable
    let enterpriseBilling = null;
    if (user.subscriptionTier === 'enterprise') {
      enterpriseBilling = stripeService.getEnterpriseBillingSummary(user);
    }

    res.status(200).json({
      status: 'success',
      data: {
        subscription: {
          tier: user.subscriptionTier,
          status: user.subscriptionStatus,
          subscriptionId: user.subscriptionId,
          customerId: user.customerId,
          startDate: user.subscriptionStartDate,
          endDate: user.subscriptionEndDate,
          usage: {
            freeCreditsUsed: user.usage.freeCreditsUsed,
            freeCreditsResetDate: user.usage.freeCreditsResetDate,
            proCreditsUsed: user.usage.proCreditsUsed,
            proCreditsResetDate: user.usage.proCreditsResetDate,
            enterpriseUsage: user.usage.enterpriseUsage,
            hasFreeCredits: user.hasFreeCredits,
            hasProCredits: user.hasProCredits
          },
          enterpriseBilling
        }
      }
    });

  } catch (error) {
    res.status(500).json({
      status: 'error',
      message: 'Error retrieving subscription details',
      error: error.message
    });
  }
};

/**
 * Get enterprise billing details
 */
const getEnterpriseBilling = async (req, res) => {
  try {
    const { user } = req;

    if (user.subscriptionTier !== 'enterprise') {
      return res.status(403).json({
        status: 'fail',
        message: 'Enterprise subscription required'
      });
    }

    const billingSummary = stripeService.getEnterpriseBillingSummary(user);

    res.status(200).json({
      status: 'success',
      data: {
        billing: billingSummary,
        explanation: {
          minimumCharge: 99,
          volumePricing: [
            { range: '1-100 calls', rate: '$0.05 per call' },
            { range: '101-1,000 calls', rate: '$0.03 per call' },
            { range: '1,000+ calls', rate: '$0.01 per call' }
          ],
          billingModel: 'You pay either the $99 monthly minimum OR your usage-based charges, whichever is higher.'
        }
      }
    });

  } catch (error) {
    res.status(500).json({
      status: 'error',
      message: 'Error retrieving enterprise billing details',
      error: error.message
    });
  }
};

/**
 * Handle Stripe webhooks
 */
const handleWebhook = async (req, res) => {
  try {
    const sig = req.headers['stripe-signature'];
    const endpointSecret = process.env.STRIPE_WEBHOOK_SECRET;

    let event;

    try {
      event = stripe.webhooks.constructEvent(req.body, sig, endpointSecret);
    } catch (err) {
      console.error('Webhook signature verification failed:', err.message);
      return res.status(400).send(`Webhook Error: ${err.message}`);
    }

    const success = await stripeService.handleWebhook(event);

    if (success) {
      res.status(200).json({ received: true });
    } else {
      res.status(500).json({ error: 'Webhook handling failed' });
    }

  } catch (error) {
    console.error('Webhook error:', error);
    res.status(500).json({
      status: 'error',
      message: 'Webhook processing error',
      error: error.message
    });
  }
};

module.exports = {
  createSubscription,
  cancelSubscription,
  reactivateSubscription,
  createBillingPortal,
  getSubscription,
  getEnterpriseBilling,
  handleWebhook
};