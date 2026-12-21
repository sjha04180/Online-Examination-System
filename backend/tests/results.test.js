const test = require('node:test');
const assert = require('node:assert/strict');
const mongoose = require('mongoose');

const {
  validateReviewInput,
  validateRemarks,
  calculateScoreTotals,
  assertStaffCanAccessExam,
  isScorePublished,
  isDescriptiveAnswerReviewed,
  sanitizeScoreSummary,
  getResultByAttemptId,
} = require('../services/scoreService');
const {
  validateAppealCreationInput,
  validateAppealReviewInput,
  reviewAppeal,
} = require('../services/appealService');
const Appeal = require('../models/Appeal');
const Attempt = require('../models/Attempt');
const Exam = require('../models/Exam');
const Score = require('../models/Score');
const Answer = require('../models/Answer');
const User = require('../models/User');

function makeBlueprint() {
  return [
    {
      question: '111111111111111111111111',
      order: 1,
      title: 'MCQ Q',
      prompt: 'Choose one.',
      type: 'mcq',
      marks: 4,
      negativeMarks: 1,
      options: [
        { text: 'A', isCorrect: true },
        { text: 'B', isCorrect: false },
      ],
    },
    {
      question: '222222222222222222222222',
      order: 2,
      title: 'TF Q',
      prompt: 'True or false.',
      type: 'true_false',
      marks: 2,
      negativeMarks: 0,
      options: [
        { text: 'True', isCorrect: true },
        { text: 'False', isCorrect: false },
      ],
    },
    {
      question: '333333333333333333333333',
      order: 3,
      title: 'Descriptive Q',
      prompt: 'Explain ACID.',
      type: 'descriptive',
      marks: 10,
      negativeMarks: 0,
      options: [],
    },
  ];
}

function leanQuery(value) {
  return {
    select() {
      return this;
    },
    sort() {
      return this;
    },
    async lean() {
      return value;
    },
  };
}

test('validateReviewInput enforces bounds, numeric type, decimals, and feedback length', () => {
  const valid = validateReviewInput({ marksAwarded: 7.5, feedback: '  Good answer  ' }, 10);
  assert.deepEqual(valid, {
    marksAwarded: 7.5,
    feedback: 'Good answer',
    confirmOverride: false,
    expectedUpdatedAt: null,
  });

  assert.throws(() => validateReviewInput({ marksAwarded: -0.5 }, 10), {
    statusCode: 400,
    code: 'MARKS_OUT_OF_RANGE',
  });
  assert.throws(() => validateReviewInput({ marksAwarded: 10.01 }, 10), {
    statusCode: 400,
    code: 'MARKS_OUT_OF_RANGE',
  });
  assert.throws(() => validateReviewInput({ marksAwarded: '8' }, 10), {
    statusCode: 400,
  });
  assert.throws(() => validateReviewInput({ marksAwarded: 5.123 }, 10), {
    statusCode: 400,
  });
  assert.throws(() => validateReviewInput({ marksAwarded: Number.NaN }, 10), {
    statusCode: 400,
  });
  assert.throws(() => validateReviewInput({ marksAwarded: 5, feedback: 'x'.repeat(2001) }, 10), {
    statusCode: 400,
  });
  assert.throws(() => validateReviewInput({ marksAwarded: 5, confirmOverride: 'yes' }, 10), {
    statusCode: 400,
  });
  assert.throws(() => validateRemarks('r'.repeat(2001)), { statusCode: 400 });
});

test('calculateScoreTotals handles pending descriptive, penalties, percentage clamping, and passing', () => {
  const bp = makeBlueprint();
  const now = new Date();

  // Objective wrong with penalty (-1), TF correct (+2), descriptive unreviewed
  const pending = calculateScoreTotals(
    bp,
    [
      { question: bp[0].question, marksAwarded: -1, evaluatedAt: now },
      { question: bp[1].question, marksAwarded: 2, evaluatedAt: now },
      { question: bp[2].question, textResponse: 'My essay', marksAwarded: 0, reviewStatus: 'pending_review' },
    ],
    8
  );
  assert.equal(pending.totalMarks, 16);
  assert.equal(pending.objectiveMarks, 1);
  assert.equal(pending.descriptiveMarks, 0);
  assert.equal(pending.obtainedMarks, 1);
  assert.equal(pending.manualPendingCount, 1);
  assert.equal(pending.passed, false);

  // All reviewed and passing
  const complete = calculateScoreTotals(
    bp,
    [
      { question: bp[0].question, marksAwarded: 4, evaluatedAt: now },
      { question: bp[1].question, marksAwarded: 2, evaluatedAt: now },
      {
        question: bp[2].question,
        marksAwarded: 8.5,
        reviewStatus: 'reviewed',
        evaluatedBy: new mongoose.Types.ObjectId(),
        evaluatedAt: now,
      },
    ],
    8
  );
  assert.equal(complete.manualPendingCount, 0);
  assert.equal(complete.obtainedMarks, 14.5);
  assert.equal(complete.percentage, 90.63);
  assert.equal(complete.passed, true);

  // Negative total percentage clamps to 0
  const negative = calculateScoreTotals(
    bp,
    [{ question: bp[0].question, marksAwarded: -1, evaluatedAt: now }],
    1
  );
  assert.equal(negative.obtainedMarks, -1);
  assert.equal(negative.percentage, 0);
  assert.equal(negative.passed, false);
});

