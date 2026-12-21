const AppError = require('../utils/AppError');
const Appeal = require('../models/Appeal');
const Score = require('../models/Score');
const Attempt = require('../models/Attempt');
const Answer = require('../models/Answer');
const Exam = require('../models/Exam');
const { round } = require('./authoringRules');
const {
  assertObjectId,
  assertStaffCanAccessExam,
  isScorePublished,
  calculateScoreTotals,
  sanitizeExamBrief,
  sanitizeUserBrief,
  fetchUserMap,
  parsePagination,
  toIdString,
} = require('./scoreService');

const APPEAL_STATUSES = ['pending', 'under_review', 'approved', 'rejected'];
const RESOLVED_APPEAL_STATUSES = new Set(['approved', 'rejected']);
const APPEAL_REASON_MIN_LENGTH = 10;
const APPEAL_REASON_MAX_LENGTH = 2000;
const RESOLUTION_NOTES_MAX_LENGTH = 2000;

function validateAppealCreationInput(rawBody = {}) {
  if (!rawBody || typeof rawBody !== 'object' || Array.isArray(rawBody)) {
    throw new AppError('Request body must be a JSON object', 400, {
      code: 'VALIDATION_ERROR',
    });
  }

  const scoreId = rawBody.scoreId ? assertObjectId(rawBody.scoreId, 'scoreId') : null;
  const attemptId = rawBody.attemptId ? assertObjectId(rawBody.attemptId, 'attemptId') : null;
  const answerId = rawBody.answerId ? assertObjectId(rawBody.answerId, 'answerId') : null;

  if (!scoreId && !attemptId) {
    throw new AppError('Either scoreId or attemptId is required', 400, {
      code: 'VALIDATION_ERROR',
    });
  }

  if (typeof rawBody.reason !== 'string') {
    throw new AppError('Appeal reason is required', 400, {
      code: 'VALIDATION_ERROR',
    });
  }
  const reason = rawBody.reason.trim();
  if (reason.length < APPEAL_REASON_MIN_LENGTH) {
    throw new AppError(
      `Appeal reason must be at least ${APPEAL_REASON_MIN_LENGTH} characters`,
      400,
      { code: 'VALIDATION_ERROR' }
    );
  }
  if (reason.length > APPEAL_REASON_MAX_LENGTH) {
    throw new AppError(
      `Appeal reason cannot exceed ${APPEAL_REASON_MAX_LENGTH} characters`,
      400,
      { code: 'VALIDATION_ERROR' }
    );
  }

  return { scoreId, attemptId, answerId, reason };
}

function validateAppealReviewInput(rawBody = {}) {
  if (!rawBody || typeof rawBody !== 'object' || Array.isArray(rawBody)) {
    throw new AppError('Request body must be a JSON object', 400, {
      code: 'VALIDATION_ERROR',
    });
  }

  const { status, resolutionNotes = '', adjustedMarks = null } = rawBody;
  if (!['under_review', 'approved', 'rejected'].includes(status)) {
    throw new AppError('Status must be under_review, approved, or rejected', 400, {
      code: 'VALIDATION_ERROR',
    });
  }

  if (typeof resolutionNotes !== 'string') {
    throw new AppError('resolutionNotes must be a string', 400, {
      code: 'VALIDATION_ERROR',
    });
  }
  const notes = resolutionNotes.trim();
  if (notes.length > RESOLUTION_NOTES_MAX_LENGTH) {
    throw new AppError(
      `Resolution notes cannot exceed ${RESOLUTION_NOTES_MAX_LENGTH} characters`,
      400,
      { code: 'VALIDATION_ERROR' }
    );
  }
  if (RESOLVED_APPEAL_STATUSES.has(status) && !notes) {
    throw new AppError('Resolution notes are required when approving or rejecting an appeal', 400, {
      code: 'VALIDATION_ERROR',
    });
  }

  let parsedAdjustedMarks = null;
  if (adjustedMarks !== null && adjustedMarks !== undefined && adjustedMarks !== '') {
    if (status !== 'approved') {
      throw new AppError('adjustedMarks can only be supplied when approving an appeal', 400, {
        code: 'VALIDATION_ERROR',
      });
    }
    if (typeof adjustedMarks !== 'number' || !Number.isFinite(adjustedMarks)) {
      throw new AppError('adjustedMarks must be a finite number', 400, {
        code: 'VALIDATION_ERROR',
      });
    }
    if (Math.abs(adjustedMarks * 100 - Math.round(adjustedMarks * 100)) > 1e-7) {
      throw new AppError('adjustedMarks allows at most two decimal places', 400, {
        code: 'VALIDATION_ERROR',
      });
    }
    parsedAdjustedMarks = round(adjustedMarks);
  }

  return { status, resolutionNotes: notes, adjustedMarks: parsedAdjustedMarks };
}

