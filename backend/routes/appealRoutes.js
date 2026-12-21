const express = require('express');
const { protect } = require('../middleware/authMiddleware');
const { authorize } = require('../middleware/roleMiddleware');
const { validateObjectId } = require('../middleware/validationMiddleware');
const {
  submitAppeal,
  getMyAppeals,
  listAppeals,
  getAppeal,
  handleReviewAppeal,
} = require('../controllers/appealController');

const router = express.Router();

router.use(protect);

// Candidate appeal endpoints (declared before /:id)
router.get('/me', authorize('candidate'), getMyAppeals);
router.post('/', authorize('candidate'), submitAppeal);

// Staff appeal queue and resolution
router.get('/', authorize('examiner', 'admin'), listAppeals);
router.get('/:id', validateObjectId('id'), getAppeal);
router.patch(
  '/:id/review',
  authorize('examiner', 'admin'),
  validateObjectId('id'),
  handleReviewAppeal
);

module.exports = router;
