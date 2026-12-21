const mongoose = require('mongoose');
const AppError = require('../utils/AppError');
const Exam = require('../models/Exam');
const Attempt = require('../models/Attempt');
const Answer = require('../models/Answer');
const { candidateBlueprint } = require('./objectiveGrading');
const { gradeSubmittedAttempt } = require('./gradeSubmittedAttempt');

const FINALIZED_STATUSES = new Set(['submitted', 'auto_submitted', 'evaluated']);
const OBJECT_ID_REGEX = /^[a-f\d]{24}$/i;

function assertObjectId(value, label = 'id') {
  const str = typeof value === 'string' ? value.trim() : value ? String(value) : '';
  if (!OBJECT_ID_REGEX.test(str) || !mongoose.Types.ObjectId.isValid(str)) {
    throw new AppError(`Invalid ${label} identifier`, 400, { code: 'INVALID_ID' });
  }
  return str.toLowerCase();
}

function getServerNow() {
  return new Date();
}

function computeRemaining(expiresAt, now = getServerNow()) {
  if (!expiresAt) {
    return { remainingMs: null, remainingSeconds: null };
  }
  const expiresMs = new Date(expiresAt).getTime();
  const remainingMs = Math.max(0, expiresMs - now.getTime());
  return {
    remainingMs,
    remainingSeconds: Math.ceil(remainingMs / 1000),
  };
}

function isAttemptExpired(attempt, now = getServerNow()) {
  if (!attempt || attempt.status !== 'in_progress' || !attempt.expiresAt) {
    return false;
  }
  return now.getTime() >= new Date(attempt.expiresAt).getTime();
}

function computeExpiresAt(exam, startedAt) {
  const durationMs = Number(exam.durationMinutes) * 60 * 1000;
  const durationDeadline = new Date(startedAt.getTime() + durationMs);

  if (exam.scheduledEnd) {
    const scheduledEnd = new Date(exam.scheduledEnd);
    if (scheduledEnd.getTime() < durationDeadline.getTime()) {
      return scheduledEnd;
    }
  }

  return durationDeadline;
}

function isCandidateEligible(exam, candidateId) {
  if (!exam || exam.status !== 'published') return false;
  if (!Array.isArray(exam.allowedCandidates) || exam.allowedCandidates.length === 0) {
    return false;
  }
  const target = String(candidateId);
  return exam.allowedCandidates.some((id) => String(id) === target);
}

function hasUsableBlueprint(exam) {
  return (
    (typeof exam?.questionCount === 'number' && exam.questionCount > 0) ||
    (Array.isArray(exam?.gradingBlueprint) && exam.gradingBlueprint.length > 0)
  );
}

function getExamAvailability(exam, now = getServerNow()) {
  if (!exam || exam.status !== 'published') {
    return { availability: 'closed', reason: 'This exam is not currently published.' };
  }

  if (!Array.isArray(exam.gradingBlueprint) || exam.gradingBlueprint.length === 0) {
    return {
      availability: 'not_ready',
      reason: 'This exam is missing its finalized question snapshot and cannot be started yet.',
    };
  }

  if (exam.scheduledStart && now.getTime() < new Date(exam.scheduledStart).getTime()) {
    return {
      availability: 'upcoming',
      reason: 'This exam has not opened yet.',
    };
  }

  if (exam.scheduledEnd && now.getTime() >= new Date(exam.scheduledEnd).getTime()) {
    return {
      availability: 'closed',
      reason: 'The scheduled window for this exam has ended.',
    };
  }

  return { availability: 'available', reason: null };
}

function sanitizeExamSummary(exam, now = getServerNow()) {
  const { availability, reason } = getExamAvailability(exam, now);
  const questionCount = Array.isArray(exam.gradingBlueprint)
    ? exam.gradingBlueprint.length
    : Array.isArray(exam.questions)
      ? exam.questions.length
      : 0;

  return {
    id: String(exam._id),
    title: exam.title,
    description: exam.description || '',
    subject: exam.subject || 'General',
    durationMinutes: exam.durationMinutes,
    totalMarks: exam.totalMarks,
    passingMarks: exam.passingMarks ?? 0,
    questionCount,
    scheduledStart: exam.scheduledStart ? new Date(exam.scheduledStart).toISOString() : null,
    scheduledEnd: exam.scheduledEnd ? new Date(exam.scheduledEnd).toISOString() : null,
    status: exam.status,
    availability,
    unavailableReason: reason,
  };
}