function sanitizeAppeal(appeal, { score = null, exam = null, candidate = null, reviewedBy = null, answer = null, userMap = null } = {}) {
  if (!appeal) return null;
  const history = Array.isArray(appeal.statusHistory)
    ? appeal.statusHistory.map((h) => ({
        status: h.status,
        changedAt: h.changedAt ? new Date(h.changedAt).toISOString() : null,
        changedBy: h.changedBy
          ? sanitizeUserBrief(userMap?.get(String(h.changedBy)) || { _id: h.changedBy })
          : null,
        note: h.note || '',
      }))
    : [];

  return {
    id: toIdString(appeal),
    score: toIdString(appeal.score),
    attempt: toIdString(appeal.attempt),
    answer: appeal.answer ? toIdString(appeal.answer) : null,
    candidate: toIdString(appeal.candidate),
    reason: appeal.reason,
    status: appeal.status,
    resolutionNotes: appeal.resolutionNotes || '',
    adjustedMarks: appeal.adjustedMarks ?? null,
    reviewedBy: reviewedBy
      ? sanitizeUserBrief(reviewedBy)
      : appeal.reviewedBy
        ? sanitizeUserBrief(userMap?.get(String(appeal.reviewedBy)) || { _id: appeal.reviewedBy })
        : null,
    reviewedAt: appeal.reviewedAt ? new Date(appeal.reviewedAt).toISOString() : null,
    statusHistory: history,
    createdAt: appeal.createdAt ? new Date(appeal.createdAt).toISOString() : null,
    updatedAt: appeal.updatedAt ? new Date(appeal.updatedAt).toISOString() : null,
    ...(exam ? { examDetails: sanitizeExamBrief(exam) } : {}),
    ...(candidate ? { candidateDetails: sanitizeUserBrief(candidate) } : {}),
    ...(score
      ? {
          scoreDetails: {
            id: toIdString(score),
            obtainedMarks: score.obtainedMarks ?? 0,
            totalMarks: score.totalMarks ?? 0,
            percentage: score.percentage ?? 0,
            passed: Boolean(score.passed),
            status: score.status,
          },
        }
      : {}),
    ...(answer
      ? {
          answerDetails: {
            id: toIdString(answer),
            questionId: toIdString(answer.question),
            marksAwarded: answer.marksAwarded ?? 0,
            textResponse: answer.textResponse || '',
          },
        }
      : {}),
  };
}

/**
 * Candidate submits an appeal for their own published result/attempt.
 */
