const express = require('express');
const healthRoutes = require('./healthRoutes');
const authRoutes = require('./authRoutes');
const userRoutes = require('./userRoutes');
const attemptRoutes = require('./attemptRoutes');
const answerRoutes = require('./answerRoutes');

const router = express.Router();

router.use('/health', healthRoutes);
router.use('/auth', authRoutes);
router.use('/users', userRoutes);
router.use('/authoring', require('./authoringRoutes'));
router.use('/attempts', attemptRoutes);
router.use('/answers', answerRoutes);

module.exports = router;
