const express = require('express');
const {
  register,
  login,
  getMe,
  updateMe,
  changePassword,
  logout,
} = require('../controllers/authController');
const { protect } = require('../middleware/authMiddleware');
const {
  validateRegister,
  validateLogin,
  validateUpdateProfile,
  validateChangePassword,
} = require('../middleware/validationMiddleware');
const { authRateLimiter } = require('../middleware/rateLimitMiddleware');

const router = express.Router();

router.post('/register', authRateLimiter, validateRegister, register);
router.post('/login', authRateLimiter, validateLogin, login);
router.get('/me', protect, getMe);
router.patch('/me', protect, validateUpdateProfile, updateMe);
router.post('/change-password', authRateLimiter, protect, validateChangePassword, changePassword);
router.post('/logout', protect, logout);

module.exports = router;