async function createAppeal(body, candidateUser) {
  const candidateId = candidateUser._id || candidateUser.id;
  const { scoreId, attemptId, answerId, reason } = validateAppealCreationInput(body);

  let score = null;
  if (scoreId) {
    score = await Score.findById(scoreId).lean();
  } else if (attemptId) {
    score = await Score.findOne({ attempt: attemptId }).lean();
  }

  if (!score) {
    throw new AppError('Published score not found for this appeal', 404, {
      code: 'SCORE_NOT_FOUND',
    });
  }

  if (toIdString(score.candidate) !== toIdString(candidateId)) {
    throw new AppError('Forbidden: you can only appeal your own results', 403, {
      code: 'FORBIDDEN',
    });
  }

  if (attemptId && toIdString(score.attempt) !== attemptId) {
    throw new AppError('Score does not match the specified attempt', 400, {
      code: 'VALIDATION_ERROR',
    });
  }

  if (!isScorePublished(score)) {
    throw new AppError('Appeals can only be submitted after results are published', 409, {
      code: 'RESULT_NOT_PUBLISHED',
    });
  }

  let answer = null;
  if (answerId) {
    answer = await Answer.findById(answerId).lean();
    if (
      !answer ||
      toIdString(answer.attempt) !== toIdString(score.attempt) ||
      toIdString(answer.candidate) !== toIdString(candidateId)
    ) {
      throw new AppError('Selected answer does not belong to this attempt', 400, {
        code: 'INVALID_ANSWER',
      });
    }
  }

  const duplicate = await Appeal.findOne({
    score: score._id,
    answer: answer ? answer._id : null,
    status: { $in: ['pending', 'under_review'] },
  }).lean();

  if (duplicate) {
    throw new AppError('An active appeal already exists for this result', 409, {
      code: 'DUPLICATE_APPEAL',
    });
  }

  const now = new Date();
  const created = await Appeal.create({
    score: score._id,
    attempt: score.attempt,
    answer: answer ? answer._id : null,
    candidate: candidateId,
    reason,
    status: 'pending',
    statusHistory: [
      {
        status: 'pending',
        changedBy: candidateId,
        changedAt: now,
        note: 'Appeal submitted by candidate.',
      },
    ],
  });

  const exam = await Exam.findById(score.exam).select('title subject totalMarks passingMarks').lean();
  const appealObj = created.toObject ? created.toObject() : created;

  return {
    appeal: sanitizeAppeal(appealObj, {
      score,
      exam,
      candidate: candidateUser,
      answer,
    }),
  };
}

/**
 * Candidate views only their own appeals.
 */
async function listCandidateAppeals(candidateId) {
  const appeals = await Appeal.find({ candidate: candidateId })
    .sort({ createdAt: -1 })
    .lean();

  if (!appeals.length) {
    return { appeals: [] };
  }

  const scoreIds = [...new Set(appeals.map((a) => String(a.score)))];
  const answerIds = [...new Set(appeals.map((a) => a.answer).filter(Boolean).map(String))];
  const scores = await Score.find({ _id: { $in: scoreIds } }).lean();
  const scoreMap = new Map(scores.map((s) => [String(s._id), s]));
  const examIds = [...new Set(scores.map((s) => String(s.exam)))];

  const [exams, answers, userMap] = await Promise.all([
    Exam.find({ _id: { $in: examIds } }).select('title subject totalMarks passingMarks').lean(),
    answerIds.length ? Answer.find({ _id: { $in: answerIds } }).lean() : Promise.resolve([]),
    fetchUserMap([
      ...appeals.map((a) => a.reviewedBy),
      ...appeals.flatMap((a) => (a.statusHistory || []).map((h) => h.changedBy)),
    ]),
  ]);

  const examMap = new Map(exams.map((e) => [String(e._id), e]));
  const answerMap = new Map(answers.map((a) => [String(a._id), a]));

  return {
    appeals: appeals.map((a) => {
      const score = scoreMap.get(String(a.score)) || null;
      return sanitizeAppeal(a, {
        score,
        exam: score ? examMap.get(String(score.exam)) || null : null,
        answer: a.answer ? answerMap.get(String(a.answer)) || null : null,
        userMap,
      });
    }),
  };
}

/**
 * Examiner (owned exams) / Admin (all exams) lists appeals.
 */
