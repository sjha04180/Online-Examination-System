const AppError = require('../utils/AppError');
const Attempt = require('../models/Attempt');
const Answer = require('../models/Answer');
const Exam = require('../models/Exam');
const {
  assertObjectId,
  getServerNow,
  computeRemaining,
  sanitizeAnswer,
  autoSubmitIfExpired,
  loadOwnedAttempt,
} = require('./attemptService');

const SHORT_ANSWER_MAX_LENGTH = 1000;
const DESCRIPTIVE_MAX_LENGTH = 10000;

/**
 * Validates and normalizes a candidate answer payload against the
 * server-side grading blueprint question definition.
 */
function validateAnswerPayload(blueprintQuestion, rawBody = {}) {
  if (!blueprintQuestion) {
    throw new AppError('Question does not belong to this exam', 400, {
      code: 'INVALID_QUESTION',
    });
  }

  if (!rawBody || typeof rawBody !== 'object' || Array.isArray(rawBody)) {
    throw new AppError('Request body must be a JSON object', 400, {
      code: 'VALIDATION_ERROR',
    });
  }

  const { type } = blueprintQuestion;
  const optionCount = Array.isArray(blueprintQuestion.options)
    ? blueprintQuestion.options.length
    : 0;

  if (type === 'mcq' || type === 'true_false') {
    const rawSelections = rawBody.selectedOptionIndexes ?? [];
    if (!Array.isArray(rawSelections)) {
      throw new AppError('selectedOptionIndexes must be an array of integers', 400, {
        code: 'VALIDATION_ERROR',
      });
    }

    if (type === 'true_false' && rawSelections.length > 1) {
      throw new AppError('True/False questions accept at most one selected option', 400, {
        code: 'VALIDATION_ERROR',
      });
    }

    const seen = new Set();
    const normalizedSelections = [];
    for (const value of rawSelections) {
      if (
        typeof value !== 'number' ||
        !Number.isInteger(value) ||
        value < 0 ||
        value >= optionCount
      ) {
        throw new AppError('Selected option index is out of range', 400, {
          code: 'VALIDATION_ERROR',
        });
      }
      if (seen.has(value)) {
        throw new AppError('Duplicate option indexes are not allowed', 400, {
          code: 'VALIDATION_ERROR',
        });
      }
      seen.add(value);
      normalizedSelections.push(value);
    }

    normalizedSelections.sort((a, b) => a - b);

    return {
      selectedOptionIndexes: normalizedSelections,
      textResponse: '',
    };
  }

  if (type === 'short_answer' || type === 'descriptive') {
    const rawText = rawBody.textResponse ?? '';
    if (typeof rawText !== 'string') {
      throw new AppError('textResponse must be a string', 400, {
        code: 'VALIDATION_ERROR',
      });
    }

    const maxLength =
      type === 'short_answer' ? SHORT_ANSWER_MAX_LENGTH : DESCRIPTIVE_MAX_LENGTH;
    const trimmed = rawText.trim();
    if (trimmed.length > maxLength) {
      throw new AppError(`Answer cannot exceed ${maxLength} characters`, 400, {
        code: 'VALIDATION_ERROR',
      });
    }

    return {
      selectedOptionIndexes: [],
      textResponse: trimmed,
    };
  }

  throw new AppError('Unsupported question type', 400, { code: 'INVALID_QUESTION_TYPE' });
}

