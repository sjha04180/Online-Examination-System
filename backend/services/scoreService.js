const mongoose = require('mongoose');
const AppError = require('../utils/AppError');
const Exam = require('../models/Exam');
const Attempt = require('../models/Attempt');
const Answer = require('../models/Answer');
const Score = require('../models/Score');
const User = require('../models/User');
const { round } = require('./authoringRules');
const { gradeSubmittedAttempt } = require('./gradeSubmittedAttempt');

const FINALIZED_ATTEMPT_STATUSES = ['submitted', 'auto_submitted', 'evaluated'];
const SCORE_STATUSES = ['pending_review', 'ready_to_publish', 'published'];
const OBJECT_ID_REGEX = /^[a-f\d]{24}$/i;
const FEEDBACK_MAX_LENGTH = 2000;
const REMARKS_MAX_LENGTH = 2000;

function assertObjectId(value, label = 'id') {
  const str = typeof value === 'string' ? value.trim() : value ? String(value) : '';
  if (!OBJECT_ID_REGEX.test(str) || !mongoose.Types.ObjectId.isValid(str)) {
    throw new AppError(`Invalid ${label} identifier`, 400, { code: 'INVALID_ID' });
  }
  return str.toLowerCase();
}

function toIdString(value) {
  if (!value) return null;
  if (typeof value === 'object' && value._id) return String(value._id);
  return String(value);
}

function assertStaffCanAccessExam(exam, user) {
  if (!exam) {
    throw new AppError('Exam not found', 404, { code: 'EXAM_NOT_FOUND' });
  }
  if (!user || !['admin', 'examiner'].includes(user.role)) {
    throw new AppError('Forbidden: examiner or admin access required', 403, {
      code: 'FORBIDDEN',
    });
  }
  if (user.role !== 'admin' && toIdString(exam.createdBy) !== toIdString(user._id || user.id)) {
    throw new AppError('Forbidden: you do not own this exam', 403, {
      code: 'FORBIDDEN',
    });
  }
}

function isScorePublished(score) {
  if (!score) return false;
  return score.status === 'published' || Boolean(score.publishedAt);
}

function isDescriptiveAnswerReviewed(answer) {
  if (!answer) return false;
  return answer.reviewStatus === 'reviewed' || Boolean(answer.evaluatedBy);
}

function validateReviewInput(rawBody = {}, maxMarks) {
  if (!rawBody || typeof rawBody !== 'object' || Array.isArray(rawBody)) {
    throw new AppError('Request body must be a JSON object', 400, {
      code: 'VALIDATION_ERROR',
    });
  }

  const { marksAwarded, feedback = '', confirmOverride = false, expectedUpdatedAt = null } = rawBody;

  if (typeof marksAwarded !== 'number' || !Number.isFinite(marksAwarded)) {
    throw new AppError('marksAwarded must be a valid finite number', 400, {
      code: 'VALIDATION_ERROR',
    });
  }
  if (marksAwarded < 0) {
    throw new AppError('Marks cannot be negative', 400, {
      code: 'MARKS_OUT_OF_RANGE',
    });
  }
  if (marksAwarded > maxMarks) {
    throw new AppError(`Marks cannot exceed maximum marks (${maxMarks})`, 400, {
      code: 'MARKS_OUT_OF_RANGE',
    });
  }
  if (Math.abs(marksAwarded * 100 - Math.round(marksAwarded * 100)) > 1e-7) {
    throw new AppError('Marks allow at most two decimal places', 400, {
      code: 'VALIDATION_ERROR',
    });
  }

  if (typeof feedback !== 'string') {
    throw new AppError('feedback must be a string', 400, {
      code: 'VALIDATION_ERROR',
    });
  }
  const trimmedFeedback = feedback.trim();
  if (trimmedFeedback.length > FEEDBACK_MAX_LENGTH) {
    throw new AppError(`Feedback cannot exceed ${FEEDBACK_MAX_LENGTH} characters`, 400, {
      code: 'VALIDATION_ERROR',
    });
  }

  if (typeof confirmOverride !== 'boolean') {
    throw new AppError('confirmOverride must be a boolean', 400, {
      code: 'VALIDATION_ERROR',
    });
  }

  let parsedExpectedUpdatedAt = null;
  if (expectedUpdatedAt !== null && expectedUpdatedAt !== undefined && expectedUpdatedAt !== '') {
    const dt = new Date(expectedUpdatedAt);
    if (Number.isNaN(dt.getTime())) {
      throw new AppError('expectedUpdatedAt must be a valid ISO timestamp', 400, {
        code: 'VALIDATION_ERROR',
      });
    }
    parsedExpectedUpdatedAt = dt;
  }

  return {
    marksAwarded: round(marksAwarded),
    feedback: trimmedFeedback,
    confirmOverride,
    expectedUpdatedAt: parsedExpectedUpdatedAt,
  };
}