test('assertStaffCanAccessExam enforces examiner ownership and admin override', () => {
  const ownerId = new mongoose.Types.ObjectId();
  const otherExaminerId = new mongoose.Types.ObjectId();
  const exam = { _id: new mongoose.Types.ObjectId(), createdBy: ownerId };

  assert.doesNotThrow(() => assertStaffCanAccessExam(exam, { _id: ownerId, role: 'examiner' }));
  assert.doesNotThrow(() => assertStaffCanAccessExam(exam, { _id: otherExaminerId, role: 'admin' }));
  assert.throws(() => assertStaffCanAccessExam(exam, { _id: otherExaminerId, role: 'examiner' }), {
    statusCode: 403,
  });
  assert.throws(() => assertStaffCanAccessExam(exam, { _id: ownerId, role: 'candidate' }), {
    statusCode: 403,
  });
});

test('validateAppealCreationInput and validateAppealReviewInput enforce rules', () => {
  const scoreId = String(new mongoose.Types.ObjectId());
  const created = validateAppealCreationInput({
    scoreId,
    reason: '  Please reconsider rubric criterion two.  ',
  });
  assert.equal(created.scoreId, scoreId.toLowerCase());
  assert.equal(created.reason, 'Please reconsider rubric criterion two.');

  assert.throws(() => validateAppealCreationInput({ reason: 'Missing score/attempt ID' }), {
    statusCode: 400,
  });
  assert.throws(() => validateAppealCreationInput({ scoreId, reason: 'Too short' }), {
    statusCode: 400,
  });
  assert.throws(() => validateAppealCreationInput({ scoreId, reason: 'a'.repeat(2001) }), {
    statusCode: 400,
  });

  // Under review allows empty notes
  assert.deepEqual(validateAppealReviewInput({ status: 'under_review' }), {
    status: 'under_review',
    resolutionNotes: '',
    adjustedMarks: null,
  });

  // Approving / rejecting requires notes
  assert.throws(() => validateAppealReviewInput({ status: 'approved', resolutionNotes: '   ' }), {
    statusCode: 400,
  });
  assert.throws(() => validateAppealReviewInput({ status: 'rejected' }), {
    statusCode: 400,
  });
  // adjustedMarks disallowed on reject
  assert.throws(
    () => validateAppealReviewInput({ status: 'rejected', resolutionNotes: 'No change', adjustedMarks: 5 }),
    { statusCode: 400 }
  );
  // valid approval with adjustedMarks
  assert.deepEqual(
    validateAppealReviewInput({ status: 'approved', resolutionNotes: 'Added 2 marks', adjustedMarks: 8.5 }),
    { status: 'approved', resolutionNotes: 'Added 2 marks', adjustedMarks: 8.5 }
  );
});

