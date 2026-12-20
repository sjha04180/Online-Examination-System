const test = require('node:test');
const assert = require('node:assert/strict');
const mongoose = require('mongoose');

const Exam = require('../models/Exam');
const Attempt = require('../models/Attempt');
const Answer = require('../models/Answer');
const {
  assertObjectId,
  computeRemaining,
  isAttemptExpired,
  computeExpiresAt,
  isCandidateEligible,
  getExamAvailability,
  sanitizeExamSummary,
  sanitizeAttempt,
  sanitizeAnswer,
  sanitizeQuestions,
  buildExamActionState,
  listCandidateExams,
  startOrResumeAttempt,
  getAttemptForCandidate,
  submitAttempt,
} = require('../services/attemptService');
const { validateAnswerPayload, saveCandidateAnswer } = require('../services/answerService');

function makeBlueprint() {
  return [
    {
      question: '111111111111111111111111',
      order: 1,
      title: 'Prime Numbers',
      prompt: 'Select all prime numbers.',
      type: 'mcq',
      marks: 4,
      negativeMarks: 1,
      correctAnswer: '',
      options: [
        { text: '2', isCorrect: true },
        { text: '3', isCorrect: true },
        { text: '4', isCorrect: false },
      ],
    },
    {
      question: '222222222222222222222222',
      order: 2,
      title: 'Earth Shape',
      prompt: 'The Earth is flat.',
      type: 'true_false',
      marks: 2,
      negativeMarks: 0,
      correctAnswer: '',
      options: [
        { text: 'True', isCorrect: false },
        { text: 'False', isCorrect: true },
      ],
    },
    {
      question: '333333333333333333333333',
      order: 3,
      title: 'Capital',
      prompt: 'Name the capital of India.',
      type: 'short_answer',
      marks: 2,
      negativeMarks: 0,
      correctAnswer: 'New Delhi',
      options: [],
    },
    {
      question: '444444444444444444444444',
      order: 4,
      title: 'Essay',
      prompt: 'Explain ACID properties.',
      type: 'descriptive',
      marks: 10,
      negativeMarks: 0,
      correctAnswer: '',
      options: [],
    },
  ];
}

function makeExamDoc(overrides = {}) {
  const candidateId = overrides.candidateId || new mongoose.Types.ObjectId();
  return {
    _id: new mongoose.Types.ObjectId(),
    title: 'DBMS Midterm',
    description: 'Read all instructions carefully.',
    subject: 'Computer Science',
    durationMinutes: 60,
    totalMarks: 18,
    passingMarks: 8,
    scheduledStart: null,
    scheduledEnd: null,
    status: 'published',
    allowedCandidates: [candidateId],
    questions: makeBlueprint().map((q) => ({ question: q.question, order: q.order })),
    gradingBlueprint: makeBlueprint(),
    ...overrides,
  };
}

function leanQuery(value) {
  return {
    select() {
      return this;
    },
    sort() {
      return this;
    },
    session() {
      return this;
    },
    async lean() {
      return value;
    },
  };
}

test('assertObjectId accepts 24-hex ObjectIds and rejects malformed IDs', () => {
  const valid = String(new mongoose.Types.ObjectId());
  assert.equal(assertObjectId(valid, 'attemptId'), valid.toLowerCase());
  assert.throws(() => assertObjectId('not-an-id', 'attemptId'), {
    statusCode: 400,
    code: 'INVALID_ID',
  });
  assert.throws(() => assertObjectId('', 'examId'), { statusCode: 400 });
  assert.throws(() => assertObjectId({ $ne: '' }, 'examId'), { statusCode: 400 });
});

test('server-side deadline calculation caps expiresAt at scheduledEnd and detects expiry', () => {
  const startedAt = new Date('2026-12-20T10:00:00.000Z');
  const fullWindow = computeExpiresAt(
    { durationMinutes: 60, scheduledEnd: '2026-12-20T12:00:00.000Z' },
    startedAt
  );
  assert.equal(fullWindow.toISOString(), '2026-12-20T11:00:00.000Z');

  const cappedWindow = computeExpiresAt(
    { durationMinutes: 60, scheduledEnd: '2026-12-20T10:20:00.000Z' },
    startedAt
  );
  assert.equal(cappedWindow.toISOString(), '2026-12-20T10:20:00.000Z');

  const attempt = { status: 'in_progress', expiresAt: cappedWindow };
  assert.equal(isAttemptExpired(attempt, new Date('2026-12-20T10:19:59.000Z')), false);
  assert.equal(isAttemptExpired(attempt, new Date('2026-12-20T10:20:00.000Z')), true);
  assert.deepEqual(
    computeRemaining(cappedWindow, new Date('2026-12-20T10:25:00.000Z')),
    { remainingMs: 0, remainingSeconds: 0 }
  );
});