function validateRemarks(rawRemarks) {
  if (rawRemarks === undefined || rawRemarks === null) return '';
  if (typeof rawRemarks !== 'string') {
    throw new AppError('remarks must be a string', 400, { code: 'VALIDATION_ERROR' });
  }
  const trimmed = rawRemarks.trim();
  if (trimmed.length > REMARKS_MAX_LENGTH) {
    throw new AppError(`Remarks cannot exceed ${REMARKS_MAX_LENGTH} characters`, 400, {
      code: 'VALIDATION_ERROR',
    });
  }
  return trimmed;
}

/**
 * Pure score aggregation helper from a blueprint snapshot and saved answers.
 */
function calculateScoreTotals(blueprint = [], answers = [], passingMarks = 0) {
  const answerMap = new Map(answers.map((a) => [String(a.question), a]));
  let totalMarks = 0;
  let objectiveMarks = 0;
  let descriptiveMarks = 0;
  let manualPendingCount = 0;
  let descriptiveTotalCount = 0;
  let objectivePendingCount = 0;

  for (const q of blueprint) {
    const qMax = Number(q.marks) || 0;
    totalMarks += qMax;
    const ans = answerMap.get(String(q.question));

    if (q.type === 'descriptive') {
      descriptiveTotalCount += 1;
      if (isDescriptiveAnswerReviewed(ans)) {
        descriptiveMarks += Number(ans.marksAwarded) || 0;
      } else {
        manualPendingCount += 1;
      }
    } else {
      if (ans && ans.evaluatedAt) {
        objectiveMarks += Number(ans.marksAwarded) || 0;
      } else if (ans) {
        objectivePendingCount += 1;
      }
    }
  }

  totalMarks = round(totalMarks);
  objectiveMarks = round(objectiveMarks);
  descriptiveMarks = round(descriptiveMarks);
  const obtainedMarks = round(objectiveMarks + descriptiveMarks);
  const rawPct = totalMarks > 0 ? (obtainedMarks / totalMarks) * 100 : 0;
  const percentage = Math.max(0, Math.min(100, round(rawPct)));
  const passed = obtainedMarks >= (Number(passingMarks) || 0);

  return {
    totalMarks,
    objectiveMarks,
    descriptiveMarks,
    obtainedMarks,
    percentage,
    passed,
    manualPendingCount,
    descriptiveTotalCount,
    objectivePendingCount,
  };
}

function getBlueprintSorted(exam) {
  const raw = Array.isArray(exam?.gradingBlueprint) ? exam.gradingBlueprint : [];
  return [...raw].sort((a, b) => (Number(a.order) || 0) - (Number(b.order) || 0));
}

function parsePagination(query = {}, defaultLimit = 20, maxLimit = 100) {
  const pageRaw = query.page ?? '1';
  const limitRaw = query.limit ?? String(defaultLimit);
  if (typeof pageRaw !== 'string' || !/^[1-9]\d{0,4}$/.test(pageRaw)) {
    throw new AppError('Invalid page parameter', 400, { code: 'VALIDATION_ERROR' });
  }
  if (typeof limitRaw !== 'string' || !/^[1-9]\d{0,2}$/.test(limitRaw)) {
    throw new AppError('Invalid limit parameter', 400, { code: 'VALIDATION_ERROR' });
  }
  const page = Number(pageRaw);
  const limit = Math.min(Number(limitRaw), maxLimit);
  return { page, limit, skip: (page - 1) * limit };
}

function sanitizeUserBrief(user) {
  if (!user) return null;
  if (typeof user === 'string' || user instanceof mongoose.Types.ObjectId) {
    return { id: String(user) };
  }
  return {
    id: toIdString(user),
    name: user.name || '',
    email: user.email || '',
    role: user.role || undefined,
  };
}

function sanitizeExamBrief(exam) {
  if (!exam) return null;
  return {
    id: toIdString(exam),
    title: exam.title || '',
    subject: exam.subject || 'General',
    totalMarks: exam.totalMarks ?? 0,
    passingMarks: exam.passingMarks ?? 0,
    durationMinutes: exam.durationMinutes ?? null,
    status: exam.status || null,
  };
}

function sanitizeScoreSummary(score, { exam = null, candidate = null, attempt = null, gradedBy = null, publishedBy = null } = {}) {
  if (!score) return null;
  const effectiveStatus = isScorePublished(score)
    ? 'published'
    : score.status || (score.manualPendingCount === 0 ? 'ready_to_publish' : 'pending_review');

  return {
    id: toIdString(score),
    attempt: toIdString(score.attempt),
    exam: toIdString(score.exam),
    candidate: toIdString(score.candidate),
    totalMarks: score.totalMarks ?? 0,
    objectiveMarks: score.objectiveMarks ?? 0,
    descriptiveMarks: score.descriptiveMarks ?? 0,
    obtainedMarks: score.obtainedMarks ?? 0,
    percentage: score.percentage ?? 0,
    passed: Boolean(score.passed),
    status: effectiveStatus,
    manualPendingCount: score.manualPendingCount ?? 0,
    remarks: score.remarks || '',
    gradedBy: gradedBy ? sanitizeUserBrief(gradedBy) : (score.gradedBy ? sanitizeUserBrief(score.gradedBy) : null),
    publishedBy: publishedBy ? sanitizeUserBrief(publishedBy) : (score.publishedBy ? sanitizeUserBrief(score.publishedBy) : null),
    evaluatedAt: score.evaluatedAt ? new Date(score.evaluatedAt).toISOString() : null,
    publishedAt: score.publishedAt ? new Date(score.publishedAt).toISOString() : null,
    createdAt: score.createdAt ? new Date(score.createdAt).toISOString() : null,
    updatedAt: score.updatedAt ? new Date(score.updatedAt).toISOString() : null,
    ...(exam ? { examDetails: sanitizeExamBrief(exam) } : {}),
    ...(candidate ? { candidateDetails: sanitizeUserBrief(candidate) } : {}),
    ...(attempt
      ? {
          attemptDetails: {
            id: toIdString(attempt),
            status: attempt.status,
            startedAt: attempt.startedAt ? new Date(attempt.startedAt).toISOString() : null,
            submittedAt: attempt.submittedAt ? new Date(attempt.submittedAt).toISOString() : null,
          },
        }
      : {}),
  };
}