async function listStaffAppeals(user, query = {}) {
  const { page, limit, skip } = parsePagination(query);
  const statusFilter = typeof query.status === 'string' ? query.status.trim() : '';
  const examIdFilter = query.examId ? assertObjectId(query.examId, 'examId') : null;

  if (statusFilter && !APPEAL_STATUSES.includes(statusFilter)) {
    throw new AppError('Invalid appeal status filter', 400, { code: 'VALIDATION_ERROR' });
  }

  const examQuery = user.role === 'admin' ? {} : { createdBy: user._id || user.id };
  if (examIdFilter) examQuery._id = examIdFilter;
  const exams = await Exam.find(examQuery).select('title subject totalMarks passingMarks').lean();

  if (!exams.length) {
    return {
      appeals: [],
      stats: { total: 0, pending: 0, under_review: 0, approved: 0, rejected: 0 },
      pagination: { page, limit, total: 0, hasNext: false },
    };
  }

  const examMap = new Map(exams.map((e) => [String(e._id), e]));
  const scores = await Score.find({ exam: { $in: exams.map((e) => e._id) } }).lean();
  const scoreMap = new Map(scores.map((s) => [String(s._id), s]));

  if (!scores.length) {
    return {
      appeals: [],
      stats: { total: 0, pending: 0, under_review: 0, approved: 0, rejected: 0 },
      pagination: { page, limit, total: 0, hasNext: false },
    };
  }

  const allAppeals = await Appeal.find({ score: { $in: scores.map((s) => s._id) } })
    .sort({ createdAt: -1 })
    .lean();

  const stats = {
    total: allAppeals.length,
    pending: allAppeals.filter((a) => a.status === 'pending').length,
    under_review: allAppeals.filter((a) => a.status === 'under_review').length,
    approved: allAppeals.filter((a) => a.status === 'approved').length,
    rejected: allAppeals.filter((a) => a.status === 'rejected').length,
  };

  const filtered = statusFilter ? allAppeals.filter((a) => a.status === statusFilter) : allAppeals;
  const pageItems = filtered.slice(skip, skip + limit);

  const answerIds = [...new Set(pageItems.map((a) => a.answer).filter(Boolean).map(String))];
  const [answers, userMap] = await Promise.all([
    answerIds.length ? Answer.find({ _id: { $in: answerIds } }).lean() : Promise.resolve([]),
    fetchUserMap([
      ...pageItems.map((a) => a.candidate),
      ...pageItems.map((a) => a.reviewedBy),
      ...pageItems.flatMap((a) => (a.statusHistory || []).map((h) => h.changedBy)),
    ]),
  ]);
  const answerMap = new Map(answers.map((a) => [String(a._id), a]));

  return {
    appeals: pageItems.map((a) => {
      const score = scoreMap.get(String(a.score)) || null;
      return sanitizeAppeal(a, {
        score,
        exam: score ? examMap.get(String(score.exam)) || null : null,
        candidate: userMap.get(String(a.candidate)) || null,
        answer: a.answer ? answerMap.get(String(a.answer)) || null : null,
        userMap,
      });
    }),
    stats,
    pagination: { page, limit, total: filtered.length, hasNext: skip + limit < filtered.length },
  };
}

/**
 * Single appeal detail with role & ownership checks.
 */
async function getAppealById(appealId, user) {
  const validId = assertObjectId(appealId, 'appealId');
  const appeal = await Appeal.findById(validId).lean();
  if (!appeal) {
    throw new AppError('Appeal not found', 404, { code: 'APPEAL_NOT_FOUND' });
  }

  const score = await Score.findById(appeal.score).lean();
  const exam = score ? await Exam.findById(score.exam).select('title subject totalMarks passingMarks createdBy').lean() : null;

  if (user.role === 'candidate') {
    if (toIdString(appeal.candidate) !== toIdString(user._id || user.id)) {
      throw new AppError('Forbidden: you can only view your own appeals', 403, {
        code: 'FORBIDDEN',
      });
    }
  } else {
    assertStaffCanAccessExam(exam, user);
  }

  const [answer, userMap] = await Promise.all([
    appeal.answer ? Answer.findById(appeal.answer).lean() : Promise.resolve(null),
    fetchUserMap([
      appeal.candidate,
      appeal.reviewedBy,
      ...(appeal.statusHistory || []).map((h) => h.changedBy),
    ]),
  ]);

  return {
    appeal: sanitizeAppeal(appeal, {
      score,
      exam,
      candidate: userMap.get(String(appeal.candidate)) || null,
      answer,
      userMap,
    }),
  };
}

