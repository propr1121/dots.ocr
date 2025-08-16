const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
const validator = require('validator');

const userSchema = new mongoose.Schema({
  email: {
    type: String,
    required: [true, 'Email is required'],
    unique: true,
    lowercase: true,
    validate: [validator.isEmail, 'Please provide a valid email']
  },
  password: {
    type: String,
    required: [true, 'Password is required'],
    minlength: 8,
    select: false
  },
  firstName: {
    type: String,
    required: [true, 'First name is required'],
    trim: true,
    maxlength: 50
  },
  lastName: {
    type: String,
    required: [true, 'Last name is required'],
    trim: true,
    maxlength: 50
  },
  subscriptionTier: {
    type: String,
    enum: ['free', 'pro', 'enterprise'],
    default: 'free'
  },
  subscriptionId: {
    type: String,
    default: null
  },
  customerId: {
    type: String,
    default: null
  },
  subscriptionStatus: {
    type: String,
    enum: ['active', 'canceled', 'past_due', 'incomplete', 'trialing'],
    default: 'active'
  },
  subscriptionStartDate: Date,
  subscriptionEndDate: Date,
  usage: {
    freeCreditsUsed: {
      type: Number,
      default: 0
    },
    freeCreditsResetDate: {
      type: Date,
      default: Date.now
    },
    proCreditsUsed: {
      type: Number,
      default: 0
    },
    proCreditsResetDate: {
      type: Date,
      default: function() {
        const now = new Date();
        return new Date(now.getFullYear(), now.getMonth() + 1, 1);
      }
    },
    enterpriseUsage: {
      type: Number,
      default: 0
    }
  },
  enterpriseBilling: {
    currentPeriodStart: Date,
    currentPeriodEnd: Date,
    usageThisPeriod: {
      type: Number,
      default: 0
    },
    lastInvoiceAmount: {
      type: Number,
      default: 0
    },
    minimumChargeApplied: {
      type: Boolean,
      default: false
    }
  },
  apiKey: {
    type: String,
    unique: true,
    sparse: true
  },
  isEmailVerified: {
    type: Boolean,
    default: false
  },
  emailVerificationToken: String,
  passwordResetToken: String,
  passwordResetExpires: Date,
  isActive: {
    type: Boolean,
    default: true
  }
}, {
  timestamps: true,
  toJSON: { virtuals: true },
  toObject: { virtuals: true }
});

// Indexes for performance
userSchema.index({ email: 1 });
userSchema.index({ apiKey: 1 });
userSchema.index({ customerId: 1 });
userSchema.index({ subscriptionId: 1 });

// Virtual for full name
userSchema.virtual('fullName').get(function() {
  return `${this.firstName} ${this.lastName}`;
});

// Virtual for checking if free credits are available
userSchema.virtual('hasFreeCredits').get(function() {
  const now = new Date();
  const resetDate = new Date(this.usage.freeCreditsResetDate);
  
  // Reset credits if 24 hours have passed
  if (now >= resetDate) {
    return true;
  }
  
  return this.usage.freeCreditsUsed === 0;
});

// Virtual for checking pro credits availability
userSchema.virtual('hasProCredits').get(function() {
  if (this.subscriptionTier !== 'pro') return false;
  
  const now = new Date();
  const resetDate = new Date(this.usage.proCreditsResetDate);
  
  // Reset monthly credits if new month
  if (now >= resetDate) {
    return true;
  }
  
  return this.usage.proCreditsUsed < 30;
});

// Virtual for enterprise billing summary
userSchema.virtual('enterpriseBillingSummary').get(function() {
  if (this.subscriptionTier !== 'enterprise') return null;
  
  // Calculate usage cost using the same logic as StripeService
  const calculateCost = (usageCount) => {
    let cost = 0;
    if (usageCount <= 100) {
      cost = usageCount * 5; // $0.05 per call
    } else if (usageCount <= 1000) {
      cost = (100 * 5) + ((usageCount - 100) * 3); // $0.03 per call after 100
    } else {
      cost = (100 * 5) + (900 * 3) + ((usageCount - 1000) * 1); // $0.01 per call after 1000
    }
    return cost;
  };
  
  const usageCost = calculateCost(this.usage.enterpriseUsage);
  const minimumCharge = 9900; // $99.00 in cents
  const finalAmount = Math.max(usageCost, minimumCharge);
  
  return {
    usageCount: this.usage.enterpriseUsage,
    usageCost: usageCost / 100,
    minimumCharge: minimumCharge / 100,
    finalAmount: finalAmount / 100,
    isMinimumApplied: usageCost < minimumCharge,
    currentPeriodStart: this.enterpriseBilling?.currentPeriodStart,
    currentPeriodEnd: this.enterpriseBilling?.currentPeriodEnd,
  };
});

// Pre-save middleware to hash password
userSchema.pre('save', async function(next) {
  if (!this.isModified('password')) return next();
  
  this.password = await bcrypt.hash(this.password, 12);
  next();
});

// Instance method to check password
userSchema.methods.correctPassword = async function(candidatePassword, userPassword) {
  return await bcrypt.compare(candidatePassword, userPassword);
};

// Instance method to reset free credits if needed
userSchema.methods.resetFreeCreditsIfNeeded = function() {
  const now = new Date();
  const resetDate = new Date(this.usage.freeCreditsResetDate);
  
  if (now >= resetDate) {
    this.usage.freeCreditsUsed = 0;
    this.usage.freeCreditsResetDate = new Date(now.getTime() + 24 * 60 * 60 * 1000);
    return this.save();
  }
  
  return Promise.resolve(this);
};

// Instance method to reset pro credits if needed
userSchema.methods.resetProCreditsIfNeeded = function() {
  const now = new Date();
  const resetDate = new Date(this.usage.proCreditsResetDate);
  
  if (now >= resetDate) {
    this.usage.proCreditsUsed = 0;
    const nextMonth = new Date(now.getFullYear(), now.getMonth() + 1, 1);
    this.usage.proCreditsResetDate = nextMonth;
    return this.save();
  }
  
  return Promise.resolve(this);
};

// Instance method to reset enterprise billing period
userSchema.methods.resetEnterpriseBillingPeriod = function() {
  if (this.subscriptionTier !== 'enterprise') return Promise.resolve(this);
  
  const now = new Date();
  const nextMonth = new Date(now.getFullYear(), now.getMonth() + 1, 1);
  
  this.usage.enterpriseUsage = 0;
  this.enterpriseBilling = {
    currentPeriodStart: now,
    currentPeriodEnd: nextMonth,
    usageThisPeriod: 0,
    lastInvoiceAmount: 9900, // $99.00 minimum
    minimumChargeApplied: true
  };
  
  return this.save();
};

// Instance method to use credits
userSchema.methods.useCredit = async function(creditType = 'free') {
  if (creditType === 'free') {
    await this.resetFreeCreditsIfNeeded();
    if (!this.hasFreeCredits) {
      throw new Error('No free credits available');
    }
    this.usage.freeCreditsUsed = 1;
  } else if (creditType === 'pro') {
    await this.resetProCreditsIfNeeded();
    if (!this.hasProCredits) {
      throw new Error('No pro credits available');
    }
    this.usage.proCreditsUsed += 1;
  } else if (creditType === 'enterprise') {
    this.usage.enterpriseUsage += 1;
    if (this.enterpriseBilling) {
      this.enterpriseBilling.usageThisPeriod += 1;
    }
  }
  
  return this.save();
};

module.exports = mongoose.model('User', userSchema);