function buildQuestionBreakdown(blueprint, answers, userMap, { forCandidate = false } = {}) {
  const answerMap = new Map(answers.map((a) => [String(a.question), a]));
  return blueprint.map((q) => {
    const qId = String(q.question);
    const ans = answerMap.get(qId) || null;
    const isDescriptive = q.type === 'descriptive';
    const reviewed = isDescriptive ? isDescriptiveAnswerReviewed(ans) : Boolean(ans?.evaluatedAt);
    const evaluator = ans?.evaluatedBy ? userMap.get(String(ans.evaluatedBy)) || null : null;

    const item = {
      questionId: qId,
      answerId: ans ? toIdString(ans) : null,
      order: q.order,
      title: q.title,
      prompt: q.prompt,
      type: q.type,
      maxMarks: Number(q.marks) || 0,
      negativeMarks: Number(q.negativeMarks) || 0,
      options: (q.options || []).map((opt, idx) => ({
        index: idx,
        text: opt.text,
        ...(!forCandidate ? { isCorrect: Boolean(opt.isCorrect) } : {}),
      })),
      selectedOptionIndexes: Array.isArray(ans?.selectedOptionIndexes)
        ? ans.selectedOptionIndexes
        : [],
      textResponse: typeof ans?.textResponse === 'string' ? ans.textResponse : '',
      isCorrect: isDescriptive ? null : (ans?.isCorrect ?? null),
      marksAwarded: reviewed ? Number(ans?.marksAwarded ?? 0) : null,
      feedback: ans?.feedback || '',
      reviewStatus: isDescriptive
        ? reviewed
          ? 'reviewed'
          : 'pending_review'
        : 'auto_graded',
      evaluatedAt: ans?.evaluatedAt ? new Date(ans.evaluatedAt).toISOString() : null,
      updatedAt: ans?.updatedAt ? new Date(ans.updatedAt).toISOString() : null,
    };

    if (!forCandidate) {
      item.correctAnswer = q.correctAnswer || '';
      item.evaluatedBy = evaluator ? sanitizeUserBrief(evaluator) : null;
    }

    return item;
  });
}

async function fetchUserMap(ids = []) {
  const uniqueIds = [...new Set(ids.filter(Boolean).map((x) => toIdString(x)).filter(Boolean))];
  if (!uniqueIds.length) return new Map();
  const users = await User.find({ _id: { $in: uniqueIds } })
    .select('name email role')
    .lean();
  return new Map(users.map((u) => [String(u._id), u]));
}

async function ensureScoreDocumentForAttempt(attempt, exam, { gradedBy = null, runObjectiveIfNeeded = false } = {}) {
  const blueprint = getBlueprintSorted(exam);
  if (!blueprint.length) {
    throw new AppError('Exam is missing a grading snapshot', 409, {
      code: 'EXAM_NOT_READY',
    });
  }

  let answers = await Answer.find({
    attempt: attempt._id,
    exam: attempt.exam,
    candidate: attempt.candidate,
  }).lean();

  if (runObjectiveIfNeeded) {
    const preTotals = calculateScoreTotals(blueprint, answers, exam.passingMarks);
    if (preTotals.objectivePendingCount > 0 && ['submitted', 'auto_submitted'].includes(attempt.status)) {
      await gradeSubmittedAttempt(String(attempt._id));
      answers = await Answer.find({
        attempt: attempt._id,
        exam: attempt.exam,
        candidate: attempt.candidate,
      }).lean();
    }
  }

  const totals = calculateScoreTotals(blueprint, answers, exam.passingMarks);
  const existingScore = await Score.findOne({ attempt: attempt._id }).lean();
  const now = new Date();

  const alreadyPublished = isScorePublished(existingScore);
  const nextStatus = alreadyPublished
    ? 'published'
    : totals.manualPendingCount === 0
      ? 'ready_to_publish'
      : 'pending_review';

  const setFields = {
    exam: attempt.exam,
    candidate: attempt.candidate,
    totalMarks: totals.totalMarks,
    objectiveMarks: totals.objectiveMarks,
    descriptiveMarks: totals.descriptiveMarks,
    obtainedMarks: totals.obtainedMarks,
    percentage: totals.percentage,
    passed: totals.passed,
    manualPendingCount: totals.manualPendingCount,
    status: nextStatus,
    ...(gradedBy ? { gradedBy } : {}),
    ...(totals.manualPendingCount === 0 ? { evaluatedAt: existingScore?.evaluatedAt || now } : {}),
  };

  const score = await Score.findOneAndUpdate(
    { attempt: attempt._id },
    {
      $set: setFields,
      $setOnInsert: {
        attempt: attempt._id,
        publishedAt: null,
        publishedBy: null,
        remarks: '',
      },
    },
    { new: true, upsert: true, runValidators: true }
  ).lean();

  if (totals.manualPendingCount === 0 && attempt.status !== 'evaluated') {
    await Attempt.updateOne(
      { _id: attempt._id, status: { $in: ['submitted', 'auto_submitted'] } },
      { $set: { status: 'evaluated' } }
    );
  }

  return { score, answers, totals };
}

