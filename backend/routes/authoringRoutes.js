const express = require('express');
const AppError = require('../utils/AppError');
const run = require('../utils/asyncHandler');
const Question = require('../models/Question');
const Exam = require('../models/Exam');
const User = require('../models/User');
const Attempt = require('../models/Attempt');
const Score = require('../models/Score');
const Appeal = require('../models/Appeal');
const { protect } = require('../middleware/authMiddleware');
const { authorize } = require('../middleware/roleMiddleware');
const { recordAuditLog } = require('../services/auditService');
const {
  id,
  questionInput,
  parseExamDraftEntries,
  candidateIdList,
  parseScheduleWindow,
  buildBlueprint,
  difficulties,
  types,
  round,
} = require('../services/authoringRules');

const router = express.Router();
router.use(protect, authorize('admin', 'examiner'));
const owner = req => (req.user.role === 'admin' ? {} : { createdBy: req.user._id });
const row = req => ({ _id: id(req.params.id), ...owner(req) });
const ok = (res, data, status = 200, extra = {}) => res.status(status).json({ success: true, data, ...extra });
const missing = () => { throw new AppError('Resource not found', 404); };
const publicExam = doc => {
  const data = doc.toObject ? doc.toObject() : { ...doc };
  delete data.gradingBlueprint;
  return data;
};

async function listing(req, res, Model, filter) {
  const raw = req.query.page ?? '1';
  if (typeof raw !== 'string' || !/^[1-9]\d{0,4}$/.test(raw)) throw new AppError('Invalid page', 400);
  const page = Number(raw), size = 50;
  const [items, total] = await Promise.all([
    Model.find(filter).sort({ updatedAt: -1, _id: -1 }).skip((page - 1) * size).limit(size).lean(),
    Model.countDocuments(filter),
  ]);
  return ok(res, items, 200, { pagination: { page, total, hasNext: page * size < total } });
}

router.get('/overview', run(async (req, res) => {
  const scope = owner(req);
  const now = new Date();
  const [questionsCount, exams, candidateCount] = await Promise.all([
    Question.countDocuments({ ...scope, archivedAt: null }),
    Exam.find(scope).select('title subject status durationMinutes totalMarks scheduledStart scheduledEnd questions allowedCandidates updatedAt').sort({ updatedAt: -1 }).lean(),
    User.countDocuments({ role: 'candidate', isActive: true }),
  ]);

  const examIds = exams.map(e => e._id);
  const [pendingReviewCount, readyToPublishCount, publishedScoreCount, openAppealsCount, attemptCount] = examIds.length
    ? await Promise.all([
        Score.countDocuments({ exam: { $in: examIds }, status: 'pending_review' }),
        Score.countDocuments({ exam: { $in: examIds }, status: 'ready_to_publish' }),
        Score.countDocuments({ exam: { $in: examIds }, status: 'published' }),
        Score.find({ exam: { $in: examIds } }).select('_id').lean().then(sc =>
          sc.length ? Appeal.countDocuments({ score: { $in: sc.map(s => s._id) }, status: { $in: ['pending', 'under_review'] } }) : 0
        ),
        Attempt.countDocuments({ exam: { $in: examIds } }),
      ])
    : [0, 0, 0, 0, 0];

  return ok(res, {
    questionsCount,
    candidateCount,
    examsCount: exams.length,
    draftExams: exams.filter(e => e.status === 'draft').length,
    publishedExams: exams.filter(e => e.status === 'published').length,
    archivedExams: exams.filter(e => e.status === 'archived').length,
    upcomingExams: exams.filter(e => e.status === 'published' && e.scheduledStart && new Date(e.scheduledStart) > now).length,
    attemptCount,
    pendingReviewCount,
    readyToPublishCount,
    publishedScoreCount,
    openAppealsCount,
    recentExams: exams.slice(0, 5),
  });
}));

