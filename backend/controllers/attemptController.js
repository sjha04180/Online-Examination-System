const asyncHandler = require('../utils/asyncHandler');
const { sendSuccess } = require('../utils/response');
const AppError = require('../utils/AppError');
const {
  listCandidateExams,
  getCandidateExamDetails,
  listCandidateAttempts,
  startOrResumeAttempt,
  getAttemptForCandidate,
  submitAttempt,
} = require('../services/attemptService');

const listEligibleExams = asyncHandler(async (req, res) => {
  const data = await listCandidateExams(req.user._id);
  return sendSuccess(res, {
    message: 'Assigned exams retrieved successfully',
    data,
  });
});

const getEligibleExam = asyncHandler(async (req, res) => {
  const data = await getCandidateExamDetails(req.params.examId, req.user._id);
  return sendSuccess(res, {
    message: 'Exam details retrieved successfully',
    data,
  });
});

const listMyAttempts = asyncHandler(async (req, res) => {
  const data = await listCandidateAttempts(req.user._id);
  return sendSuccess(res, {
    message: 'Attempts retrieved successfully',
    data,
  });
});

const createOrResumeAttempt = asyncHandler(async (req, res) => {
  if (!req.body || typeof req.body !== 'object' || Array.isArray(req.body)) {
    throw new AppError('Request body must be a JSON object', 400, {
      code: 'VALIDATION_ERROR',
    });
  }

  // Never trust a candidate ID from the request body; always use req.user._id.
  const { created, data } = await startOrResumeAttempt(req.body.examId, req.user._id);
  return sendSuccess(res, {
    statusCode: created ? 201 : 200,
    message: created ? 'Exam attempt started successfully' : 'Resumed existing exam attempt',
    data,
  });
});

const getAttempt = asyncHandler(async (req, res) => {
  const data = await getAttemptForCandidate(req.params.id, req.user._id);
  return sendSuccess(res, {
    message: data.autoSubmitted
      ? 'Attempt expired and was automatically submitted'
      : 'Attempt retrieved successfully',
    data,
  });
});

const finalizeAttempt = asyncHandler(async (req, res) => {
  const data = await submitAttempt(req.params.id, req.user._id);
  const message = data.alreadySubmitted
    ? 'Attempt was already submitted'
    : data.autoSubmitted
      ? 'Attempt expired and was automatically submitted'
      : 'Exam submitted successfully';

  return sendSuccess(res, {
    message,
    data,
  });
});

module.exports = {
  listEligibleExams,
  getEligibleExam,
  listMyAttempts,
  createOrResumeAttempt,
  getAttempt,
  finalizeAttempt,
};