async function listStaffExamsScope(user, examIdFilter = null) {
  const filter = user.role === 'admin' ? {} : { createdBy: user._id || user.id };
  if (examIdFilter) {
    filter._id = assertObjectId(examIdFilter, 'examId');
  }
  return Exam.find(filter).select('+gradingBlueprint').lean();
}

/**
 * Examiner/Admin descriptive review queue.
 */
async function listReviewQueue(user, query = {}) {
  const { page, limit, skip } = parsePagination(query);
  const pendingOnly = query.pendingOnly === 'true';
  const examIdFilter = query.examId || null;
  const search = typeof query.q === 'string' ? query.q.trim().toLowerCase() : '';
  const statusFilter = typeof query.status === 'string' ? query.status.trim() : '';

  if (statusFilter && !['pending_review', 'ready_to_publish', 'published'].includes(statusFilter)) {
    throw new AppError('Invalid status filter', 400, { code: 'VALIDATION_ERROR' });
  }

  const exams = await listStaffExamsScope(user, examIdFilter);
  const descriptiveExams = exams.filter((exam) =>
    (exam.gradingBlueprint || []).some((q) => q.type === 'descriptive')
  );

  if (!descriptiveExams.length) {
    return {
      items: [],
      stats: { total: 0, pendingReview: 0, readyToPublish: 0, published: 0 },
      pagination: { page, limit, total: 0, hasNext: false },
    };
  }

  const examMap = new Map(descriptiveExams.map((e) => [String(e._id), e]));
  const examIds = descriptiveExams.map((e) => e._id);

  const attempts = await Attempt.find({
    exam: { $in: examIds },
    status: { $in: FINALIZED_ATTEMPT_STATUSES },
  })
    .sort({ submittedAt: -1, updatedAt: -1 })
    .lean();

  if (!attempts.length) {
    return {
      items: [],
      stats: { total: 0, pendingReview: 0, readyToPublish: 0, published: 0 },
      pagination: { page, limit, total: 0, hasNext: false },
    };
  }

  const attemptIds = attempts.map((a) => a._id);
  const [answers, scores, userMap] = await Promise.all([
    Answer.find({ attempt: { $in: attemptIds } }).lean(),
    Score.find({ attempt: { $in: attemptIds } }).lean(),
    fetchUserMap(attempts.map((a) => a.candidate)),
  ]);

  const answersByAttempt = new Map();
  for (const ans of answers) {
    const key = String(ans.attempt);
    if (!answersByAttempt.has(key)) answersByAttempt.set(key, []);
    answersByAttempt.get(key).push(ans);
  }
  const scoreByAttempt = new Map(scores.map((s) => [String(s.attempt), s]));

  const allItems = attempts.map((attempt) => {
    const exam = examMap.get(String(attempt.exam));
    const blueprint = getBlueprintSorted(exam);
    const attemptAnswers = answersByAttempt.get(String(attempt._id)) || [];
    const totals = calculateScoreTotals(blueprint, attemptAnswers, exam.passingMarks);
    const score = scoreByAttempt.get(String(attempt._id)) || null;
    const candidate = userMap.get(String(attempt.candidate)) || null;
    const reviewStatus = isScorePublished(score)
      ? 'published'
      : totals.manualPendingCount === 0
        ? 'ready_to_publish'
        : 'pending_review';

    return {
      attemptId: toIdString(attempt),
      attemptStatus: attempt.status,
      submittedAt: attempt.submittedAt ? new Date(attempt.submittedAt).toISOString() : null,
      exam: sanitizeExamBrief(exam),
      candidate: sanitizeUserBrief(candidate),
      descriptiveTotalCount: totals.descriptiveTotalCount,
      descriptiveReviewedCount: totals.descriptiveTotalCount - totals.manualPendingCount,
      manualPendingCount: totals.manualPendingCount,
      objectiveMarks: totals.objectiveMarks,
      descriptiveMarks: totals.descriptiveMarks,
      obtainedMarks: totals.obtainedMarks,
      totalMarks: totals.totalMarks,
      reviewStatus,
      scoreId: score ? toIdString(score) : null,
      publishedAt: score?.publishedAt ? new Date(score.publishedAt).toISOString() : null,
    };
  });

  const stats = {
    total: allItems.length,
    pendingReview: allItems.filter((i) => i.reviewStatus === 'pending_review').length,
    readyToPublish: allItems.filter((i) => i.reviewStatus === 'ready_to_publish').length,
    published: allItems.filter((i) => i.reviewStatus === 'published').length,
  };

  let filtered = allItems;
  if (pendingOnly) {
    filtered = filtered.filter((i) => i.manualPendingCount > 0);
  }
  if (statusFilter) {
    filtered = filtered.filter((i) => i.reviewStatus === statusFilter);
  }
  if (search) {
    filtered = filtered.filter((i) => {
      const hay = `${i.candidate?.name || ''} ${i.candidate?.email || ''} ${i.exam?.title || ''} ${i.exam?.subject || ''}`.toLowerCase();
      return hay.includes(search);
    });
  }

  const total = filtered.length;
  const items = filtered.slice(skip, skip + limit);

  return {
    items,
    stats,
    pagination: { page, limit, total, hasNext: skip + limit < total },
  };
}