router.get('/candidates', run(async (req, res) => {
  const candidates = await User.find({ role: 'candidate', isActive: true })
    .select('name email')
    .sort({ name: 1 })
    .lean();
  return ok(res, candidates);
}));

router.get('/questions', run(async (req, res) => {
  const filter = { ...owner(req) };
  if (req.query.includeArchived !== 'true') {
    filter.archivedAt = null;
  }
  for (const [key, values] of [['difficulty', difficulties], ['type', types], ['category', null], ['subject', null]]) {
    const v = req.query[key];
    if (v === undefined) continue;
    if (typeof v !== 'string' || !v.trim() || v.length > 100 || (values && !values.includes(v))) throw new AppError('Invalid ' + key, 400);
    filter[key] = v;
  }
  const search = req.query.q;
  if (search !== undefined) {
    if (typeof search !== 'string' || search.length > 100) throw new AppError('Invalid search', 400);
    const pattern = search.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    if (pattern) filter.$or = [{ title: { $regex: pattern, $options: 'i' } }, { prompt: { $regex: pattern, $options: 'i' } }];
  }
  return listing(req, res, Question, filter);
}));

router.post('/questions', run(async (req, res) => ok(res, await Question.create({ ...questionInput(req.body || {}), createdBy: req.user._id }), 201)));
router.get('/questions/:id', run(async (req, res) => ok(res, (await Question.findOne({ ...row(req), archivedAt: null })) || missing())));
router.put('/questions/:id', run(async (req, res) => ok(res, (await Question.findOneAndUpdate({ ...row(req), archivedAt: null }, { $set: questionInput(req.body || {}) }, { new: true, runValidators: true })) || missing())));
router.delete('/questions/:id', run(async (req, res) => {
  const changed = await Question.findOneAndUpdate({ ...row(req), archivedAt: null }, { $set: { archivedAt: new Date() } });
  if (!changed) missing();
  res.status(204).end();
}));

async function validateAllowedCandidates(candidateIds) {
  if (!candidateIds || candidateIds.length === 0) return candidateIds;
  const count = await User.countDocuments({ _id: { $in: candidateIds }, role: 'candidate', isActive: true });
  if (count !== candidateIds.length) {
    throw new AppError('One or more assigned candidates are invalid or inactive', 400);
  }
  return candidateIds;
}

