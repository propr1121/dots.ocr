const express = require('express');
const authController = require('../controllers/authController');
const { protect } = require('../middleware/auth');

const router = express.Router();

// Public routes
router.post('/signup', authController.validateSignUp, authController.signUp);
router.post('/login', authController.validateLogin, authController.login);
router.post('/forgotPassword', authController.forgotPassword);
router.patch('/resetPassword/:token', authController.resetPassword);

// Protected routes
router.post('/logout', authController.logout);
router.patch('/updatePassword', protect, authController.updatePassword);

module.exports = router;