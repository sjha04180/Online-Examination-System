const AppError = require('../utils/AppError');
const User = require('../models/User');
const Question = require('../models/Question');
const Exam = require('../models/Exam');
const Attempt = require('../models/Attempt');
const Score = require('../models/Score');
const Appeal = require('../models/Appeal');
const AuditLog = require('../models/AuditLog');
const { recordAuditLog } = require('./auditService');

const OBJECT_ID_REGEX = /^[a-f\d]{24}$/i;

function assertObjectId(value, label = 'id') {
  const str = typeof value === 'string' ? value.trim() : value ? String(value) : '';
  if (!OBJECT_ID_REGEX.test(str)) {
    throw new AppError(`Invalid ${label}`, 400, { code: 'INVALID_ID' });
  }
  return str.toLowerCase();
}

function parsePagination(query = {}) {
  const page = Math.max(1, Number.parseInt(query.page, 10) || 1);
  const limit = Math.min(50, Math.max(1, Number.parseInt(query.limit, 10) || 20));
  return { page, limit, skip: (page - 1) * limit };
}

function escapeRegex(text) {
  return String(text).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

async function getPlatformStats() {
  const now = new Date();

  const [
    totalUsers,
    activeUsers,
    adminCount,
    examinerCount,
    candidateCount,
    totalQuestions,
    draftExams,
    publishedExams,
    archivedExams,
    upcomingExams,
    activeAttempts,
    submittedAttempts,
    evaluatedAttempts,
    publishedScores,
    passedScores,
    pendingReviews,
    readyToPublishScores,
    pendingAppeals,
    totalAppeals,
    recentAuditLogs,
  ] = await Promise.all([
    User.countDocuments({}),
    User.countDocuments({ isActive: true }),
    User.countDocuments({ role: 'admin' }),
    User.countDocuments({ role: 'examiner' }),
    User.countDocuments({ role: 'candidate' }),
    Question.countDocuments({ archivedAt: null }),
    Exam.countDocuments({ status: 'draft' }),
    Exam.countDocuments({ status: 'published' }),
    Exam.countDocuments({ status: 'archived' }),
    Exam.countDocuments({ status: 'published', scheduledStart: { $gt: now } }),
    Attempt.countDocuments({ status: 'in_progress' }),
    Attempt.countDocuments({ status: { $in: ['submitted', 'auto_submitted'] } }),
    Attempt.countDocuments({ status: 'evaluated' }),
    Score.countDocuments({ status: 'published' }),
    Score.countDocuments({ status: 'published', passed: true }),
    Score.countDocuments({ status: 'pending_review' }),
    Score.countDocuments({ status: 'ready_to_publish' }),
    Appeal.countDocuments({ status: { $in: ['pending', 'under_review'] } }),
    Appeal.countDocuments({}),
    AuditLog.find({}).sort({ createdAt: -1 }).limit(8).lean(),
  ]);

  const totalAttempts = activeAttempts + submittedAttempts + evaluatedAttempts;
  const totalExams = draftExams + publishedExams + archivedExams;
  const passRate =
    publishedScores > 0 ? Math.round((passedScores / publishedScores) * 1000) / 10 : 0;

  return {
    users: {
      total: totalUsers,
      active: activeUsers,
      inactive: Math.max(0, totalUsers - activeUsers),
      byRole: {
        admin: adminCount,
        examiner: examinerCount,
        candidate: candidateCount,
      },
    },
    questions: {
      total: totalQuestions,
    },
    exams: {
      total: totalExams,
      draft: draftExams,
      published: publishedExams,
      archived: archivedExams,
      upcoming: upcomingExams,
    },
    attempts: {
      total: totalAttempts,
      inProgress: activeAttempts,
      submitted: submittedAttempts,
      evaluated: evaluatedAttempts,
    },
    results: {
      published: publishedScores,
      passed: passedScores,
      passRate,
      pendingReview: pendingReviews,
      readyToPublish: readyToPublishScores,
    },
    appeals: {
      total: totalAppeals,
      open: pendingAppeals,
    },
    recentAuditLogs,
    generatedAt: now.toISOString(),
  };
}

async function listAllExamsForAdmin(query = {}) {
  const { page, limit, skip } = parsePagination(query);
  const filter = {};

  if (query.status && ['draft', 'published', 'archived'].includes(query.status)) {
    filter.status = query.status;
  }

  if (typeof query.q === 'string' && query.q.trim()) {
    const pattern = escapeRegex(query.q.trim().slice(0, 100));
    filter.$or = [
      { title: { $regex: pattern, $options: 'i' } },
      { subject: { $regex: pattern, $options: 'i' } },
    ];
  }

  const [exams, total] = await Promise.all([
    Exam.find(filter).sort({ updatedAt: -1, _id: -1 }).skip(skip).limit(limit).lean(),
    Exam.countDocuments(filter),
  ]);

  const creatorIds = [...new Set(exams.map((e) => e.createdBy).filter(Boolean).map(String))];
  const examIds = exams.map((e) => e._id);

  const [creators, attemptCounts] = await Promise.all([
    creatorIds.length
      ? User.find({ _id: { $in: creatorIds } }).select('name email role').lean()
      : Promise.resolve([]),
    examIds.length
      ? Attempt.aggregate([
          { $match: { exam: { $in: examIds } } },
          { $group: { _id: '$exam', count: { $sum: 1 } } },
        ])
      : Promise.resolve([]),
  ]);

  const creatorMap = new Map(creators.map((c) => [String(c._id), c]));
  const attemptCountMap = new Map(attemptCounts.map((a) => [String(a._id), a.count]));

  return {
    exams: exams.map((e) => {
      const creator = creatorMap.get(String(e.createdBy));
      return {
        _id: e._id,
        title: e.title,
        subject: e.subject || 'General',
        status: e.status,
        questionCount: Array.isArray(e.questions) ? e.questions.length : 0,
        totalMarks: e.totalMarks,
        passingMarks: e.passingMarks,
        durationMinutes: e.durationMinutes,
        scheduledStart: e.scheduledStart,
        scheduledEnd: e.scheduledEnd,
        assignedCandidatesCount: Array.isArray(e.allowedCandidates)
          ? e.allowedCandidates.length
          : 0,
        attemptsCount: attemptCountMap.get(String(e._id)) || 0,
        creator: creator
          ? { id: creator._id, name: creator.name, email: creator.email, role: creator.role }
          : null,
        createdAt: e.createdAt,
        updatedAt: e.updatedAt,
      };
    }),
    pagination: { page, limit, total, hasNext: skip + limit < total },
  };
}

async function updateExamStatusAsAdmin(examId, { status }, adminUser, req) {
  const validId = assertObjectId(examId, 'examId');
  if (!['draft', 'published', 'archived'].includes(status)) {
    throw new AppError('Status must be draft, published, or archived', 400);
  }

  const exam = await Exam.findById(validId).select('+gradingBlueprint');
  if (!exam) {
    throw new AppError('Exam not found', 404);
  }

  if (status === 'published') {
    if (!Array.isArray(exam.gradingBlueprint) || exam.gradingBlueprint.length === 0) {
      throw new AppError('Cannot publish an exam without a finalized question blueprint', 400);
    }
  }

  if (status === 'draft' && exam.status !== 'draft') {
    const existingAttempts = await Attempt.countDocuments({ exam: exam._id });
    if (existingAttempts > 0) {
      throw new AppError(
        'Cannot revert an exam with existing candidate attempts back to draft. Archive it instead.',
        409
      );
    }
  }

  const previousStatus = exam.status;
  exam.status = status;
  await exam.save();

  await recordAuditLog({
    actor: adminUser,
    action: status === 'published' ? 'EXAM_PUBLISHED' : status === 'archived' ? 'EXAM_ARCHIVED' : 'EXAM_UNPUBLISHED',
    targetType: 'Exam',
    targetId: exam._id,
    summary: `Admin changed exam "${exam.title}" status from ${previousStatus} to ${status}`,
    metadata: { previousStatus, nextStatus: status },
    req,
  });

  const result = exam.toObject();
  delete result.gradingBlueprint;
  return result;
}

async function listAuditLogs(query = {}) {
  const { page, limit, skip } = parsePagination(query);
  const filter = {};

  if (typeof query.action === 'string' && query.action.trim()) {
    filter.action = query.action.trim();
  }
  if (typeof query.actorRole === 'string' && query.actorRole.trim()) {
    filter.actorRole = query.actorRole.trim();
  }
  if (typeof query.q === 'string' && query.q.trim()) {
    const pattern = escapeRegex(query.q.trim().slice(0, 100));
    filter.$or = [
      { summary: { $regex: pattern, $options: 'i' } },
      { actorEmail: { $regex: pattern, $options: 'i' } },
      { action: { $regex: pattern, $options: 'i' } },
    ];
  }

  const [logs, total] = await Promise.all([
    AuditLog.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit).lean(),
    AuditLog.countDocuments(filter),
  ]);

  return {
    logs,
    pagination: { page, limit, total, hasNext: skip + limit < total },
  };
}

module.exports = {
  getPlatformStats,
  listAllExamsForAdmin,
  updateExamStatusAsAdmin,
  listAuditLogs,
};