test('getResultByAttemptId blocks unpublished results and other candidates', async (t) => {
  const ownerId = new mongoose.Types.ObjectId();
  const intruderId = new mongoose.Types.ObjectId();
  const examId = new mongoose.Types.ObjectId();
  const attemptId = new mongoose.Types.ObjectId();

  const origAttemptFindById = Attempt.findById;
  const origExamFindById = Exam.findById;
  const origScoreFindOne = Score.findOne;
  const origAnswerFind = Answer.find;
  const origUserFind = User.find;
  t.after(() => {
    Attempt.findById = origAttemptFindById;
    Exam.findById = origExamFindById;
    Score.findOne = origScoreFindOne;
    Answer.find = origAnswerFind;
    User.find = origUserFind;
  });

  Attempt.findById = () =>
    leanQuery({ _id: attemptId, exam: examId, candidate: ownerId, status: 'evaluated' });
  Exam.findById = () =>
    leanQuery({
      _id: examId,
      title: 'Demo',
      createdBy: new mongoose.Types.ObjectId(),
      totalMarks: 16,
      passingMarks: 8,
      gradingBlueprint: makeBlueprint(),
    });
  Score.findOne = () =>
    leanQuery({
      _id: new mongoose.Types.ObjectId(),
      attempt: attemptId,
      exam: examId,
      candidate: ownerId,
      status: 'ready_to_publish',
      publishedAt: null,
      totalMarks: 16,
      obtainedMarks: 14,
    });
  Answer.find = () => leanQuery([]);
  User.find = () => leanQuery([]);

  // Intruder candidate rejected
  await assert.rejects(() => getResultByAttemptId(String(attemptId), { _id: intruderId, role: 'candidate' }), {
    statusCode: 403,
  });

  // Owner candidate blocked before publish
  await assert.rejects(() => getResultByAttemptId(String(attemptId), { _id: ownerId, role: 'candidate' }), {
    statusCode: 409,
    code: 'RESULT_NOT_PUBLISHED',
  });

  // Published result visible to owner and omits correctAnswer / isCorrect option flags
  Score.findOne = () =>
    leanQuery({
      _id: new mongoose.Types.ObjectId(),
      attempt: attemptId,
      exam: examId,
      candidate: ownerId,
      status: 'published',
      publishedAt: new Date(),
      totalMarks: 16,
      obtainedMarks: 14,
      percentage: 87.5,
      passed: true,
    });

  const res = await getResultByAttemptId(String(attemptId), { _id: ownerId, role: 'candidate' });
  assert.equal(res.score.obtainedMarks, 14);
  assert.equal(res.breakdown[0].correctAnswer, undefined);
  assert.equal(res.breakdown[0].options[0].isCorrect, undefined);
  assert.equal(isScorePublished(res.score), true);
  assert.equal(isDescriptiveAnswerReviewed({ reviewStatus: 'reviewed' }), true);
  assert.equal(isDescriptiveAnswerReviewed({ reviewStatus: 'pending_review' }), false);
  assert.equal(sanitizeScoreSummary(null), null);
});

test('reviewAppeal locks appeal before mutating Answer or Score on concurrent conflict', async (t) => {
  const staffId = new mongoose.Types.ObjectId();
  const examId = new mongoose.Types.ObjectId();
  const scoreId = new mongoose.Types.ObjectId();
  const appealId = new mongoose.Types.ObjectId();
  const answerId = new mongoose.Types.ObjectId();
  const questionId = new mongoose.Types.ObjectId();

  const origAppealFindById = Appeal.findById;
  const origAppealFindOneAndUpdate = Appeal.findOneAndUpdate;
  const origScoreFindById = Score.findById;
  const origExamFindById = Exam.findById;
  const origAnswerFindById = Answer.findById;
  const origAnswerFindByIdAndUpdate = Answer.findByIdAndUpdate;
  const origScoreFindByIdAndUpdate = Score.findByIdAndUpdate;
  t.after(() => {
    Appeal.findById = origAppealFindById;
    Appeal.findOneAndUpdate = origAppealFindOneAndUpdate;
    Score.findById = origScoreFindById;
    Exam.findById = origExamFindById;
    Answer.findById = origAnswerFindById;
    Answer.findByIdAndUpdate = origAnswerFindByIdAndUpdate;
    Score.findByIdAndUpdate = origScoreFindByIdAndUpdate;
  });

  let answerMutated = false;
  let scoreMutated = false;

  Appeal.findById = () =>
    leanQuery({
      _id: appealId,
      score: scoreId,
      answer: answerId,
      status: 'pending',
      statusHistory: [],
    });
  Score.findById = () =>
    leanQuery({
      _id: scoreId,
      exam: examId,
      attempt: new mongoose.Types.ObjectId(),
      candidate: new mongoose.Types.ObjectId(),
      totalMarks: 10,
      obtainedMarks: 6,
      status: 'published',
    });
  Exam.findById = () =>
    leanQuery({
      _id: examId,
      createdBy: staffId,
      passingMarks: 4,
      gradingBlueprint: [{ question: questionId, type: 'descriptive', marks: 10, negativeMarks: 0 }],
    });
  Answer.findById = () => leanQuery({ _id: answerId, question: questionId, feedback: '' });
  Appeal.findOneAndUpdate = () => leanQuery(null);
  Answer.findByIdAndUpdate = () => {
    answerMutated = true;
    return leanQuery(null);
  };
  Score.findByIdAndUpdate = () => {
    scoreMutated = true;
    return leanQuery(null);
  };

  await assert.rejects(
    () =>
      reviewAppeal(
        String(appealId),
        { status: 'approved', resolutionNotes: 'Granted extra marks', adjustedMarks: 8 },
        { _id: staffId, role: 'examiner' }
      ),
    { statusCode: 409, code: 'APPEAL_ALREADY_RESOLVED' }
  );

  assert.equal(answerMutated, false);
  assert.equal(scoreMutated, false);
});
