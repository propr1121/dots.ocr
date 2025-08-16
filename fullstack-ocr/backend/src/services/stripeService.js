const stripe = require('stripe')(process.env.STRIPE_SECRET_KEY);
const User = require('../models/User');

class StripeService {
  constructor() {
    this.proPriceId = process.env.STRIPE_PRO_PRICE_ID; // Set in environment
    this.enterprisePriceId = process.env.STRIPE_ENTERPRISE_PRICE_ID; // Set in environment
    this.enterpriseMinimumCharge = 9900; // $99.00 in cents
  }

  /**
   * Create a new customer in Stripe
   * @param {Object} user - User object
   * @returns {Promise<Object>} Stripe customer
   */
  async createCustomer(user) {
    try {
      const customer = await stripe.customers.create({
        email: user.email,
        name: `${user.firstName} ${user.lastName}`,
        metadata: {
          userId: user._id.toString(),
        },
      });

      // Update user with customer ID
      user.customerId = customer.id;
      await user.save();

      return customer;
    } catch (error) {
      console.error('Error creating Stripe customer:', error);
      throw error;
    }
  }

  /**
   * Create a subscription for a user
   * @param {Object} user - User object
   * @param {string} priceId - Stripe price ID
   * @param {string} paymentMethodId - Payment method ID
   * @returns {Promise<Object>} Subscription object
   */
  async createSubscription(user, priceId, paymentMethodId) {
    try {
      let customerId = user.customerId;

      // Create customer if doesn't exist
      if (!customerId) {
        const customer = await this.createCustomer(user);
        customerId = customer.id;
      }

      // Attach payment method to customer
      await stripe.paymentMethods.attach(paymentMethodId, {
        customer: customerId,
      });

      // Set as default payment method
      await stripe.customers.update(customerId, {
        invoice_settings: {
          default_payment_method: paymentMethodId,
        },
      });

      // Create subscription
      const subscription = await stripe.subscriptions.create({
        customer: customerId,
        items: [{ price: priceId }],
        payment_settings: {
          payment_method_types: ['card'],
          save_default_payment_method: 'on_subscription',
        },
        expand: ['latest_invoice.payment_intent'],
      });

      // Update user subscription info
      const tier = priceId === this.proPriceId ? 'pro' : 'enterprise';
      user.subscriptionId = subscription.id;
      user.subscriptionTier = tier;
      user.subscriptionStatus = subscription.status;
      user.subscriptionStartDate = new Date(subscription.created * 1000);
      
      if (subscription.current_period_end) {
        user.subscriptionEndDate = new Date(subscription.current_period_end * 1000);
      }

      // Initialize enterprise billing if enterprise tier
      if (tier === 'enterprise') {
        user.enterpriseBilling = {
          currentPeriodStart: new Date(subscription.created * 1000),
          currentPeriodEnd: new Date(subscription.current_period_end * 1000),
          usageThisPeriod: 0,
          lastInvoiceAmount: this.enterpriseMinimumCharge,
          minimumChargeApplied: true
        };
      }

      await user.save();

      return subscription;
    } catch (error) {
      console.error('Error creating subscription:', error);
      throw error;
    }
  }

  /**
   * Cancel a subscription
   * @param {Object} user - User object
   * @returns {Promise<Object>} Canceled subscription
   */
  async cancelSubscription(user) {
    try {
      if (!user.subscriptionId) {
        throw new Error('User has no active subscription');
      }

      const subscription = await stripe.subscriptions.update(user.subscriptionId, {
        cancel_at_period_end: true,
      });

      // Update user
      user.subscriptionStatus = 'canceled';
      await user.save();

      return subscription;
    } catch (error) {
      console.error('Error canceling subscription:', error);
      throw error;
    }
  }

  /**
   * Reactivate a canceled subscription
   * @param {Object} user - User object
   * @returns {Promise<Object>} Reactivated subscription
   */
  async reactivateSubscription(user) {
    try {
      if (!user.subscriptionId) {
        throw new Error('User has no subscription to reactivate');
      }

      const subscription = await stripe.subscriptions.update(user.subscriptionId, {
        cancel_at_period_end: false,
      });

      // Update user
      user.subscriptionStatus = 'active';
      await user.save();

      return subscription;
    } catch (error) {
      console.error('Error reactivating subscription:', error);
      throw error;
    }
  }