/**
 * Full review detail for a single submitted attempt (Examiner owner or Admin).
 */
async function getReviewAttemptDetail(attemptId, user) {
  const validAttemptId = assertObjectId(attemptId, 'attemptId');
  const attempt = await Attempt.findById(validAttemptId).lean();
  if (!attempt) {
    throw new AppError('Attempt not found', 404, { code: 'ATTEMPT_NOT_FOUND' });
  }
  if (!FINALIZED_ATTEMPT_STATUSES.includes(attempt.status)) {
    throw new AppError('Attempt must be submitted before review', 409, {
      code: 'ATTEMPT_NOT_SUBMITTED',
    });
  }

  const exam = await Exam.findById(attempt.exam).select('+gradingBlueprint').lean();
  assertStaffCanAccessExam(exam, user);

  const blueprint = getBlueprintSorted(exam);
  const [answers, score] = await Promise.all([
    Answer.find({
      attempt: attempt._id,
      exam: attempt.exam,
      candidate: attempt.candidate,
    }).lean(),
    Score.findOne({ attempt: attempt._id }).lean(),
  ]);

  const userIds = [
    attempt.candidate,
    score?.gradedBy,
    score?.publishedBy,
    ...answers.map((a) => a.evaluatedBy),
  ];
  const userMap = await fetchUserMap(userIds);
  const totals = calculateScoreTotals(blueprint, answers, exam.passingMarks);

  return {
    attempt: {
      id: toIdString(attempt),
      status: attempt.status,
      attemptNumber: attempt.attemptNumber,
      startedAt: attempt.startedAt ? new Date(attempt.startedAt).toISOString() : null,
      submittedAt: attempt.submittedAt ? new Date(attempt.submittedAt).toISOString() : null,
      expiresAt: attempt.expiresAt ? new Date(attempt.expiresAt).toISOString() : null,
    },
    exam: sanitizeExamBrief(exam),
    candidate: sanitizeUserBrief(userMap.get(String(attempt.candidate)) || { _id: attempt.candidate }),
    score: score
      ? sanitizeScoreSummary(score, {
          gradedBy: score.gradedBy ? userMap.get(String(score.gradedBy)) : null,
          publishedBy: score.publishedBy ? userMap.get(String(score.publishedBy)) : null,
        })
      : null,
    totals,
    questions: buildQuestionBreakdown(blueprint, answers, userMap, { forCandidate: false }),
  };
}

/**
 * Grades a single descriptive answer for a submitted attempt.
 */
