'use client';

import React, { useState, useEffect } from 'react';
import { motion } from 'framer-motion';
import { useAuth } from '@/contexts/AuthContext';
import { subscriptionAPI, enterpriseAPI } from '@/lib/api';
import ProtectedRoute from '@/components/ProtectedRoute';
import DashboardLayout from '@/components/Layout/DashboardLayout';
import {
  CreditCardIcon,
  KeyIcon,
  UserIcon,
  ShieldCheckIcon,
  ExclamationTriangleIcon,
  CheckCircleIcon,
  ArrowPathIcon,
} from '@heroicons/react/24/outline';
import { toast } from 'react-hot-toast';

export default function SettingsPage() {
  const { user, updatePassword } = useAuth();
  const [loading, setLoading] = useState(false);
  const [apiKey, setApiKey] = useState('');
  const [showApiKey, setShowApiKey] = useState(false);
  const [enterpriseBilling, setEnterpriseBilling] = useState(null);
  const [passwordForm, setPasswordForm] = useState({
    currentPassword: '',
    newPassword: '',
    confirmPassword: '',
  });

  const fetchApiKey = async () => {
    if (user?.subscriptionTier === 'enterprise') {
      try {
        const response = await enterpriseAPI.getApiKey();
        if (response.data.status === 'success') {
          setApiKey(response.data.data.apiKey);
        }
      } catch (error) {
        console.error('Failed to fetch API key:', error);
      }
    }
  };

  const fetchEnterpriseBilling = async () => {
    if (user?.subscriptionTier === 'enterprise') {
      try {
        const response = await subscriptionAPI.getSubscription();
        if (response.data.status === 'success' && response.data.data.subscription.enterpriseBilling) {
          setEnterpriseBilling(response.data.data.subscription.enterpriseBilling);
        }
      } catch (error) {
        console.error('Failed to fetch enterprise billing:', error);
      }
    }
  };

  useEffect(() => {
    fetchApiKey();
    fetchEnterpriseBilling();
  }, [user?.subscriptionTier]);

  const handleUpgradeToPro = async () => {
    setLoading(true);
    try {
      // In a real implementation, you would redirect to Stripe Checkout
      // For now, we'll show a placeholder
      toast.success('Redirecting to Stripe Checkout...');
      
      // Example: redirect to Stripe Checkout
      // const response = await subscriptionAPI.createSubscription({
      //   priceId: 'price_pro_monthly',
      //   paymentMethodId: 'pm_card_visa'
      // });
    } catch (error: any) {
      toast.error(error.response?.data?.message || 'Failed to upgrade');
    } finally {
      setLoading(false);
    }
  };

  const handleManageBilling = async () => {
    setLoading(true);
    try {
      const response = await subscriptionAPI.createBillingPortal(
        `${window.location.origin}/dashboard/settings`
      );
      
      if (response.data.status === 'success') {
        window.location.href = response.data.data.url;
      }
    } catch (error: any) {
      toast.error(error.response?.data?.message || 'Failed to open billing portal');
    } finally {
      setLoading(false);
    }
  };

  const handleCancelSubscription = async () => {
    if (!confirm('Are you sure you want to cancel your subscription?')) return;
    
    setLoading(true);
    try {
      const response = await subscriptionAPI.cancelSubscription();
      if (response.data.status === 'success') {
        toast.success('Subscription canceled successfully');
        // Refresh user data
        window.location.reload();
      }
    } catch (error: any) {
      toast.error(error.response?.data?.message || 'Failed to cancel subscription');
    } finally {
      setLoading(false);
    }
  };

  const handleRegenerateApiKey = async () => {
    if (!confirm('Are you sure you want to regenerate your API key? The old key will stop working immediately.')) return;
    
    setLoading(true);
    try {
      const response = await enterpriseAPI.regenerateApiKey();
      if (response.data.status === 'success') {
        setApiKey(response.data.data.apiKey);
        toast.success('API key regenerated successfully');
      }
    } catch (error: any) {
      toast.error(error.response?.data?.message || 'Failed to regenerate API key');
    } finally {
      setLoading(false);
    }
  };

  const handlePasswordUpdate = async (e: React.FormEvent) => {
    e.preventDefault();
    
    if (passwordForm.newPassword !== passwordForm.confirmPassword) {
      toast.error('New passwords do not match');
      return;
    }
    
    if (passwordForm.newPassword.length < 8) {
      toast.error('Password must be at least 8 characters');
      return;
    }
    
    setLoading(true);
    try {
      const success = await updatePassword(passwordForm.currentPassword, passwordForm.newPassword);
      if (success) {
        setPasswordForm({ currentPassword: '', newPassword: '', confirmPassword: '' });
      }
    } finally {
      setLoading(false);
    }
  };

  const copyApiKey = () => {
    navigator.clipboard.writeText(apiKey);
    toast.success('API key copied to clipboard');
  };

  return (
    <ProtectedRoute>
      <DashboardLayout>
        <div className="max-w-4xl mx-auto p-6">
          <h1 className="text-2xl font-bold text-gray-900 mb-8">Settings</h1>

          {/* Profile Section */}
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6 }}
            className="bg-white shadow rounded-lg mb-6"
          >
            <div className="px-6 py-4 border-b border-gray-200">
              <h2 className="text-lg font-medium text-gray-900 flex items-center">
                <UserIcon className="h-5 w-5 mr-2" />
                Profile Information
              </h2>
            </div>
            <div className="p-6">
              <div className="grid grid-cols-1 gap-6 sm:grid-cols-2">
                <div>
                  <label className="block text-sm font-medium text-gray-700">First Name</label>
                  <p className="mt-1 text-sm text-gray-900">{user?.firstName}</p>
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700">Last Name</label>
                  <p className="mt-1 text-sm text-gray-900">{user?.lastName}</p>
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-sm font-medium text-gray-700">Email</label>
                  <p className="mt-1 text-sm text-gray-900">{user?.email}</p>
                </div>
              </div>
            </div>
          </motion.div>

          {/* Subscription Section */}
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6, delay: 0.1 }}
            className="bg-white shadow rounded-lg mb-6"
          >
            <div className="px-6 py-4 border-b border-gray-200">
              <h2 className="text-lg font-medium text-gray-900 flex items-center">
                <CreditCardIcon className="h-5 w-5 mr-2" />
                Subscription
              </h2>
            </div>
            <div className="p-6">
              <div className="flex items-center justify-between mb-4">
                <div>
                  <h3 className="text-lg font-medium text-gray-900 capitalize">
                    {user?.subscriptionTier} Plan
                  </h3>
                  <p className="text-sm text-gray-600">
                    {user?.subscriptionTier === 'free' && 'Free plan with 1 document every 24 hours'}
                    {user?.subscriptionTier === 'pro' && 'Pro plan with 30 documents per month - $19.99/month'}
                    {user?.subscriptionTier === 'enterprise' && 'Enterprise plan - $99/month minimum OR pay-as-you-go (whichever is higher)'}
                  </p>
                </div>
                <div className="flex items-center">
                  {user?.subscriptionStatus === 'active' && (
                    <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-green-100 text-green-800">
                      <CheckCircleIcon className="h-4 w-4 mr-1" />
                      Active
                    </span>
                  )}
                </div>
              </div>

              <div className="space-y-4">
                {user?.subscriptionTier === 'free' && (
                  <button
                    onClick={handleUpgradeToPro}
                    disabled={loading}
                    className="w-full sm:w-auto inline-flex justify-center items-center px-4 py-2 border border-transparent text-sm font-medium rounded-md text-white bg-indigo-600 hover:bg-indigo-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-indigo-500 disabled:opacity-50"
                  >
                    Upgrade to Pro
                  </button>
                )}

                {user?.subscriptionTier === 'pro' && (
                  <div className="flex space-x-4">
                    <button
                      onClick={handleManageBilling}
                      disabled={loading}
                      className="inline-flex justify-center items-center px-4 py-2 border border-gray-300 text-sm font-medium rounded-md text-gray-700 bg-white hover:bg-gray-50 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-indigo-500 disabled:opacity-50"
                    >
                      Manage Billing
                    </button>
                    <button
                      onClick={handleCancelSubscription}
                      disabled={loading}
                      className="inline-flex justify-center items-center px-4 py-2 border border-transparent text-sm font-medium rounded-md text-red-700 bg-red-100 hover:bg-red-200 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-red-500 disabled:opacity-50"
                    >
                      Cancel Subscription
                    </button>
                  </div>
                )}

                {user?.subscriptionTier === 'enterprise' && (
                  <button
                    onClick={handleManageBilling}
                    disabled={loading}
                    className="inline-flex justify-center items-center px-4 py-2 border border-gray-300 text-sm font-medium rounded-md text-gray-700 bg-white hover:bg-gray-50 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-indigo-500 disabled:opacity-50"
                  >
                    Manage Billing
                  </button>
                )}
              </div>
            </div>
          </motion.div>

          {/* Enterprise Billing Section */}
          {user?.subscriptionTier === 'enterprise' && (
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.6, delay: 0.2 }}
              className="bg-white shadow rounded-lg mb-6"
            >
              <div className="px-6 py-4 border-b border-gray-200">
                <h2 className="text-lg font-medium text-gray-900 flex items-center">
                  <CreditCardIcon className="h-5 w-5 mr-2" />
                  Enterprise Billing
                </h2>
              </div>
              <div className="p-6">
                <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4">
                  <div className="bg-gray-50 rounded-lg p-4">
                    <dt className="text-sm font-medium text-gray-500">Current Usage</dt>
                    <dd className="mt-1 text-2xl font-semibold text-gray-900">
                      {enterpriseBilling?.usageCount || 0}
                    </dd>
                    <p className="text-xs text-gray-600 mt-1">API calls this month</p>
                  </div>
                  
                  <div className="bg-gray-50 rounded-lg p-4">
                    <dt className="text-sm font-medium text-gray-500">Usage Cost</dt>
                    <dd className="mt-1 text-2xl font-semibold text-gray-900">
                      ${enterpriseBilling?.usageCost?.toFixed(2) || '0.00'}
                    </dd>
                    <p className="text-xs text-gray-600 mt-1">Based on volume pricing</p>
                  </div>
                  
                  <div className="bg-gray-50 rounded-lg p-4">
                    <dt className="text-sm font-medium text-gray-500">Monthly Minimum</dt>
                    <dd className="mt-1 text-2xl font-semibold text-gray-900">
                      ${enterpriseBilling?.minimumCharge?.toFixed(2) || '99.00'}
                    </dd>
                    <p className="text-xs text-gray-600 mt-1">Base monthly charge</p>
                  </div>
                  
                  <div className="bg-indigo-50 rounded-lg p-4">
                    <dt className="text-sm font-medium text-indigo-600">You'll Pay</dt>
                    <dd className="mt-1 text-2xl font-semibold text-indigo-900">
                      ${enterpriseBilling?.finalAmount?.toFixed(2) || '99.00'}
                    </dd>
                    <p className="text-xs text-indigo-600 mt-1">
                      {enterpriseBilling?.isMinimumApplied ? 'Minimum applied' : 'Usage-based'}
                    </p>
                  </div>
                </div>
                
                <div className="mt-6 bg-blue-50 border border-blue-200 rounded-md p-4">
                  <div className="flex">
                    <div className="flex-shrink-0">
                      <CheckCircleIcon className="h-5 w-5 text-blue-400" />
                    </div>
                    <div className="ml-3">
                      <h3 className="text-sm font-medium text-blue-800">Enterprise Pricing Model</h3>
                      <div className="mt-2 text-sm text-blue-700">
                        <p className="mb-2">You pay either the $99 monthly minimum OR your usage-based charges, whichever is higher.</p>
                        <p className="font-medium">Volume Pricing:</p>
                        <ul className="list-disc list-inside mt-1 space-y-1">
                          <li>1-100 calls: $0.05 per call</li>
                          <li>101-1,000 calls: $0.03 per call</li>
                          <li>1,000+ calls: $0.01 per call</li>
                        </ul>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </motion.div>
          )}

          {/* API Key Section (Enterprise only) */}
          {user?.subscriptionTier === 'enterprise' && (
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.6, delay: 0.3 }}
              className="bg-white shadow rounded-lg mb-6"
            >
              <div className="px-6 py-4 border-b border-gray-200">
                <h2 className="text-lg font-medium text-gray-900 flex items-center">
                  <KeyIcon className="h-5 w-5 mr-2" />
                  API Access
                </h2>
              </div>
              <div className="p-6">
                <div className="mb-4">
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    API Key
                  </label>
                  <div className="flex items-center space-x-2">
                    <div className="flex-1">
                      <input
                        type={showApiKey ? 'text' : 'password'}
                        value={apiKey}
                        readOnly
                        className="w-full px-3 py-2 border border-gray-300 rounded-md bg-gray-50 text-sm font-mono"
                      />
                    </div>
                    <button
                      onClick={() => setShowApiKey(!showApiKey)}
                      className="px-3 py-2 border border-gray-300 rounded-md text-sm font-medium text-gray-700 bg-white hover:bg-gray-50"
                    >
                      {showApiKey ? 'Hide' : 'Show'}
                    </button>
                    <button
                      onClick={copyApiKey}
                      className="px-3 py-2 border border-gray-300 rounded-md text-sm font-medium text-gray-700 bg-white hover:bg-gray-50"
                    >
                      Copy
                    </button>
                  </div>
                </div>
                
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-sm text-gray-600">
                      Use this API key to authenticate your requests to our Enterprise API.
                    </p>
                  </div>
                  <button
                    onClick={handleRegenerateApiKey}
                    disabled={loading}
                    className="inline-flex items-center px-3 py-2 border border-gray-300 text-sm font-medium rounded-md text-gray-700 bg-white hover:bg-gray-50 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-indigo-500 disabled:opacity-50"
                  >
                    <ArrowPathIcon className="h-4 w-4 mr-1" />
                    Regenerate
                  </button>
                </div>
              </div>
            </motion.div>
          )}

          {/* Security Section */}
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6, delay: 0.4 }}
            className="bg-white shadow rounded-lg"
          >
            <div className="px-6 py-4 border-b border-gray-200">
              <h2 className="text-lg font-medium text-gray-900 flex items-center">
                <ShieldCheckIcon className="h-5 w-5 mr-2" />
                Security
              </h2>
            </div>
            <div className="p-6">
              <form onSubmit={handlePasswordUpdate} className="space-y-4">
                <div>
                  <label htmlFor="currentPassword" className="block text-sm font-medium text-gray-700">
                    Current Password
                  </label>
                  <input
                    type="password"
                    id="currentPassword"
                    value={passwordForm.currentPassword}
                    onChange={(e) => setPasswordForm(prev => ({ ...prev, currentPassword: e.target.value }))}
                    className="mt-1 block w-full px-3 py-2 border border-gray-300 rounded-md shadow-sm focus:outline-none focus:ring-indigo-500 focus:border-indigo-500 sm:text-sm"
                    required
                  />
                </div>
                
                <div>
                  <label htmlFor="newPassword" className="block text-sm font-medium text-gray-700">
                    New Password
                  </label>
                  <input
                    type="password"
                    id="newPassword"
                    value={passwordForm.newPassword}
                    onChange={(e) => setPasswordForm(prev => ({ ...prev, newPassword: e.target.value }))}
                    className="mt-1 block w-full px-3 py-2 border border-gray-300 rounded-md shadow-sm focus:outline-none focus:ring-indigo-500 focus:border-indigo-500 sm:text-sm"
                    required
                    minLength={8}
                  />
                </div>
                
                <div>
                  <label htmlFor="confirmPassword" className="block text-sm font-medium text-gray-700">
                    Confirm New Password
                  </label>
                  <input
                    type="password"
                    id="confirmPassword"
                    value={passwordForm.confirmPassword}
                    onChange={(e) => setPasswordForm(prev => ({ ...prev, confirmPassword: e.target.value }))}
                    className="mt-1 block w-full px-3 py-2 border border-gray-300 rounded-md shadow-sm focus:outline-none focus:ring-indigo-500 focus:border-indigo-500 sm:text-sm"
                    required
                    minLength={8}
                  />
                </div>
                
                <div>
                  <button
                    type="submit"
                    disabled={loading}
                    className="inline-flex justify-center items-center px-4 py-2 border border-transparent text-sm font-medium rounded-md text-white bg-indigo-600 hover:bg-indigo-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-indigo-500 disabled:opacity-50"
                  >
                    {loading ? 'Updating...' : 'Update Password'}
                  </button>
                </div>
              </form>
            </div>
          </motion.div>
        </div>
      </DashboardLayout>
    </ProtectedRoute>
  );
}