  /**
   * Create a billing portal session for customer to manage their subscription
   * @param {string} customerId - Stripe customer ID
   * @param {string} returnUrl - URL to return to after managing subscription
   * @returns {Promise<Object>} Portal session
   */
  async createBillingPortalSession(customerId, returnUrl) {
    try {
      const session = await stripe.billingPortal.sessions.create({
        customer: customerId,
        return_url: returnUrl,
      });

      return session;
    } catch (error) {
      console.error('Error creating billing portal session:', error);
      throw error;
    }
  }

  /**
   * Handle Stripe webhook events
   * @param {Object} event - Stripe webhook event
   * @returns {Promise<boolean>} Success status
   */
  async handleWebhook(event) {
    try {
      switch (event.type) {
        case 'customer.subscription.updated':
          await this.handleSubscriptionUpdated(event.data.object);
          break;
        case 'customer.subscription.deleted':
          await this.handleSubscriptionDeleted(event.data.object);
          break;
        case 'invoice.payment_succeeded':
          await this.handlePaymentSucceeded(event.data.object);
          break;
        case 'invoice.payment_failed':
          await this.handlePaymentFailed(event.data.object);
          break;
        case 'invoice.upcoming':
          await this.handleUpcomingInvoice(event.data.object);
          break;
        default:
          console.log(`Unhandled event type: ${event.type}`);
      }
      return true;
    } catch (error) {
      console.error('Error handling webhook:', error);
      return false;
    }
  }

  /**
   * Handle subscription updated webhook
   * @param {Object} subscription - Stripe subscription object
   */
  async handleSubscriptionUpdated(subscription) {
    const user = await User.findOne({ subscriptionId: subscription.id });
    if (!user) return;

    user.subscriptionStatus = subscription.status;
    user.subscriptionEndDate = new Date(subscription.current_period_end * 1000);

    // Reset credits if subscription renewed
    if (subscription.status === 'active') {
      await user.resetProCreditsIfNeeded();
      
      // Reset enterprise billing period if enterprise
      if (user.subscriptionTier === 'enterprise') {
        user.enterpriseBilling = {
          currentPeriodStart: new Date(subscription.current_period_start * 1000),
          currentPeriodEnd: new Date(subscription.current_period_end * 1000),
          usageThisPeriod: 0,
          lastInvoiceAmount: this.enterpriseMinimumCharge,
          minimumChargeApplied: true
        };
      }
    }

    await user.save();
  }

  /**
   * Handle subscription deleted webhook
   * @param {Object} subscription - Stripe subscription object
   */
  async handleSubscriptionDeleted(subscription) {
    const user = await User.findOne({ subscriptionId: subscription.id });
    if (!user) return;

    user.subscriptionTier = 'free';
    user.subscriptionStatus = 'canceled';
    user.subscriptionId = null;
    user.subscriptionEndDate = null;
    user.enterpriseBilling = undefined;

    await user.save();
  }

  /**
   * Handle payment succeeded webhook
   * @param {Object} invoice - Stripe invoice object
   */
  async handlePaymentSucceeded(invoice) {
    if (invoice.subscription) {
      const user = await User.findOne({ subscriptionId: invoice.subscription });
      if (user) {
        // Reset monthly credits on successful payment
        await user.resetProCreditsIfNeeded();
        
        // Update enterprise billing if applicable
        if (user.subscriptionTier === 'enterprise' && user.enterpriseBilling) {
          user.enterpriseBilling.lastInvoiceAmount = invoice.amount_paid;
          user.enterpriseBilling.usageThisPeriod = 0;
          user.enterpriseBilling.minimumChargeApplied = invoice.amount_paid === this.enterpriseMinimumCharge;
          await user.save();
        }
      }
    }
  }

  /**
   * Handle payment failed webhook
   * @param {Object} invoice - Stripe invoice object
   */
  async handlePaymentFailed(invoice) {
    if (invoice.subscription) {
      const user = await User.findOne({ subscriptionId: invoice.subscription });
      if (user) {
        user.subscriptionStatus = 'past_due';
        await user.save();
      }
    }
  }