function sanitizeAttempt(attempt, now = getServerNow()) {
  const active = attempt.status === 'in_progress';
  const { remainingMs, remainingSeconds } = active
    ? computeRemaining(attempt.expiresAt, now)
    : { remainingMs: 0, remainingSeconds: 0 };

  return {
    id: String(attempt._id),
    exam: String(attempt.exam),
    attemptNumber: attempt.attemptNumber,
    status: attempt.status,
    startedAt: attempt.startedAt ? new Date(attempt.startedAt).toISOString() : null,
    submittedAt: attempt.submittedAt ? new Date(attempt.submittedAt).toISOString() : null,
    expiresAt: attempt.expiresAt ? new Date(attempt.expiresAt).toISOString() : null,
    remainingMs,
    remainingSeconds,
    serverTime: now.toISOString(),
  };
}

function sanitizeAnswer(answer) {
  return {
    id: String(answer._id),
    attempt: String(answer.attempt),
    exam: String(answer.exam),
    question: String(answer.question),
    selectedOptionIndexes: Array.isArray(answer.selectedOptionIndexes)
      ? answer.selectedOptionIndexes
      : [],
    textResponse: typeof answer.textResponse === 'string' ? answer.textResponse : '',
    updatedAt: answer.updatedAt ? new Date(answer.updatedAt).toISOString() : null,
  };
}

function sanitizeQuestions(exam) {
  if (!Array.isArray(exam?.gradingBlueprint) || exam.gradingBlueprint.length === 0) {
    return [];
  }
  return candidateBlueprint(exam.gradingBlueprint)
    .map((q) => ({
      ...q,
      question: String(q.question),
      options: Array.isArray(q.options) ? q.options.map((o) => ({ text: o.text })) : [],
    }))
    .sort((a, b) => (Number(a.order) || 0) - (Number(b.order) || 0));
}

function buildExamActionState(exam, latestAttempt, now = getServerNow()) {
  const { availability, reason } = getExamAvailability(exam, now);

  if (latestAttempt) {
    if (latestAttempt.status === 'in_progress') {
      return {
        canStart: false,
        canResume: true,
        actionState: 'resume',
        unavailableReason: null,
      };
    }
    return {
      canStart: false,
      canResume: false,
      actionState: 'completed',
      unavailableReason:
        latestAttempt.status === 'auto_submitted'
          ? 'Your attempt expired and was automatically submitted.'
          : 'You have already submitted this exam.',
    };
  }

  if (availability !== 'available') {
    return {
      canStart: false,
      canResume: false,
      actionState: availability,
      unavailableReason: reason,
    };
  }

  return {
    canStart: true,
    canResume: false,
    actionState: 'start',
    unavailableReason: null,
  };
}

function isAnswerProvided(answer) {
  if (!answer) return false;
  if (Array.isArray(answer.selectedOptionIndexes) && answer.selectedOptionIndexes.length > 0) {
    return true;
  }
  if (typeof answer.textResponse === 'string' && answer.textResponse.trim().length > 0) {
    return true;
  }
  return false;
}

async function runObjectiveGradingSafely(attemptId) {
  try {
    await gradeSubmittedAttempt(String(attemptId));
    if (mongoose.connection.readyState === 1) {
      const attempt = await Attempt.findById(attemptId).lean();
      const exam = attempt
        ? await Exam.findById(attempt.exam).select('+gradingBlueprint').lean()
        : null;
      if (attempt && exam) {
        const { ensureScoreDocumentForAttempt } = require('./scoreService');
        await ensureScoreDocumentForAttempt(attempt, exam, {
          runObjectiveIfNeeded: false,
        });
      }
    }
    return { completed: true };
  } catch (error) {
    console.error(
      `Objective grading deferred for attempt ${attemptId}:`,
      error?.message || 'Unknown error'
    );
    return { completed: false };
  }
}

/**
 * Atomically transitions an in_progress attempt to submitted or auto_submitted.
 * Safe under concurrent submissions and repeated calls.
 */