async function saveCandidateAnswer(payload, candidateId) {
  const now = getServerNow();
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    throw new AppError('Request body must be a JSON object', 400, {
      code: 'VALIDATION_ERROR',
    });
  }

  const attemptId = assertObjectId(payload.attemptId, 'attemptId');
  const questionId = assertObjectId(payload.questionId, 'questionId');

  const attempt = await loadOwnedAttempt(attemptId, candidateId);

  if (attempt.status !== 'in_progress') {
    throw new AppError('This attempt has already been submitted and cannot be edited.', 409, {
      code: 'ATTEMPT_NOT_EDITABLE',
    });
  }

  const checked = await autoSubmitIfExpired(attempt, candidateId, now);
  if (checked.autoSubmitted) {
    throw new AppError('Time has expired. This attempt was automatically submitted.', 409, {
      code: 'ATTEMPT_EXPIRED',
    });
  }

  const exam = await Exam.findById(attempt.exam).select('+gradingBlueprint').lean();
  if (!exam || !Array.isArray(exam.gradingBlueprint) || exam.gradingBlueprint.length === 0) {
    throw new AppError('Exam question blueprint is unavailable', 409, {
      code: 'EXAM_NOT_READY',
    });
  }

  const blueprintQuestion = exam.gradingBlueprint.find(
    (q) => String(q.question) === questionId
  );
  const normalized = validateAnswerPayload(blueprintQuestion, payload);

  // Re-verify attempt is still editable and unexpired immediately before writing
  const writeNow = getServerNow();
  const stillActive = await Attempt.findOne({
    _id: attempt._id,
    candidate: attempt.candidate,
    status: 'in_progress',
    $or: [{ expiresAt: null }, { expiresAt: { $gt: writeNow } }],
  })
    .select('_id expiresAt')
    .lean();

  if (!stillActive) {
    const latest = await Attempt.findById(attempt._id).lean();
    if (latest && latest.status === 'in_progress') {
      await autoSubmitIfExpired(latest, candidateId, writeNow);
      throw new AppError('Time has expired. This attempt was automatically submitted.', 409, {
        code: 'ATTEMPT_EXPIRED',
      });
    }
    throw new AppError('This attempt has already been submitted and cannot be edited.', 409, {
      code: 'ATTEMPT_NOT_EDITABLE',
    });
  }

  const filter = { attempt: attempt._id, question: questionId };
  let saved;
  try {
    saved = await Answer.findOneAndUpdate(
      filter,
      {
        $set: {
          selectedOptionIndexes: normalized.selectedOptionIndexes,
          textResponse: normalized.textResponse,
        },
        $setOnInsert: {
          attempt: attempt._id,
          exam: attempt.exam,
          question: questionId,
          candidate: attempt.candidate,
          isCorrect: null,
          marksAwarded: 0,
          evaluatedBy: null,
          evaluatedAt: null,
        },
      },
      { new: true, upsert: true, runValidators: true }
    ).lean();
  } catch (error) {
    // Handle concurrent initial upsert race on unique { attempt, question } index
    if (error && error.code === 11000) {
      saved = await Answer.findOneAndUpdate(
        { ...filter, candidate: attempt.candidate },
        {
          $set: {
            selectedOptionIndexes: normalized.selectedOptionIndexes,
            textResponse: normalized.textResponse,
          },
        },
        { new: true, runValidators: true }
      ).lean();
    } else {
      throw error;
    }
  }

  const responseNow = getServerNow();
  const { remainingMs, remainingSeconds } = computeRemaining(stillActive.expiresAt, responseNow);

  return {
    answer: sanitizeAnswer(saved),
    expiresAt: stillActive.expiresAt ? new Date(stillActive.expiresAt).toISOString() : null,
    remainingMs,
    remainingSeconds,
    serverTime: responseNow.toISOString(),
  };
}

async function listAnswersForAttempt(attemptId, candidateId) {
  const now = getServerNow();
  const validAttemptId = assertObjectId(attemptId, 'attemptId');
  const attempt = await loadOwnedAttempt(validAttemptId, candidateId);
  const checked = await autoSubmitIfExpired(attempt, candidateId, now);

  if (checked.attempt.status !== 'in_progress') {
    throw new AppError('Answers are locked after submission.', 409, {
      code: 'ATTEMPT_NOT_EDITABLE',
    });
  }

  const answers = await Answer.find({
    attempt: attempt._id,
    exam: attempt.exam,
    candidate: attempt.candidate,
  }).lean();

  return {
    answers: answers.map(sanitizeAnswer),
    serverTime: now.toISOString(),
  };
}

module.exports = {
  SHORT_ANSWER_MAX_LENGTH,
  DESCRIPTIVE_MAX_LENGTH,
  validateAnswerPayload,
  saveCandidateAnswer,
  listAnswersForAttempt,
};