async function gradeDescriptiveAnswer(attemptId, questionId, body, user) {
  const validAttemptId = assertObjectId(attemptId, 'attemptId');
  const validQuestionId = assertObjectId(questionId, 'questionId');

  const attempt = await Attempt.findById(validAttemptId).lean();
  if (!attempt) {
    throw new AppError('Attempt not found', 404, { code: 'ATTEMPT_NOT_FOUND' });
  }
  if (!FINALIZED_ATTEMPT_STATUSES.includes(attempt.status)) {
    throw new AppError('Attempt must be submitted before grading', 409, {
      code: 'ATTEMPT_NOT_SUBMITTED',
    });
  }

  const exam = await Exam.findById(attempt.exam).select('+gradingBlueprint').lean();
  assertStaffCanAccessExam(exam, user);

  const blueprint = getBlueprintSorted(exam);
  const blueprintQuestion = blueprint.find((q) => String(q.question) === validQuestionId);
  if (!blueprintQuestion) {
    throw new AppError('Question does not belong to this exam attempt', 404, {
      code: 'QUESTION_NOT_FOUND',
    });
  }
  if (blueprintQuestion.type !== 'descriptive') {
    throw new AppError('Only descriptive answers can be manually graded here', 400, {
      code: 'NOT_DESCRIPTIVE_QUESTION',
    });
  }

  const maxMarks = Number(blueprintQuestion.marks) || 0;
  const input = validateReviewInput(body, maxMarks);

  const [existingAnswer, existingScore] = await Promise.all([
    Answer.findOne({ attempt: attempt._id, question: validQuestionId }).lean(),
    Score.findOne({ attempt: attempt._id }).lean(),
  ]);

  if (isScorePublished(existingScore)) {
    throw new AppError(
      'This result has already been published. Process further mark changes through the appeal workflow.',
      409,
      { code: 'SCORE_ALREADY_PUBLISHED' }
    );
  }

  if (existingAnswer && isDescriptiveAnswerReviewed(existingAnswer)) {
    if (
      input.expectedUpdatedAt &&
      existingAnswer.updatedAt &&
      new Date(existingAnswer.updatedAt).getTime() !== input.expectedUpdatedAt.getTime()
    ) {
      throw new AppError('This answer was updated by another reviewer. Refresh before saving.', 409, {
        code: 'CONCURRENT_MODIFICATION',
      });
    }
    if (!input.confirmOverride) {
      throw new AppError(
        'This descriptive answer has already been reviewed. Confirm override to update the marks.',
        409,
        { code: 'ALREADY_REVIEWED' }
      );
    }
  }

  const now = new Date();
  const savedAnswer = await Answer.findOneAndUpdate(
    { attempt: attempt._id, question: validQuestionId },
    {
      $set: {
        marksAwarded: input.marksAwarded,
        feedback: input.feedback,
        reviewStatus: 'reviewed',
        evaluatedBy: user._id || user.id,
        evaluatedAt: now,
      },
      $setOnInsert: {
        attempt: attempt._id,
        exam: attempt.exam,
        question: validQuestionId,
        candidate: attempt.candidate,
        selectedOptionIndexes: [],
        textResponse: '',
        isCorrect: null,
      },
    },
    { new: true, upsert: true, runValidators: true }
  ).lean();

  const { score, totals } = await ensureScoreDocumentForAttempt(attempt, exam, {
    gradedBy: user._id || user.id,
    runObjectiveIfNeeded: true,
  });

  return {
    answer: {
      id: toIdString(savedAnswer),
      questionId: validQuestionId,
      marksAwarded: savedAnswer.marksAwarded,
      maxMarks,
      feedback: savedAnswer.feedback,
      reviewStatus: savedAnswer.reviewStatus,
      evaluatedBy: sanitizeUserBrief(user),
      evaluatedAt: savedAnswer.evaluatedAt ? new Date(savedAnswer.evaluatedAt).toISOString() : null,
      updatedAt: savedAnswer.updatedAt ? new Date(savedAnswer.updatedAt).toISOString() : null,
    },
    score: sanitizeScoreSummary(score, { gradedBy: user }),
    totals,
  };
}

/**
 * Explicitly computes or refreshes a Score document for a submitted attempt.
 */
async function computeScoreForAttempt(attemptId, user) {
  const validAttemptId = assertObjectId(attemptId, 'attemptId');
  const attempt = await Attempt.findById(validAttemptId).lean();
  if (!attempt) {
    throw new AppError('Attempt not found', 404, { code: 'ATTEMPT_NOT_FOUND' });
  }
  if (!FINALIZED_ATTEMPT_STATUSES.includes(attempt.status)) {
    throw new AppError('Attempt must be submitted before computing a score', 409, {
      code: 'ATTEMPT_NOT_SUBMITTED',
    });
  }

  const exam = await Exam.findById(attempt.exam).select('+gradingBlueprint').lean();
  assertStaffCanAccessExam(exam, user);

  const existingScore = await Score.findOne({ attempt: attempt._id }).lean();
  if (isScorePublished(existingScore)) {
    throw new AppError('Score is already published and locked from recomputation', 409, {
      code: 'SCORE_ALREADY_PUBLISHED',
    });
  }

  const { score, totals } = await ensureScoreDocumentForAttempt(attempt, exam, {
    runObjectiveIfNeeded: true,
  });

  return {
    score: sanitizeScoreSummary(score),
    totals,
  };
}

/**
 * Publishes a finalized score so the candidate can view results and submit appeals.
 */