async function finalizeAttemptAtomic(
  attempt,
  { candidateId, requestedStatus = 'submitted', now = getServerNow() } = {}
) {
  const ownerId = String(candidateId);
  if (String(attempt.candidate) !== ownerId) {
    throw new AppError('Forbidden: you do not have access to this attempt', 403, {
      code: 'FORBIDDEN',
    });
  }

  if (FINALIZED_STATUSES.has(attempt.status)) {
    return {
      attempt,
      alreadySubmitted: true,
      autoSubmitted: attempt.status === 'auto_submitted',
      objectiveGradingCompleted: null,
    };
  }

  const effectiveStatus =
    requestedStatus === 'auto_submitted' || isAttemptExpired(attempt, now)
      ? 'auto_submitted'
      : 'submitted';

  const updated = await Attempt.findOneAndUpdate(
    {
      _id: attempt._id,
      candidate: attempt.candidate,
      status: 'in_progress',
    },
    {
      $set: {
        status: effectiveStatus,
        submittedAt: now,
      },
    },
    { new: true }
  ).lean();

  if (!updated) {
    const reloaded = await Attempt.findById(attempt._id).lean();
    if (!reloaded) {
      throw new AppError('Attempt not found', 404, { code: 'ATTEMPT_NOT_FOUND' });
    }
    return {
      attempt: reloaded,
      alreadySubmitted: true,
      autoSubmitted: reloaded.status === 'auto_submitted',
      objectiveGradingCompleted: null,
    };
  }

  const grading = await runObjectiveGradingSafely(updated._id);

  return {
    attempt: updated,
    alreadySubmitted: false,
    autoSubmitted: updated.status === 'auto_submitted',
    objectiveGradingCompleted: grading.completed,
  };
}

/**
 * If an attempt is in_progress and past its server deadline, finalize it as auto_submitted.
 */
async function autoSubmitIfExpired(attempt, candidateId, now = getServerNow()) {
  if (!isAttemptExpired(attempt, now)) {
    return { attempt, autoSubmitted: false };
  }
  const result = await finalizeAttemptAtomic(attempt, {
    candidateId,
    requestedStatus: 'auto_submitted',
    now,
  });
  return {
    attempt: result.attempt,
    autoSubmitted: result.attempt.status === 'auto_submitted',
  };
}

async function loadOwnedAttempt(attemptId, candidateId) {
  const validAttemptId = assertObjectId(attemptId, 'attemptId');
  const attempt = await Attempt.findById(validAttemptId).lean();
  if (!attempt) {
    throw new AppError('Attempt not found', 404, { code: 'ATTEMPT_NOT_FOUND' });
  }
  if (String(attempt.candidate) !== String(candidateId)) {
    throw new AppError('Forbidden: you do not have access to this attempt', 403, {
      code: 'FORBIDDEN',
    });
  }
  return attempt;
}

async function buildAttemptPayload(attempt, exam, { now = getServerNow(), includeQuestions = true, extra = {} } = {}) {
  const answers = await Answer.find({
    attempt: attempt._id,
    exam: attempt.exam,
    candidate: attempt.candidate,
  }).lean();

  const sanitizedAnswers = answers.map(sanitizeAnswer);
  const totalQuestions = Array.isArray(exam?.gradingBlueprint)
    ? exam.gradingBlueprint.length
    : Array.isArray(exam?.questions)
      ? exam.questions.length
      : 0;
  const answeredCount = sanitizedAnswers.filter(isAnswerProvided).length;
  const isActive = attempt.status === 'in_progress';

  return {
    attempt: sanitizeAttempt(attempt, now),
    exam: sanitizeExamSummary(exam, now),
    ...(isActive && includeQuestions ? { questions: sanitizeQuestions(exam) } : {}),
    answers: isActive ? sanitizedAnswers : [],
    summary: {
      totalQuestions,
      answeredCount,
      unansweredCount: Math.max(0, totalQuestions - answeredCount),
    },
    serverTime: now.toISOString(),
    ...extra,
  };
}

async function listCandidateExams(candidateId) {
  const now = getServerNow();
  const exams = await Exam.find({
    status: 'published',
    allowedCandidates: candidateId,
  })
    .select('+gradingBlueprint')
    .sort({ scheduledStart: 1, createdAt: -1 })
    .lean();

  if (exams.length === 0) {
    return { exams: [], serverTime: now.toISOString() };
  }

  const examIds = exams.map((exam) => exam._id);
  const attempts = await Attempt.find({
    candidate: candidateId,
    exam: { $in: examIds },
  })
    .sort({ attemptNumber: -1, createdAt: -1 })
    .lean();

  const latestByExam = new Map();
  for (const attempt of attempts) {
    const key = String(attempt.exam);
    if (!latestByExam.has(key)) {
      latestByExam.set(key, attempt);
    }
  }

  const items = [];
  for (const exam of exams) {
    let latestAttempt = latestByExam.get(String(exam._id)) || null;
    if (latestAttempt && latestAttempt.status === 'in_progress') {
      const checked = await autoSubmitIfExpired(latestAttempt, candidateId, now);
      latestAttempt = checked.attempt;
    }

    const sanitizedExam = sanitizeExamSummary(exam, now);
    const actionState = buildExamActionState(exam, latestAttempt, now);

    items.push({
      ...sanitizedExam,
      ...actionState,
      latestAttempt: latestAttempt ? sanitizeAttempt(latestAttempt, now) : null,
    });
  }

  return { exams: items, serverTime: now.toISOString() };
}