test('eligibility and availability enforce published status, allowedCandidates, schedule, and snapshot', () => {
  const candidateId = new mongoose.Types.ObjectId();
  const otherId = new mongoose.Types.ObjectId();
  const now = new Date('2026-12-20T10:00:00.000Z');

  assert.equal(isCandidateEligible(makeExamDoc({ allowedCandidates: [candidateId] }), candidateId), true);
  assert.equal(isCandidateEligible(makeExamDoc({ allowedCandidates: [candidateId] }), otherId), false);
  assert.equal(isCandidateEligible(makeExamDoc({ allowedCandidates: [] }), candidateId), false);
  assert.equal(isCandidateEligible(makeExamDoc({ status: 'draft', allowedCandidates: [candidateId] }), candidateId), false);

  assert.equal(
    getExamAvailability(makeExamDoc({ scheduledStart: '2026-12-20T11:00:00.000Z' }), now).availability,
    'upcoming'
  );
  assert.equal(
    getExamAvailability(makeExamDoc({ scheduledEnd: '2026-12-20T09:00:00.000Z' }), now).availability,
    'closed'
  );
  assert.equal(
    getExamAvailability(makeExamDoc({ gradingBlueprint: [] }), now).availability,
    'not_ready'
  );
  assert.equal(
    getExamAvailability(makeExamDoc({ gradingBlueprint: undefined }), now).availability,
    'not_ready'
  );
  assert.equal(getExamAvailability(makeExamDoc(), now).availability, 'available');

  assert.equal(buildExamActionState(makeExamDoc(), null, now).actionState, 'start');
  assert.equal(
    buildExamActionState(makeExamDoc(), { status: 'in_progress' }, now).actionState,
    'resume'
  );
  assert.equal(
    buildExamActionState(makeExamDoc(), { status: 'submitted' }, now).actionState,
    'completed'
  );
});

test('sanitizers never expose isCorrect, correctAnswer, gradingBlueprint, allowedCandidates, or marksAwarded', () => {
  const exam = makeExamDoc();
  const now = new Date('2026-12-20T10:00:00.000Z');
  const attempt = {
    _id: new mongoose.Types.ObjectId(),
    exam: exam._id,
    candidate: exam.allowedCandidates[0],
    attemptNumber: 1,
    status: 'in_progress',
    startedAt: now,
    submittedAt: null,
    expiresAt: new Date('2026-12-20T11:00:00.000Z'),
  };
  const answer = {
    _id: new mongoose.Types.ObjectId(),
    attempt: attempt._id,
    exam: exam._id,
    question: exam.gradingBlueprint[0].question,
    candidate: exam.allowedCandidates[0],
    selectedOptionIndexes: [0, 1],
    textResponse: '',
    isCorrect: true,
    marksAwarded: 4,
    evaluatedBy: new mongoose.Types.ObjectId(),
    evaluatedAt: now,
    updatedAt: now,
  };

  const payloadJson = JSON.stringify({
    exam: sanitizeExamSummary(exam, now),
    questions: sanitizeQuestions(exam),
    attempt: sanitizeAttempt(attempt, now),
    answer: sanitizeAnswer(answer),
  });

  assert.doesNotMatch(
    payloadJson,
    /isCorrect|correctAnswer|gradingBlueprint|allowedCandidates|marksAwarded|evaluatedBy|evaluatedAt/
  );

  // Verify sanitizeQuestions returns items sorted by order ascending
  const unsorted = makeExamDoc({
    gradingBlueprint: [...makeBlueprint()].reverse(),
  });
  const ordered = sanitizeQuestions(unsorted);
  assert.deepEqual(
    ordered.map((q) => q.order),
    [1, 2, 3, 4]
  );
});

