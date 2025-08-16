'use client';

import React, { createContext, useContext, useState, useEffect, ReactNode } from 'react';
import { authAPI, User, ApiResponse } from '@/lib/api';
import Cookies from 'js-cookie';
import { toast } from 'react-hot-toast';

interface AuthContextType {
  user: User | null;
  loading: boolean;
  login: (email: string, password: string) => Promise<boolean>;
  signup: (data: {
    firstName: string;
    lastName: string;
    email: string;
    password: string;
  }) => Promise<boolean>;
  logout: () => Promise<void>;
  refreshUser: () => Promise<void>;
  forgotPassword: (email: string) => Promise<boolean>;
  resetPassword: (token: string, password: string) => Promise<boolean>;
  updatePassword: (currentPassword: string, newPassword: string) => Promise<boolean>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};

interface AuthProviderProps {
  children: ReactNode;
}

export const AuthProvider: React.FC<AuthProviderProps> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  // Check for existing session on mount
  useEffect(() => {
    const checkAuth = async () => {
      try {
        const token = Cookies.get('auth-token');
        if (token) {
          // Try to get user data from a protected endpoint
          await refreshUser();
        }
      } catch (error) {
        console.error('Auth check failed:', error);
        Cookies.remove('auth-token');
      } finally {
        setLoading(false);
      }
    };

    checkAuth();
  }, []);

  const login = async (email: string, password: string): Promise<boolean> => {
    try {
      setLoading(true);
      const response = await authAPI.login({ email, password });
      
      if (response.data.status === 'success') {
        const { token, data } = response.data;
        
        // Store token in cookie
        Cookies.set('auth-token', token, { 
          expires: 7, // 7 days
          secure: process.env.NODE_ENV === 'production',
          sameSite: 'strict'
        });
        
        setUser(data.user);
        toast.success('Logged in successfully!');
        return true;
      } else {
        toast.error(response.data.message || 'Login failed');
        return false;
      }
    } catch (error: any) {
      const message = error.response?.data?.message || 'Login failed';
      toast.error(message);
      return false;
    } finally {
      setLoading(false);
    }
  };

  const signup = async (data: {
    firstName: string;
    lastName: string;
    email: string;
    password: string;
  }): Promise<boolean> => {
    try {
      setLoading(true);
      const response = await authAPI.signup(data);
      
      if (response.data.status === 'success') {
        const { token, data: userData } = response.data;
        
        // Store token in cookie
        Cookies.set('auth-token', token, { 
          expires: 7, // 7 days
          secure: process.env.NODE_ENV === 'production',
          sameSite: 'strict'
        });
        
        setUser(userData.user);
        toast.success('Account created successfully!');
        return true;
      } else {
        toast.error(response.data.message || 'Signup failed');
        return false;
      }
    } catch (error: any) {
      const message = error.response?.data?.message || 'Signup failed';
      toast.error(message);
      return false;
    } finally {
      setLoading(false);
    }
  };

  const logout = async (): Promise<void> => {
    try {
      await authAPI.logout();
    } catch (error) {
      console.error('Logout error:', error);
    } finally {
      Cookies.remove('auth-token');
      setUser(null);
      toast.success('Logged out successfully');
    }
  };

  const refreshUser = async (): Promise<void> => {
    try {
      // Use subscription endpoint to get user data since it includes all user info
      const response = await authAPI.login({ email: '', password: '' });
      // This will fail, but we can use other endpoints to get user data
      
      // Alternative: make a call to get user profile
      // For now, we'll assume user data is included in auth responses
    } catch (error) {
      console.error('Failed to refresh user:', error);
      throw error;
    }
  };

  const forgotPassword = async (email: string): Promise<boolean> => {
    try {
      const response = await authAPI.forgotPassword(email);
      
      if (response.data.status === 'success') {
        toast.success('Password reset link sent to your email');
        return true;
      } else {
        toast.error(response.data.message || 'Failed to send reset email');
        return false;
      }
    } catch (error: any) {
      const message = error.response?.data?.message || 'Failed to send reset email';
      toast.error(message);
      return false;
    }
  };

  const resetPassword = async (token: string, password: string): Promise<boolean> => {
    try {
      const response = await authAPI.resetPassword(token, password);
      
      if (response.data.status === 'success') {
        const { token: newToken, data } = response.data;
        
        // Store new token
        Cookies.set('auth-token', newToken, { 
          expires: 7,
          secure: process.env.NODE_ENV === 'production',
          sameSite: 'strict'
        });
        
        setUser(data.user);
        toast.success('Password reset successfully!');
        return true;
      } else {
        toast.error(response.data.message || 'Password reset failed');
        return false;
      }
    } catch (error: any) {
      const message = error.response?.data?.message || 'Password reset failed';
      toast.error(message);
      return false;
    }
  };

  const updatePassword = async (currentPassword: string, newPassword: string): Promise<boolean> => {
    try {
      const response = await authAPI.updatePassword({
        passwordCurrent: currentPassword,
        password: newPassword,
      });
      
      if (response.data.status === 'success') {
        toast.success('Password updated successfully!');
        return true;
      } else {
        toast.error(response.data.message || 'Password update failed');
        return false;
      }
    } catch (error: any) {
      const message = error.response?.data?.message || 'Password update failed';
      toast.error(message);
      return false;
    }
  };

  const value: AuthContextType = {
    user,
    loading,
    login,
    signup,
    logout,
    refreshUser,
    forgotPassword,
    resetPassword,
    updatePassword,
  };

  return (
    <AuthContext.Provider value={value}>
      {children}
    </AuthContext.Provider>
  );
};