async function getCandidateExamDetails(examId, candidateId) {
  const now = getServerNow();
  const validExamId = assertObjectId(examId, 'examId');

  const exam = await Exam.findById(validExamId).select('+gradingBlueprint').lean();
  if (!exam || !isCandidateEligible(exam, candidateId)) {
    throw new AppError('Exam not found or not assigned to you', 404, {
      code: 'EXAM_NOT_FOUND',
    });
  }

  let latestAttempt = await Attempt.findOne({
    exam: exam._id,
    candidate: candidateId,
  })
    .sort({ attemptNumber: -1, createdAt: -1 })
    .lean();

  if (latestAttempt && latestAttempt.status === 'in_progress') {
    const checked = await autoSubmitIfExpired(latestAttempt, candidateId, now);
    latestAttempt = checked.attempt;
  }

  const sanitizedExam = sanitizeExamSummary(exam, now);
  const actionState = buildExamActionState(exam, latestAttempt, now);

  // Include lightweight question type breakdown without exposing prompts or answer keys
  const typeCounts = {};
  for (const q of exam.gradingBlueprint || []) {
    typeCounts[q.type] = (typeCounts[q.type] || 0) + 1;
  }

  return {
    exam: {
      ...sanitizedExam,
      ...actionState,
      questionTypeCounts: typeCounts,
      hasNegativeMarking: (exam.gradingBlueprint || []).some(
        (q) => Number(q.negativeMarks) > 0
      ),
    },
    latestAttempt: latestAttempt ? sanitizeAttempt(latestAttempt, now) : null,
    serverTime: now.toISOString(),
  };
}

async function listCandidateAttempts(candidateId) {
  const now = getServerNow();
  const attempts = await Attempt.find({ candidate: candidateId })
    .sort({ startedAt: -1, createdAt: -1 })
    .lean();

  if (attempts.length === 0) {
    return { attempts: [], serverTime: now.toISOString() };
  }

  const examIds = [...new Set(attempts.map((a) => String(a.exam)))];
  const exams = await Exam.find({ _id: { $in: examIds } })
    .select('title description subject durationMinutes totalMarks passingMarks scheduledStart scheduledEnd status questions')
    .lean();
  const examMap = new Map(exams.map((e) => [String(e._id), e]));

  const items = [];
  for (const rawAttempt of attempts) {
    const checked = await autoSubmitIfExpired(rawAttempt, candidateId, now);
    const exam = examMap.get(String(checked.attempt.exam));
    items.push({
      ...sanitizeAttempt(checked.attempt, now),
      examDetails: exam
        ? {
            id: String(exam._id),
            title: exam.title,
            subject: exam.subject || 'General',
            durationMinutes: exam.durationMinutes,
            totalMarks: exam.totalMarks,
            questionCount: Array.isArray(exam.questions) ? exam.questions.length : 0,
          }
        : null,
    });
  }

  return { attempts: items, serverTime: now.toISOString() };
}

