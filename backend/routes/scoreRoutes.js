const express = require('express');
const { protect } = require('../middleware/authMiddleware');
const { authorize } = require('../middleware/roleMiddleware');
const { validateObjectId } = require('../middleware/validationMiddleware');
const {
  getReviewQueue,
  getReviewAttempt,
  submitDescriptiveGrade,
  computeAttemptScore,
  publishAttemptScore,
  listScores,
  getMyResults,
  getAttemptResult,
  getScoreById,
} = require('../controllers/scoreController');

const router = express.Router();

router.use(protect);

// Candidate self-service results (declared before /:id)
router.get('/me', authorize('candidate'), getMyResults);

// Examiner & Admin manual descriptive review queue
router.get('/review-queue', authorize('examiner', 'admin'), getReviewQueue);
router.get(
  '/review-queue/:attemptId',
  authorize('examiner', 'admin'),
  validateObjectId('attemptId'),
  getReviewAttempt
);
router.put(
  '/review-queue/:attemptId/answers/:questionId',
  authorize('examiner', 'admin'),
  validateObjectId('attemptId'),
  validateObjectId('questionId'),
  submitDescriptiveGrade
);

// Score computation, lookup, and publication
router.get('/', authorize('examiner', 'admin'), listScores);
router.get('/attempt/:attemptId', validateObjectId('attemptId'), getAttemptResult);
router.post(
  '/attempt/:attemptId/compute',
  authorize('examiner', 'admin'),
  validateObjectId('attemptId'),
  computeAttemptScore
);
router.post(
  '/:id/publish',
  authorize('examiner', 'admin'),
  validateObjectId('id'),
  publishAttemptScore
);
router.get('/:id', validateObjectId('id'), getScoreById);

module.exports = router;