async function publishScore(scoreId, body = {}, user) {
  const validScoreId = assertObjectId(scoreId, 'scoreId');
  const score = await Score.findById(validScoreId).lean();
  if (!score) {
    throw new AppError('Score not found', 404, { code: 'SCORE_NOT_FOUND' });
  }

  const exam = await Exam.findById(score.exam).select('+gradingBlueprint').lean();
  assertStaffCanAccessExam(exam, user);

  if (isScorePublished(score)) {
    throw new AppError('This score has already been published', 409, {
      code: 'ALREADY_PUBLISHED',
    });
  }

  const attempt = await Attempt.findById(score.attempt).lean();
  if (!attempt) {
    throw new AppError('Associated attempt not found', 404, { code: 'ATTEMPT_NOT_FOUND' });
  }

  const { score: refreshed, totals } = await ensureScoreDocumentForAttempt(attempt, exam, {
    runObjectiveIfNeeded: true,
  });

  if (totals.manualPendingCount > 0) {
    throw new AppError(
      `Cannot publish result: ${totals.manualPendingCount} descriptive answer(s) still require manual review.`,
      409,
      { code: 'PENDING_MANUAL_REVIEW' }
    );
  }

  const remarks = validateRemarks(body?.remarks);
  const now = new Date();
  const updated = await Score.findOneAndUpdate(
    { _id: refreshed._id, status: { $ne: 'published' }, publishedAt: null },
    {
      $set: {
        status: 'published',
        publishedBy: user._id || user.id,
        publishedAt: now,
        evaluatedAt: refreshed.evaluatedAt || now,
        ...(remarks ? { remarks } : {}),
      },
    },
    { new: true, runValidators: true }
  ).lean();

  if (!updated) {
    throw new AppError('This score has already been published', 409, {
      code: 'ALREADY_PUBLISHED',
    });
  }

  await Attempt.updateOne(
    { _id: attempt._id, status: { $in: ['submitted', 'auto_submitted'] } },
    { $set: { status: 'evaluated' } }
  );

  return {
    score: sanitizeScoreSummary(updated, { exam, publishedBy: user }),
  };
}

/**
 * Staff results list (Examiner sees own exams; Admin sees all).
 */
async function listStaffScores(user, query = {}) {
  const { page, limit, skip } = parsePagination(query);
  const statusFilter = typeof query.status === 'string' ? query.status.trim() : '';
  const passedFilter = typeof query.passed === 'string' ? query.passed.trim() : '';
  const search = typeof query.q === 'string' ? query.q.trim().toLowerCase() : '';

  if (statusFilter && !SCORE_STATUSES.includes(statusFilter)) {
    throw new AppError('Invalid status filter', 400, { code: 'VALIDATION_ERROR' });
  }
  if (passedFilter && !['true', 'false'].includes(passedFilter)) {
    throw new AppError('Invalid passed filter', 400, { code: 'VALIDATION_ERROR' });
  }

  const exams = await listStaffExamsScope(user, query.examId || null);
  if (!exams.length) {
    return {
      scores: [],
      stats: { total: 0, published: 0, readyToPublish: 0, pendingReview: 0, passed: 0, failed: 0 },
      pagination: { page, limit, total: 0, hasNext: false },
    };
  }

  const examMap = new Map(exams.map((e) => [String(e._id), e]));
  const scoreDocs = await Score.find({ exam: { $in: exams.map((e) => e._id) } })
    .sort({ updatedAt: -1 })
    .lean();

  const [attempts, userMap] = await Promise.all([
    Attempt.find({ _id: { $in: scoreDocs.map((s) => s.attempt) } }).lean(),
    fetchUserMap([
      ...scoreDocs.map((s) => s.candidate),
      ...scoreDocs.map((s) => s.gradedBy),
      ...scoreDocs.map((s) => s.publishedBy),
    ]),
  ]);
  const attemptMap = new Map(attempts.map((a) => [String(a._id), a]));

  const allItems = scoreDocs.map((s) =>
    sanitizeScoreSummary(s, {
      exam: examMap.get(String(s.exam)),
      candidate: userMap.get(String(s.candidate)),
      attempt: attemptMap.get(String(s.attempt)),
      gradedBy: s.gradedBy ? userMap.get(String(s.gradedBy)) : null,
      publishedBy: s.publishedBy ? userMap.get(String(s.publishedBy)) : null,
    })
  );

  const stats = {
    total: allItems.length,
    published: allItems.filter((s) => s.status === 'published').length,
    readyToPublish: allItems.filter((s) => s.status === 'ready_to_publish').length,
    pendingReview: allItems.filter((s) => s.status === 'pending_review').length,
    passed: allItems.filter((s) => s.passed).length,
    failed: allItems.filter((s) => !s.passed).length,
  };

  let filtered = allItems;
  if (statusFilter) filtered = filtered.filter((s) => s.status === statusFilter);
  if (passedFilter) filtered = filtered.filter((s) => String(s.passed) === passedFilter);
  if (search) {
    filtered = filtered.filter((s) => {
      const hay = `${s.candidateDetails?.name || ''} ${s.candidateDetails?.email || ''} ${s.examDetails?.title || ''} ${s.examDetails?.subject || ''}`.toLowerCase();
      return hay.includes(search);
    });
  }

  const total = filtered.length;
  return {
    scores: filtered.slice(skip, skip + limit),
    stats,
    pagination: { page, limit, total, hasNext: skip + limit < total },
  };
}

/**
 * Candidate results list: strictly scoped to own records.
 * Unpublished attempts never expose marks, correctness, or grading details.
 */
