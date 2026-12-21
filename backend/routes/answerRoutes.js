const express = require('express');
const { protect } = require('../middleware/authMiddleware');
const { authorize } = require('../middleware/roleMiddleware');
const { validateObjectId } = require('../middleware/validationMiddleware');
const { answerAutosaveRateLimiter } = require('../middleware/rateLimitMiddleware');
const {
  upsertAnswer,
  getAttemptAnswers,
} = require('../controllers/answerController');

const router = express.Router();

// All answer routes require an authenticated candidate account.
router.use(protect, authorize('candidate'));

router.put('/', answerAutosaveRateLimiter, upsertAnswer);
router.get('/attempt/:attemptId', validateObjectId('attemptId'), getAttemptAnswers);

module.exports = router;