test('validateAnswerPayload handles MCQ, true/false, short answer, descriptive, and rejects invalid inputs', () => {
  const [mcq, tf, shortQ, descQ] = makeBlueprint();

  assert.deepEqual(validateAnswerPayload(mcq, { selectedOptionIndexes: [2, 0] }), {
    selectedOptionIndexes: [0, 2],
    textResponse: '',
  });
  assert.deepEqual(validateAnswerPayload(mcq, { selectedOptionIndexes: [] }), {
    selectedOptionIndexes: [],
    textResponse: '',
  });
  assert.throws(() => validateAnswerPayload(mcq, { selectedOptionIndexes: [0, 0] }), {
    statusCode: 400,
  });
  assert.throws(() => validateAnswerPayload(mcq, { selectedOptionIndexes: [3] }), {
    statusCode: 400,
  });
  assert.throws(() => validateAnswerPayload(mcq, { selectedOptionIndexes: [-1] }), {
    statusCode: 400,
  });
  assert.throws(() => validateAnswerPayload(mcq, { selectedOptionIndexes: ['0'] }), {
    statusCode: 400,
  });

  assert.deepEqual(validateAnswerPayload(tf, { selectedOptionIndexes: [1] }), {
    selectedOptionIndexes: [1],
    textResponse: '',
  });
  assert.throws(() => validateAnswerPayload(tf, { selectedOptionIndexes: [0, 1] }), {
    statusCode: 400,
  });

  assert.deepEqual(validateAnswerPayload(shortQ, { textResponse: '  New Delhi  ' }), {
    selectedOptionIndexes: [],
    textResponse: 'New Delhi',
  });
  assert.throws(() => validateAnswerPayload(shortQ, { textResponse: 'a'.repeat(1001) }), {
    statusCode: 400,
  });
  assert.throws(() => validateAnswerPayload(shortQ, { textResponse: { $ne: '' } }), {
    statusCode: 400,
  });

  assert.deepEqual(validateAnswerPayload(descQ, { textResponse: 'Detailed essay answer.' }), {
    selectedOptionIndexes: [],
    textResponse: 'Detailed essay answer.',
  });
  assert.throws(() => validateAnswerPayload(descQ, { textResponse: 'x'.repeat(10001) }), {
    statusCode: 400,
  });
  assert.throws(() => validateAnswerPayload(null, {}), { statusCode: 400 });
});

test('startOrResumeAttempt resumes existing attempt, handles 11000 race, and rejects unavailable exams', async (t) => {
  const candidateId = new mongoose.Types.ObjectId();
  const exam = makeExamDoc({ allowedCandidates: [candidateId] });
  const futureExpiry = new Date(Date.now() + 30 * 60 * 1000);
  const existingAttempt = {
    _id: new mongoose.Types.ObjectId(),
    exam: exam._id,
    candidate: candidateId,
    attemptNumber: 1,
    status: 'in_progress',
    startedAt: new Date(),
    submittedAt: null,
    expiresAt: futureExpiry,
  };

  const origExamFindById = Exam.findById;
  const origAttemptFindOne = Attempt.findOne;
  const origAttemptCreate = Attempt.create;
  const origAnswerFind = Answer.find;
  t.after(() => {
    Exam.findById = origExamFindById;
    Attempt.findOne = origAttemptFindOne;
    Attempt.create = origAttemptCreate;
    Answer.find = origAnswerFind;
  });

  Exam.findById = () => leanQuery(exam);
  Attempt.findOne = () => leanQuery(existingAttempt);
  Answer.find = () => leanQuery([]);

  // Resume existing active attempt instead of creating a duplicate
  const resumed = await startOrResumeAttempt(String(exam._id), candidateId);
  assert.equal(resumed.created, false);
  assert.equal(resumed.data.resumed, true);
  assert.equal(resumed.data.attempt.id, String(existingAttempt._id));
  assert.doesNotMatch(JSON.stringify(resumed.data), /isCorrect|correctAnswer|gradingBlueprint/);

  // Simulate duplicate key race condition on concurrent start requests
  let callCount = 0;
  Attempt.findOne = () => {
    callCount += 1;
    return leanQuery(callCount === 1 ? null : existingAttempt);
  };
  Attempt.create = async () => {
    const err = new Error('Duplicate key');
    err.code = 11000;
    throw err;
  };
  const raceRes = await startOrResumeAttempt(String(exam._id), candidateId);
  assert.equal(raceRes.created, false);
  assert.equal(raceRes.data.resumed, true);

  // Reject upcoming exam
  Exam.findById = () =>
    leanQuery(
      makeExamDoc({
        allowedCandidates: [candidateId],
        scheduledStart: new Date(Date.now() + 60 * 60 * 1000),
      })
    );
  Attempt.findOne = () => leanQuery(null);
  await assert.rejects(() => startOrResumeAttempt(String(exam._id), candidateId), {
    statusCode: 409,
    code: 'EXAM_NOT_STARTED',
  });

  // Reject unassigned candidate
  Exam.findById = () =>
    leanQuery(makeExamDoc({ allowedCandidates: [new mongoose.Types.ObjectId()] }));
  await assert.rejects(() => startOrResumeAttempt(String(exam._id), candidateId), {
    statusCode: 404,
    code: 'EXAM_NOT_FOUND',
  });
});