async function listCandidateResults(candidateId) {
  const attempts = await Attempt.find({
    candidate: candidateId,
    status: { $in: FINALIZED_ATTEMPT_STATUSES },
  })
    .sort({ submittedAt: -1, updatedAt: -1 })
    .lean();

  if (!attempts.length) {
    return { publishedResults: [], pendingResults: [] };
  }

  const examIds = [...new Set(attempts.map((a) => String(a.exam)))];
  const attemptIds = attempts.map((a) => a._id);

  const [exams, scores] = await Promise.all([
    Exam.find({ _id: { $in: examIds } })
      .select('title subject totalMarks passingMarks durationMinutes status')
      .lean(),
    Score.find({ candidate: candidateId, attempt: { $in: attemptIds } }).lean(),
  ]);

  const examMap = new Map(exams.map((e) => [String(e._id), e]));
  const scoreMap = new Map(scores.map((s) => [String(s.attempt), s]));

  const publishedResults = [];
  const pendingResults = [];

  for (const attempt of attempts) {
    const exam = examMap.get(String(attempt.exam)) || null;
    const score = scoreMap.get(String(attempt._id)) || null;

    if (score && isScorePublished(score)) {
      publishedResults.push(sanitizeScoreSummary(score, { exam, attempt }));
    } else {
      pendingResults.push({
        attemptId: toIdString(attempt),
        examDetails: exam
          ? {
              id: toIdString(exam),
              title: exam.title,
              subject: exam.subject || 'General',
              totalMarks: exam.totalMarks ?? 0,
            }
          : null,
        attemptStatus: attempt.status,
        resultStatus: score?.status || 'pending_review',
        submittedAt: attempt.submittedAt ? new Date(attempt.submittedAt).toISOString() : null,
      });
    }
  }

  return { publishedResults, pendingResults };
}

/**
 * Detailed result breakdown for a single attempt, role & ownership enforced.
 */
async function getResultByAttemptId(attemptId, user) {
  const validAttemptId = assertObjectId(attemptId, 'attemptId');
  const attempt = await Attempt.findById(validAttemptId).lean();
  if (!attempt) {
    throw new AppError('Attempt not found', 404, { code: 'ATTEMPT_NOT_FOUND' });
  }

  const exam = await Exam.findById(attempt.exam).select('+gradingBlueprint').lean();
  if (!exam) {
    throw new AppError('Exam not found', 404, { code: 'EXAM_NOT_FOUND' });
  }

  const isCandidate = user.role === 'candidate';
  if (isCandidate) {
    if (toIdString(attempt.candidate) !== toIdString(user._id || user.id)) {
      throw new AppError('Forbidden: you can only view your own results', 403, {
        code: 'FORBIDDEN',
      });
    }
  } else {
    assertStaffCanAccessExam(exam, user);
  }

  const score = await Score.findOne({ attempt: attempt._id }).lean();

  if (isCandidate && !isScorePublished(score)) {
    throw new AppError('Your result has not been published yet.', 409, {
      code: 'RESULT_NOT_PUBLISHED',
    });
  }

  const blueprint = getBlueprintSorted(exam);
  const answers = await Answer.find({
    attempt: attempt._id,
    exam: attempt.exam,
    candidate: attempt.candidate,
  }).lean();

  const userMap = await fetchUserMap([
    attempt.candidate,
    score?.gradedBy,
    score?.publishedBy,
    ...answers.map((a) => a.evaluatedBy),
  ]);

  return {
    score: score
      ? sanitizeScoreSummary(score, {
          exam,
          candidate: isCandidate ? undefined : userMap.get(String(attempt.candidate)),
          attempt,
          gradedBy: isCandidate || !score.gradedBy ? null : userMap.get(String(score.gradedBy)),
          publishedBy: isCandidate || !score.publishedBy ? null : userMap.get(String(score.publishedBy)),
        })
      : null,
    exam: sanitizeExamBrief(exam),
    attempt: {
      id: toIdString(attempt),
      status: attempt.status,
      startedAt: attempt.startedAt ? new Date(attempt.startedAt).toISOString() : null,
      submittedAt: attempt.submittedAt ? new Date(attempt.submittedAt).toISOString() : null,
    },
    breakdown: buildQuestionBreakdown(blueprint, answers, userMap, {
      forCandidate: isCandidate,
    }),
  };
}

/**
 * Detailed result breakdown looked up by Score ID.
 */
async function getResultByScoreId(scoreId, user) {
  const validScoreId = assertObjectId(scoreId, 'scoreId');
  const score = await Score.findById(validScoreId).lean();
  if (!score) {
    throw new AppError('Score not found', 404, { code: 'SCORE_NOT_FOUND' });
  }
  return getResultByAttemptId(String(score.attempt), user);
}

module.exports = {
  FINALIZED_ATTEMPT_STATUSES,
  SCORE_STATUSES,
  FEEDBACK_MAX_LENGTH,
  REMARKS_MAX_LENGTH,
  assertObjectId,
  assertStaffCanAccessExam,
  isScorePublished,
  isDescriptiveAnswerReviewed,
  validateReviewInput,
  validateRemarks,
  calculateScoreTotals,
  ensureScoreDocumentForAttempt,
  listReviewQueue,
  getReviewAttemptDetail,
  gradeDescriptiveAnswer,
  computeScoreForAttempt,
  publishScore,
  listStaffScores,
  listCandidateResults,
  getResultByAttemptId,
  getResultByScoreId,
  sanitizeScoreSummary,
  sanitizeExamBrief,
  sanitizeUserBrief,
  fetchUserMap,
  parsePagination,
  toIdString,
};
