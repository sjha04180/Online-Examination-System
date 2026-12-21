const asyncHandler = require('../utils/asyncHandler');
const { sendSuccess } = require('../utils/response');
const {
  listReviewQueue,
  getReviewAttemptDetail,
  gradeDescriptiveAnswer,
  computeScoreForAttempt,
  publishScore,
  listStaffScores,
  listCandidateResults,
  getResultByAttemptId,
  getResultByScoreId,
} = require('../services/scoreService');

const getReviewQueue = asyncHandler(async (req, res) => {
  const result = await listReviewQueue(req.user, req.query);
  return sendSuccess(res, {
    message: 'Review queue retrieved successfully',
    data: { items: result.items, stats: result.stats },
    pagination: result.pagination,
  });
});

const getReviewAttempt = asyncHandler(async (req, res) => {
  const data = await getReviewAttemptDetail(req.params.attemptId, req.user);
  return sendSuccess(res, {
    message: 'Attempt review details retrieved successfully',
    data,
  });
});

const submitDescriptiveGrade = asyncHandler(async (req, res) => {
  const data = await gradeDescriptiveAnswer(
    req.params.attemptId,
    req.params.questionId,
    req.body,
    req.user
  );
  return sendSuccess(res, {
    message: 'Descriptive answer graded successfully',
    data,
  });
});

const computeAttemptScore = asyncHandler(async (req, res) => {
  const data = await computeScoreForAttempt(req.params.attemptId, req.user);
  return sendSuccess(res, {
    message: 'Score computed successfully',
    data,
  });
});

const publishAttemptScore = asyncHandler(async (req, res) => {
  const data = await publishScore(req.params.id, req.body, req.user);
  return sendSuccess(res, {
    message: 'Result published successfully',
    data,
  });
});

const listScores = asyncHandler(async (req, res) => {
  const result = await listStaffScores(req.user, req.query);
  return sendSuccess(res, {
    message: 'Scores retrieved successfully',
    data: { scores: result.scores, stats: result.stats },
    pagination: result.pagination,
  });
});

const getMyResults = asyncHandler(async (req, res) => {
  const data = await listCandidateResults(req.user._id);
  return sendSuccess(res, {
    message: 'Results retrieved successfully',
    data,
  });
});

const getAttemptResult = asyncHandler(async (req, res) => {
  const data = await getResultByAttemptId(req.params.attemptId, req.user);
  return sendSuccess(res, {
    message: 'Result breakdown retrieved successfully',
    data,
  });
});

const getScoreById = asyncHandler(async (req, res) => {
  const data = await getResultByScoreId(req.params.id, req.user);
  return sendSuccess(res, {
    message: 'Result details retrieved successfully',
    data,
  });
});

module.exports = {
  getReviewQueue,
  getReviewAttempt,
  submitDescriptiveGrade,
  computeAttemptScore,
  publishAttemptScore,
  listScores,
  getMyResults,
  getAttemptResult,
  getScoreById,
};
