const express = require('express');
const healthRoutes = require('./healthRoutes');
const authRoutes = require('./authRoutes');
const userRoutes = require('./userRoutes');
const adminRoutes = require('./adminRoutes');
const attemptRoutes = require('./attemptRoutes');
const answerRoutes = require('./answerRoutes');
const scoreRoutes = require('./scoreRoutes');
const appealRoutes = require('./appealRoutes');

const router = express.Router();

router.use('/health', healthRoutes);
router.use('/auth', authRoutes);
router.use('/users', userRoutes);
router.use('/admin', adminRoutes);
router.use('/authoring', require('./authoringRoutes'));
router.use('/attempts', attemptRoutes);
router.use('/answers', answerRoutes);
router.use('/scores', scoreRoutes);
router.use('/appeals', appealRoutes);

module.exports = router;