  /**
   * Handle upcoming invoice webhook for enterprise billing
   * @param {Object} invoice - Stripe invoice object
   */
  async handleUpcomingInvoice(invoice) {
    if (invoice.subscription) {
      const user = await User.findOne({ subscriptionId: invoice.subscription });
      if (user && user.subscriptionTier === 'enterprise') {
        // Calculate usage-based charges for the current period
        const usageCost = this.calculateEnterpriseCost(user.usage.enterpriseUsage);
        const finalAmount = Math.max(usageCost, this.enterpriseMinimumCharge);
        
        // Create usage-based invoice items if usage exceeds minimum
        if (usageCost > this.enterpriseMinimumCharge) {
          await stripe.invoiceItems.create({
            customer: user.customerId,
            amount: usageCost - this.enterpriseMinimumCharge,
            currency: 'usd',
            description: `API Usage Overage - ${user.usage.enterpriseUsage} calls (${usageCost/100} total, ${this.enterpriseMinimumCharge/100} base)`,
            subscription: invoice.subscription,
          });
        }
      }
    }
  }

  /**
   * Calculate enterprise API cost based on usage volume
   * @param {number} usageCount - Number of API calls
   * @returns {number} Cost in cents
   */
  calculateEnterpriseCost(usageCount) {
    // Volume-based pricing: $0.05 for 1-100, $0.03 for 101-1000, $0.01 for 1000+
    let cost = 0;
    
    if (usageCount <= 100) {
      cost = usageCount * 5; // $0.05 per call
    } else if (usageCount <= 1000) {
      cost = (100 * 5) + ((usageCount - 100) * 3); // $0.03 per call after 100
    } else {
      cost = (100 * 5) + (900 * 3) + ((usageCount - 1000) * 1); // $0.01 per call after 1000
    }
    
    return cost; // Return cost in cents
  }

  /**
   * Get enterprise billing summary for current period
   * @param {Object} user - User object
   * @returns {Object} Billing summary
   */
  getEnterpriseBillingSummary(user) {
    if (user.subscriptionTier !== 'enterprise') {
      return null;
    }

    const usageCost = this.calculateEnterpriseCost(user.usage.enterpriseUsage);
    const minimumCharge = this.enterpriseMinimumCharge;
    const finalAmount = Math.max(usageCost, minimumCharge);
    
    return {
      usageCount: user.usage.enterpriseUsage,
      usageCost: usageCost / 100, // Convert to dollars
      minimumCharge: minimumCharge / 100, // Convert to dollars
      finalAmount: finalAmount / 100, // Convert to dollars
      isMinimumApplied: usageCost < minimumCharge,
      currentPeriodStart: user.enterpriseBilling?.currentPeriodStart,
      currentPeriodEnd: user.enterpriseBilling?.currentPeriodEnd,
    };
  }

  /**
   * Create an invoice for enterprise usage (manual billing)
   * @param {Object} user - User object
   * @param {number} usageCount - Number of API calls
   * @returns {Promise<Object>} Stripe invoice
   */
  async createEnterpriseInvoice(user, usageCount) {
    try {
      const usageCost = this.calculateEnterpriseCost(usageCount);
      const finalAmount = Math.max(usageCost, this.enterpriseMinimumCharge);
      
      // Create invoice items
      await stripe.invoiceItems.create({
        customer: user.customerId,
        amount: this.enterpriseMinimumCharge,
        currency: 'usd',
        description: 'Enterprise Plan - Base Monthly Charge',
      });

      if (usageCost > this.enterpriseMinimumCharge) {
        await stripe.invoiceItems.create({
          customer: user.customerId,
          amount: usageCost - this.enterpriseMinimumCharge,
          currency: 'usd',
          description: `API Usage Overage - ${usageCount} calls`,
        });
      }

      const invoice = await stripe.invoices.create({
        customer: user.customerId,
        auto_advance: true,
        description: `Enterprise API Usage - ${usageCount} calls, $${finalAmount/100} total`,
      });

      return invoice;
    } catch (error) {
      console.error('Error creating enterprise invoice:', error);
      throw error;
    }
  }
}

module.exports = new StripeService();