const express = require('express');
const { protect } = require('../middleware/authMiddleware');
const { authorize } = require('../middleware/roleMiddleware');
const { validateObjectId } = require('../middleware/validationMiddleware');
const {
  listEligibleExams,
  getEligibleExam,
  listMyAttempts,
  createOrResumeAttempt,
  getAttempt,
  finalizeAttempt,
} = require('../controllers/attemptController');

const router = express.Router();

// All candidate examination routes require an authenticated candidate account.
router.use(protect, authorize('candidate'));

// Candidate exam discovery (declared before /:id to avoid route shadowing)
router.get('/exams', listEligibleExams);
router.get('/exams/:examId', validateObjectId('examId'), getEligibleExam);

// Attempt lifecycle
router.get('/', listMyAttempts);
router.post('/', createOrResumeAttempt);
router.get('/:id', validateObjectId('id'), getAttempt);
router.post('/:id/submit', validateObjectId('id'), finalizeAttempt);

module.exports = router;
