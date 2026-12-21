const express = require('express');
const { protect } = require('../middleware/authMiddleware');
const { authorize } = require('../middleware/roleMiddleware');
const {
  getStats,
  listExams,
  updateExamStatus,
  listAuditLogs,
} = require('../controllers/adminController');

const router = express.Router();

router.use(protect, authorize('admin'));

router.get('/stats', getStats);
router.get('/exams', listExams);
router.patch('/exams/:id/status', updateExamStatus);
router.get('/audit-logs', listAuditLogs);

module.exports = router;