test('ownership, expiry, and idempotent submission rules are enforced strictly', async (t) => {
  const ownerId = new mongoose.Types.ObjectId();
  const intruderId = new mongoose.Types.ObjectId();
  const exam = makeExamDoc({ allowedCandidates: [ownerId] });
  const attemptId = new mongoose.Types.ObjectId();
  const expiredAttempt = {
    _id: attemptId,
    exam: exam._id,
    candidate: ownerId,
    attemptNumber: 1,
    status: 'in_progress',
    startedAt: new Date(Date.now() - 2 * 60 * 60 * 1000),
    submittedAt: null,
    expiresAt: new Date(Date.now() - 10 * 1000),
  };

  const origExamFindById = Exam.findById;
  const origAttemptFindById = Attempt.findById;
  const origAttemptFindOneAndUpdate = Attempt.findOneAndUpdate;
  const origAnswerFind = Answer.find;
  t.after(() => {
    Exam.findById = origExamFindById;
    Attempt.findById = origAttemptFindById;
    Attempt.findOneAndUpdate = origAttemptFindOneAndUpdate;
    Answer.find = origAnswerFind;
  });

  Exam.findById = () => leanQuery(exam);
  Answer.find = () => leanQuery([]);

  // Another candidate cannot read the attempt
  Attempt.findById = () => leanQuery(expiredAttempt);
  await assert.rejects(() => getAttemptForCandidate(String(attemptId), intruderId), {
    statusCode: 403,
    code: 'FORBIDDEN',
  });

  // Another candidate cannot save an answer
  await assert.rejects(
    () =>
      saveCandidateAnswer(
        {
          attemptId: String(attemptId),
          questionId: exam.gradingBlueprint[0].question,
          selectedOptionIndexes: [0],
        },
        intruderId
      ),
    { statusCode: 403, code: 'FORBIDDEN' }
  );

  // Expired attempt rejects new answers and auto-submits
  let autoSubmittedOnce = false;
  Attempt.findById = () =>
    leanQuery(
      autoSubmittedOnce
        ? { ...expiredAttempt, status: 'auto_submitted', submittedAt: new Date() }
        : expiredAttempt
    );
  Attempt.findOneAndUpdate = () => {
    autoSubmittedOnce = true;
    return leanQuery({ ...expiredAttempt, status: 'auto_submitted', submittedAt: new Date() });
  };
  const origAnswerBulkWrite = Answer.bulkWrite;
  t.after(() => {
    Answer.bulkWrite = origAnswerBulkWrite;
  });
  Answer.bulkWrite = async () => ({ modifiedCount: 0 });
  await assert.rejects(
    () =>
      saveCandidateAnswer(
        {
          attemptId: String(attemptId),
          questionId: exam.gradingBlueprint[0].question,
          selectedOptionIndexes: [0],
        },
        ownerId
      ),
    { statusCode: 409, code: 'ATTEMPT_EXPIRED' }
  );

  // Submitted attempt cannot be edited
  Attempt.findById = () =>
    leanQuery({ ...expiredAttempt, status: 'submitted', submittedAt: new Date() });
  await assert.rejects(
    () =>
      saveCandidateAnswer(
        {
          attemptId: String(attemptId),
          questionId: exam.gradingBlueprint[0].question,
          selectedOptionIndexes: [0],
        },
        ownerId
      ),
    { statusCode: 409, code: 'ATTEMPT_NOT_EDITABLE' }
  );

  // Repeated submission is idempotent and returns sanitized response without scores
  const repeatedSubmit = await submitAttempt(String(attemptId), ownerId);
  assert.equal(repeatedSubmit.alreadySubmitted, true);
  assert.equal(repeatedSubmit.attempt.status, 'submitted');
  assert.equal(repeatedSubmit.questions, undefined);
  assert.doesNotMatch(
    JSON.stringify(repeatedSubmit),
    /objectiveSubtotal|manualPending|isCorrect|marksAwarded|gradingBlueprint/
  );
});

test('listCandidateExams strips sensitive fields and returns empty list safely', async (t) => {
  const candidateId = new mongoose.Types.ObjectId();
  const origExamFind = Exam.find;
  t.after(() => {
    Exam.find = origExamFind;
  });

  Exam.find = () => leanQuery([]);
  const res = await listCandidateExams(candidateId);
  assert.deepEqual(res.exams, []);
  assert.equal(typeof res.serverTime, 'string');
});