async function blueprint(req) {
  const parsed = parseExamDraftEntries(req.body || {});
  if (parsed.allowedCandidates) {
    await validateAllowedCandidates(parsed.allowedCandidates);
  }

  const refIds = parsed.entries
    .filter(e => e.kind === 'ref')
    .map(e => e.question);
  const existingInlineIds = parsed.entries
    .filter(e => e.kind === 'inline' && e.existingQuestionId)
    .map(e => e.existingQuestionId);

  const lookupIds = [...new Set([...refIds, ...existingInlineIds])];
  const existingDocs = lookupIds.length
    ? await Question.find({ _id: { $in: lookupIds }, ...owner(req), archivedAt: null }).lean()
    : [];
  const existingMap = new Map(existingDocs.map(d => [String(d._id), d]));

  let computedTotal = 0;
  for (const entry of parsed.entries) {
    if (entry.kind === 'ref') {
      const q = existingMap.get(entry.question);
      if (!q) throw new AppError('One or more questions are unavailable', 400);
      const awarded = entry.marksOverride ?? q.marks;
      if (q.negativeMarks > awarded) throw new AppError('Mark override cannot be below the question penalty', 400);
      computedTotal += awarded;
    } else {
      if (entry.existingQuestionId && !existingMap.has(entry.existingQuestionId)) {
        throw new AppError('One or more questions are unavailable', 400);
      }
      const awarded = entry.marksOverride ?? entry.questionData.marks;
      if (entry.questionData.negativeMarks > awarded) throw new AppError('Mark override cannot be below the question penalty', 400);
      computedTotal += awarded;
    }
  }
  if (parsed.passingMarks > round(computedTotal)) {
    throw new AppError('Passing marks cannot exceed total marks', 400);
  }

  const resolvedQuestionsList = [...existingDocs];
  const normalizedEntries = [];

  for (const entry of parsed.entries) {
    if (entry.kind === 'ref') {
      normalizedEntries.push({
        question: entry.question,
        order: entry.order,
        marksOverride: entry.marksOverride,
      });
    } else if (entry.existingQuestionId) {
      const updated = await Question.findOneAndUpdate(
        { _id: entry.existingQuestionId, ...owner(req), archivedAt: null },
        { $set: entry.questionData },
        { new: true, runValidators: true }
      ).lean();
      if (!updated) throw new AppError('One or more questions are unavailable', 400);
      const idx = resolvedQuestionsList.findIndex(q => String(q._id) === String(updated._id));
      if (idx >= 0) resolvedQuestionsList[idx] = updated;
      else resolvedQuestionsList.push(updated);
      normalizedEntries.push({
        question: String(updated._id),
        order: entry.order,
        marksOverride: entry.marksOverride,
      });
    } else {
      const created = await Question.create({
        ...entry.questionData,
        createdBy: req.user._id,
      });
      const createdObj = created.toObject();
      resolvedQuestionsList.push(createdObj);
      normalizedEntries.push({
        question: String(created._id),
        order: entry.order,
        marksOverride: entry.marksOverride,
      });
    }
  }

  const examData = {
    title: parsed.title,
    description: parsed.description,
    subject: parsed.subject,
    durationMinutes: parsed.durationMinutes,
    passingMarks: parsed.passingMarks,
    questions: normalizedEntries,
    ...(parsed.scheduledStart !== undefined ? { scheduledStart: parsed.scheduledStart } : {}),
    ...(parsed.scheduledEnd !== undefined ? { scheduledEnd: parsed.scheduledEnd } : {}),
    ...(parsed.allowedCandidates !== undefined ? { allowedCandidates: parsed.allowedCandidates } : {}),
  };

  return buildBlueprint(examData, resolvedQuestionsList);
}

