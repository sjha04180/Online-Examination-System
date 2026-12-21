const asyncHandler = require('../utils/asyncHandler');
const { sendSuccess } = require('../utils/response');
const {
  createAppeal,
  listCandidateAppeals,
  listStaffAppeals,
  getAppealById,
  reviewAppeal,
} = require('../services/appealService');

const submitAppeal = asyncHandler(async (req, res) => {
  const data = await createAppeal(req.body, req.user);
  return sendSuccess(res, {
    statusCode: 201,
    message: 'Appeal submitted successfully',
    data,
  });
});

const getMyAppeals = asyncHandler(async (req, res) => {
  const data = await listCandidateAppeals(req.user._id);
  return sendSuccess(res, {
    message: 'Appeals retrieved successfully',
    data,
  });
});

const listAppeals = asyncHandler(async (req, res) => {
  const result = await listStaffAppeals(req.user, req.query);
  return sendSuccess(res, {
    message: 'Appeals retrieved successfully',
    data: { appeals: result.appeals, stats: result.stats },
    pagination: result.pagination,
  });
});

const getAppeal = asyncHandler(async (req, res) => {
  const data = await getAppealById(req.params.id, req.user);
  return sendSuccess(res, {
    message: 'Appeal details retrieved successfully',
    data,
  });
});

const handleReviewAppeal = asyncHandler(async (req, res) => {
  const data = await reviewAppeal(req.params.id, req.body, req.user);
  return sendSuccess(res, {
    message: 'Appeal updated successfully',
    data,
  });
});

module.exports = {
  submitAppeal,
  getMyAppeals,
  listAppeals,
  getAppeal,
  handleReviewAppeal,
};
