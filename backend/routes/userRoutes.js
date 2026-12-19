const express = require('express');
const {
  listUsers,
  createUser,
  getUser,
  updateUser,
  updateUserStatus,
} = require('../controllers/userController');
const { protect } = require('../middleware/authMiddleware');
const { authorize } = require('../middleware/roleMiddleware');
const { requireSelfOrAdmin } = require('../middleware/ownershipMiddleware');
const {
  validateObjectId,
  validateAdminCreateUser,
  validateAdminUpdateUser,
  validateUserStatusUpdate,
} = require('../middleware/validationMiddleware');

const router = express.Router();

router.use(protect);

router.get('/', authorize('admin'), listUsers);
router.post('/', authorize('admin'), validateAdminCreateUser, createUser);
router.get('/:id', requireSelfOrAdmin('id'), getUser);
router.patch('/:id', authorize('admin'), validateObjectId('id'), validateAdminUpdateUser, updateUser);
router.patch(
  '/:id/status',
  authorize('admin'),
  validateObjectId('id'),
  validateUserStatusUpdate,
  updateUserStatus
);

module.exports = router;