async function startOrResumeAttempt(examId, candidateId) {
  const now = getServerNow();
  const validExamId = assertObjectId(examId, 'examId');

  const exam = await Exam.findById(validExamId).select('+gradingBlueprint').lean();
  if (!exam || !isCandidateEligible(exam, candidateId)) {
    throw new AppError('Exam not found or not assigned to you', 404, {
      code: 'EXAM_NOT_FOUND',
    });
  }

  // First check for an existing attempt for this candidate & exam
  let existing = await Attempt.findOne({
    exam: exam._id,
    candidate: candidateId,
    attemptNumber: 1,
  }).lean();

  if (existing) {
    if (existing.status === 'in_progress') {
      const checked = await autoSubmitIfExpired(existing, candidateId, now);
      if (checked.autoSubmitted) {
        throw new AppError(
          'Your previous attempt has expired and was automatically submitted.',
          409,
          { code: 'ATTEMPT_EXPIRED' }
        );
      }

      const payload = await buildAttemptPayload(checked.attempt, exam, {
        now,
        includeQuestions: true,
        extra: { resumed: true },
      });
      return { created: false, data: payload };
    }

    throw new AppError('You have already submitted an attempt for this exam.', 409, {
      code: 'ATTEMPT_ALREADY_SUBMITTED',
    });
  }

  // Validate exam availability & finalized snapshot before creating a new attempt
  const { availability, reason } = getExamAvailability(exam, now);
  if (availability !== 'available') {
    const codeMap = {
      upcoming: 'EXAM_NOT_STARTED',
      closed: 'EXAM_CLOSED',
      not_ready: 'EXAM_NOT_READY',
    };
    throw new AppError(reason || 'This exam is not currently available.', 409, {
      code: codeMap[availability] || 'EXAM_UNAVAILABLE',
    });
  }

  if (!hasUsableBlueprint(exam)) {
    throw new AppError(
      'This exam is missing its finalized question snapshot and cannot be started yet.',
      409,
      { code: 'EXAM_NOT_READY' }
    );
  }

  const expiresAt = computeExpiresAt(exam, now);
  if (expiresAt.getTime() <= now.getTime()) {
    throw new AppError('The scheduled window for this exam has ended.', 409, {
      code: 'EXAM_CLOSED',
    });
  }

  let createdAttempt;
  try {
    const doc = await Attempt.create({
      exam: exam._id,
      candidate: candidateId,
      attemptNumber: 1,
      status: 'in_progress',
      startedAt: now,
      submittedAt: null,
      expiresAt,
    });
    createdAttempt = doc.toObject ? doc.toObject() : doc;
  } catch (error) {
    // Handle concurrent start requests hitting the unique { exam, candidate, attemptNumber } index
    if (error && error.code === 11000) {
      const winner = await Attempt.findOne({
        exam: exam._id,
        candidate: candidateId,
        attemptNumber: 1,
      }).lean();

      if (!winner) {
        throw error;
      }

      if (winner.status === 'in_progress') {
        const checked = await autoSubmitIfExpired(winner, candidateId, now);
        if (checked.autoSubmitted) {
          throw new AppError(
            'Your previous attempt has expired and was automatically submitted.',
            409,
            { code: 'ATTEMPT_EXPIRED' }
          );
        }
        const payload = await buildAttemptPayload(checked.attempt, exam, {
          now,
          includeQuestions: true,
          extra: { resumed: true },
        });
        return { created: false, data: payload };
      }

      throw new AppError('You have already submitted an attempt for this exam.', 409, {
        code: 'ATTEMPT_ALREADY_SUBMITTED',
      });
    }
    throw error;
  }

  const payload = await buildAttemptPayload(createdAttempt, exam, {
    now,
    includeQuestions: true,
    extra: { resumed: false },
  });
  return { created: true, data: payload };
}

async function getAttemptForCandidate(attemptId, candidateId) {
  const now = getServerNow();
  const rawAttempt = await loadOwnedAttempt(attemptId, candidateId);
  const exam = await Exam.findById(rawAttempt.exam).select('+gradingBlueprint').lean();
  if (!exam) {
    throw new AppError('Associated exam not found', 404, { code: 'EXAM_NOT_FOUND' });
  }

  const checked = await autoSubmitIfExpired(rawAttempt, candidateId, now);
  return buildAttemptPayload(checked.attempt, exam, {
    now,
    includeQuestions: checked.attempt.status === 'in_progress',
    extra: { autoSubmitted: checked.autoSubmitted },
  });
}

async function submitAttempt(attemptId, candidateId) {
  const now = getServerNow();
  const rawAttempt = await loadOwnedAttempt(attemptId, candidateId);
  const exam = await Exam.findById(rawAttempt.exam).select('+gradingBlueprint').lean();
  if (!exam) {
    throw new AppError('Associated exam not found', 404, { code: 'EXAM_NOT_FOUND' });
  }

  const result = await finalizeAttemptAtomic(rawAttempt, {
    candidateId,
    requestedStatus: 'submitted',
    now,
  });

  return buildAttemptPayload(result.attempt, exam, {
    now,
    includeQuestions: false,
    extra: {
      alreadySubmitted: result.alreadySubmitted,
      autoSubmitted: result.autoSubmitted,
      ...(result.objectiveGradingCompleted !== null && {
        objectiveGradingCompleted: result.objectiveGradingCompleted,
      }),
    },
  });
}

module.exports = {
  FINALIZED_STATUSES,
  assertObjectId,
  getServerNow,
  computeRemaining,
  isAttemptExpired,
  computeExpiresAt,
  isCandidateEligible,
  getExamAvailability,
  sanitizeExamSummary,
  sanitizeAttempt,
  sanitizeAnswer,
  sanitizeQuestions,
  isAnswerProvided,
  buildExamActionState,
  finalizeAttemptAtomic,
  autoSubmitIfExpired,
  loadOwnedAttempt,
  listCandidateExams,
  getCandidateExamDetails,
  listCandidateAttempts,
  startOrResumeAttempt,
  getAttemptForCandidate,
  submitAttempt,
};