router.get('/exams', run((req, res) => listing(req, res, Exam, owner(req))));
router.get('/exams/:id', run(async (req, res) => ok(res, (await Exam.findOne(row(req))) || missing())));
router.post('/exams', run(async (req, res) => {
  const created = await Exam.create({ ...await blueprint(req), createdBy: req.user._id, status: 'draft' });
  await recordAuditLog({
    actor: req.user,
    action: 'EXAM_CREATED',
    targetType: 'Exam',
    targetId: created._id,
    summary: `Created draft exam "${created.title}" (${created.questions.length} questions)`,
    req,
  });
  return ok(res, publicExam(created), 201);
}));
router.put('/exams/:id', run(async (req, res) => {
  const current = await Exam.findOne(row(req)).lean();
  if (!current) missing();
  if (current.status !== 'draft') throw new AppError('Only draft exams are editable', 409);
  const doc = await Exam.findOneAndUpdate({ ...row(req), status: 'draft', updatedAt: current.updatedAt }, { $set: await blueprint(req) }, { new: true, runValidators: true });
  if (!doc) throw new AppError('Exam changed; refresh before editing', 409);
  return ok(res, publicExam(doc));
}));
router.delete('/exams/:id', run(async (req, res) => {
  const current = await Exam.findOne(row(req)).lean();
  if (!current) missing();
  if (current.status !== 'draft') throw new AppError('Only draft exams can be deleted', 409);
  await Exam.deleteOne({ _id: current._id });
  res.status(204).end();
}));
router.patch('/exams/:id/candidates', run(async (req, res) => {
  const allowedCandidates = await validateAllowedCandidates(candidateIdList(req.body?.allowedCandidates ?? []));
  const doc = await Exam.findOneAndUpdate(row(req), { $set: { allowedCandidates } }, { new: true });
  if (!doc) missing();
  return ok(res, publicExam(doc));
}));
router.patch('/exams/:id/schedule', run(async (req, res) => {
  const current = await Exam.findOne(row(req));
  if (!current) missing();
  if (current.status === 'archived') {
    throw new AppError('Archived exams cannot be rescheduled', 409);
  }
  const schedule = parseScheduleWindow({
    scheduledStart: req.body?.scheduledStart !== undefined ? req.body.scheduledStart : current.scheduledStart,
    scheduledEnd: req.body?.scheduledEnd !== undefined ? req.body.scheduledEnd : current.scheduledEnd,
  });
  if (schedule.scheduledStart !== undefined) current.scheduledStart = schedule.scheduledStart;
  if (schedule.scheduledEnd !== undefined) current.scheduledEnd = schedule.scheduledEnd;
  await current.save();
  await recordAuditLog({
    actor: req.user,
    action: 'EXAM_SCHEDULE_UPDATED',
    targetType: 'Exam',
    targetId: current._id,
    summary: `Updated schedule window for exam "${current.title}"`,
    req,
  });
  return ok(res, publicExam(current));
}));
router.post('/exams/:id/publish', run(async (req, res) => {
  const current = await Exam.findOne(row(req)).select('+gradingBlueprint');
  if (!current) missing();
  if (current.status === 'archived') {
    throw new AppError('Archived exams cannot be published', 409);
  }
  if (!Array.isArray(current.gradingBlueprint) || current.gradingBlueprint.length === 0) {
    throw new AppError('Add at least one question before publishing this exam', 400);
  }
  if (req.body?.allowedCandidates !== undefined) {
    current.allowedCandidates = await validateAllowedCandidates(candidateIdList(req.body.allowedCandidates));
  }
  if (req.body?.scheduledStart !== undefined || req.body?.scheduledEnd !== undefined) {
    const schedule = parseScheduleWindow({
      scheduledStart: req.body?.scheduledStart !== undefined ? req.body.scheduledStart : current.scheduledStart,
      scheduledEnd: req.body?.scheduledEnd !== undefined ? req.body.scheduledEnd : current.scheduledEnd,
    });
    if (schedule.scheduledStart !== undefined) current.scheduledStart = schedule.scheduledStart;
    if (schedule.scheduledEnd !== undefined) current.scheduledEnd = schedule.scheduledEnd;
  }
  current.status = 'published';
  await current.save();
  await recordAuditLog({
    actor: req.user,
    action: 'EXAM_PUBLISHED',
    targetType: 'Exam',
    targetId: current._id,
    summary: `Published exam "${current.title}" (${current.allowedCandidates.length} candidates)`,
    req,
  });
  return ok(res, publicExam(current));
}));
router.post('/exams/:id/unpublish', run(async (req, res) => {
  const current = await Exam.findOne(row(req));
  if (!current) missing();
  if (current.status !== 'published') {
    throw new AppError('Only published exams can be unpublished back to draft', 409);
  }
  const existingAttempts = await Attempt.countDocuments({ exam: current._id });
  if (existingAttempts > 0) {
    throw new AppError('Cannot revert an exam with existing candidate attempts to draft. Archive it instead.', 409);
  }
  current.status = 'draft';
  await current.save();
  await recordAuditLog({
    actor: req.user,
    action: 'EXAM_UNPUBLISHED',
    targetType: 'Exam',
    targetId: current._id,
    summary: `Unpublished exam "${current.title}" back to draft`,
    req,
  });
  return ok(res, publicExam(current));
}));
router.post('/exams/:id/archive', run(async (req, res) => {
  const current = await Exam.findOne(row(req));
  if (!current) missing();
  if (current.status === 'archived') {
    return ok(res, publicExam(current));
  }
  current.status = 'archived';
  await current.save();
  await recordAuditLog({
    actor: req.user,
    action: 'EXAM_ARCHIVED',
    targetType: 'Exam',
    targetId: current._id,
    summary: `Archived exam "${current.title}"`,
    req,
  });
  return ok(res, publicExam(current));
}));

module.exports = router;