/**
 * Examiner (exam owner) or Admin reviews and resolves an appeal.
 */
async function reviewAppeal(appealId, body, user) {
  const validId = assertObjectId(appealId, 'appealId');
  const appeal = await Appeal.findById(validId).lean();
  if (!appeal) {
    throw new AppError('Appeal not found', 404, { code: 'APPEAL_NOT_FOUND' });
  }

  const score = await Score.findById(appeal.score).lean();
  if (!score) {
    throw new AppError('Associated score not found', 404, { code: 'SCORE_NOT_FOUND' });
  }

  const exam = await Exam.findById(score.exam).select('+gradingBlueprint').lean();
  assertStaffCanAccessExam(exam, user);

  if (RESOLVED_APPEAL_STATUSES.has(appeal.status)) {
    throw new AppError(`This appeal has already been ${appeal.status} and cannot be modified.`, 409, {
      code: 'APPEAL_ALREADY_RESOLVED',
    });
  }

  const { status, resolutionNotes, adjustedMarks } = validateAppealReviewInput(body);
  const now = new Date();
  const reviewerId = user._id || user.id;

  // Validate adjustedMarks target & bounds before locking the appeal.
  let targetAnswer = null;
  if (status === 'approved' && adjustedMarks !== null) {
    if (appeal.answer) {
      targetAnswer = await Answer.findById(appeal.answer).lean();
      if (!targetAnswer) {
        throw new AppError('Referenced answer not found', 404, { code: 'ANSWER_NOT_FOUND' });
      }
      const blueprintQ = (exam.gradingBlueprint || []).find(
        (q) => String(q.question) === String(targetAnswer.question)
      );
      if (!blueprintQ) {
        throw new AppError('Question missing from exam grading snapshot', 409, {
          code: 'EXAM_NOT_READY',
        });
      }
      const minAllowed = blueprintQ.type === 'descriptive' ? 0 : -(Number(blueprintQ.negativeMarks) || 0);
      const maxAllowed = Number(blueprintQ.marks) || 0;
      if (adjustedMarks < minAllowed || adjustedMarks > maxAllowed) {
        throw new AppError(
          `adjustedMarks must be between ${minAllowed} and ${maxAllowed} for this question`,
          400,
          { code: 'MARKS_OUT_OF_RANGE' }
        );
      }
    } else if (adjustedMarks < 0 || adjustedMarks > score.totalMarks) {
      throw new AppError(
        `adjustedMarks must be between 0 and ${score.totalMarks}`,
        400,
        { code: 'MARKS_OUT_OF_RANGE' }
      );
    }
  }

  // Atomically lock/transition the appeal before mutating Answer/Score to prevent concurrent overwrites.
  const updatedAppeal = await Appeal.findOneAndUpdate(
    { _id: appeal._id, status: { $in: ['pending', 'under_review'] } },
    {
      $set: {
        status,
        reviewedBy: reviewerId,
        reviewedAt: now,
        resolutionNotes,
        ...(adjustedMarks !== null ? { adjustedMarks } : {}),
      },
      $push: {
        statusHistory: {
          status,
          changedBy: reviewerId,
          changedAt: now,
          note: resolutionNotes || `Appeal moved to ${status}.`,
        },
      },
    },
    { new: true, runValidators: true }
  ).lean();

  if (!updatedAppeal) {
    throw new AppError('Appeal was resolved concurrently. Please refresh.', 409, {
      code: 'APPEAL_ALREADY_RESOLVED',
    });
  }

  let updatedScore = score;
  if (status === 'approved' && adjustedMarks !== null) {
    try {
      if (targetAnswer) {
        const appendedFeedback = targetAnswer.feedback
          ? `${targetAnswer.feedback}\n[Appeal Resolution] ${resolutionNotes}`
          : `[Appeal Resolution] ${resolutionNotes}`;

        await Answer.findByIdAndUpdate(targetAnswer._id, {
          $set: {
            marksAwarded: adjustedMarks,
            feedback: appendedFeedback.slice(0, 2000),
            reviewStatus: 'reviewed',
            evaluatedBy: reviewerId,
            evaluatedAt: now,
          },
        });

        const allAnswers = await Answer.find({
          attempt: score.attempt,
          exam: score.exam,
          candidate: score.candidate,
        }).lean();
        const totals = calculateScoreTotals(exam.gradingBlueprint || [], allAnswers, exam.passingMarks);

        updatedScore = await Score.findByIdAndUpdate(
          score._id,
          {
            $set: {
              objectiveMarks: totals.objectiveMarks,
              descriptiveMarks: totals.descriptiveMarks,
              obtainedMarks: totals.obtainedMarks,
              percentage: totals.percentage,
              passed: totals.passed,
              gradedBy: reviewerId,
              evaluatedAt: now,
            },
          },
          { new: true, runValidators: true }
        ).lean();
      } else {
        const rawPct = score.totalMarks > 0 ? (adjustedMarks / score.totalMarks) * 100 : 0;
        const percentage = Math.max(0, Math.min(100, round(rawPct)));
        const passed = adjustedMarks >= (Number(exam.passingMarks) || 0);
        const reconciledDescriptiveMarks = round(
          adjustedMarks - (Number(score.objectiveMarks) || 0)
        );

        updatedScore = await Score.findByIdAndUpdate(
          score._id,
          {
            $set: {
              descriptiveMarks: reconciledDescriptiveMarks,
              obtainedMarks: adjustedMarks,
              percentage,
              passed,
              gradedBy: reviewerId,
              evaluatedAt: now,
              remarks: score.remarks
                ? `${score.remarks}\n[Appeal Resolution] ${resolutionNotes}`.slice(0, 2000)
                : `[Appeal Resolution] ${resolutionNotes}`.slice(0, 2000),
            },
          },
          { new: true, runValidators: true }
        ).lean();
      }
    } catch (err) {
      // Best-effort rollback of appeal status if score/answer update fails.
      await Appeal.findByIdAndUpdate(appeal._id, {
        $set: {
          status: appeal.status,
          reviewedBy: appeal.reviewedBy || null,
          reviewedAt: appeal.reviewedAt || null,
          resolutionNotes: appeal.resolutionNotes || '',
          adjustedMarks: appeal.adjustedMarks ?? null,
          statusHistory: appeal.statusHistory || [],
        },
      });
      throw err;
    }
  }

  const userMap = await fetchUserMap([
    updatedAppeal.candidate,
    updatedAppeal.reviewedBy,
    ...(updatedAppeal.statusHistory || []).map((h) => h.changedBy),
  ]);

  return {
    appeal: sanitizeAppeal(updatedAppeal, {
      score: updatedScore,
      exam,
      candidate: userMap.get(String(updatedAppeal.candidate)) || null,
      reviewedBy: user,
      userMap,
    }),
  };
}

module.exports = {
  APPEAL_STATUSES,
  APPEAL_REASON_MIN_LENGTH,
  APPEAL_REASON_MAX_LENGTH,
  validateAppealCreationInput,
  validateAppealReviewInput,
  sanitizeAppeal,
  createAppeal,
  listCandidateAppeals,
  listStaffAppeals,
  getAppealById,
  reviewAppeal,
};
