const asyncHandler = require('../utils/asyncHandler');
const { sendSuccess } = require('../utils/response');
const {
  saveCandidateAnswer,
  listAnswersForAttempt,
} = require('../services/answerService');

const upsertAnswer = asyncHandler(async (req, res) => {
  // Never trust a candidate ID from the request body; always use req.user._id.
  const data = await saveCandidateAnswer(req.body, req.user._id);
  return sendSuccess(res, {
    message: 'Answer saved successfully',
    data,
  });
});

const getAttemptAnswers = asyncHandler(async (req, res) => {
  const data = await listAnswersForAttempt(req.params.attemptId, req.user._id);
  return sendSuccess(res, {
    message: 'Answers retrieved successfully',
    data,
  });
});

module.exports = {
  upsertAnswer,
  getAttemptAnswers,
};
