const test = require('node:test');
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');

const uri = process.env.ATTEMPT_TEST_MONGO_URI;

test(
  'candidate examination API end-to-end on disposable local MongoDB',
  { skip: !uri },
  async (t) => {
    if (!/^mongodb:\/\/(127\.0\.0\.1|localhost):\d+\/?$/.test(uri)) {
      throw new Error(
        'Use a disposable local MongoDB server, not the shared team database'
      );
    }

    process.env.NODE_ENV = 'test';
    process.env.JWT_SECRET = 'disposable-attempt-integration-test-secret-32chars!';

    const mongoose = require('mongoose');
    const app = require('../server');
    const { signToken } = require('../utils/jwt');
    const User = require('../models/User');
    const Question = require('../models/Question');
    const Exam = require('../models/Exam');
    const Attempt = require('../models/Attempt');
    const Answer = require('../models/Answer');
    const { buildBlueprint } = require('../services/authoringRules');

    await mongoose.connect(uri, {
      dbName: 'attempt_test_' + randomUUID().replaceAll('-', ''),
    });
    t.after(async () => {
      await mongoose.connection.dropDatabase();
      await mongoose.disconnect();
    });

    const server = app.listen(0, '127.0.0.1');
    t.after(() => {
      server.closeAllConnections?.();
      server.close();
    });
    if (!server.listening) {
      await new Promise((resolve) => server.once('listening', resolve));
    }

    const baseUrl = `http://127.0.0.1:${server.address().port}/api`;

    async function makeActor(role, tag) {
      const user = await User.create({
        role,
        name: `User ${tag}`,
        email: `${tag}@example.test`,
        password: 'dev-test-password',
      });
      return { id: user._id, idStr: user.id, token: signToken({ id: user.id, role }) };
    }

    async function api(method, path, actor, body, expectedStatus) {
      const res = await fetch(`${baseUrl}${path}`, {
        method,
        headers: {
          'Content-Type': 'application/json',
          ...(actor ? { Authorization: `Bearer ${actor.token}` } : {}),
        },
        body: body !== undefined ? JSON.stringify(body) : undefined,
      });
      const json = await res.json();
      assert.equal(res.status, expectedStatus, `${method} ${path}: ${JSON.stringify(json)}`);
      return json;
    }

    const [examiner, candidateA, candidateB] = await Promise.all([
      makeActor('examiner', 'ex'),
      makeActor('candidate', 'ca'),
      makeActor('candidate', 'cb'),
    ]);

    const qMcq = await Question.create({
      title: 'Primes',
      prompt: 'Choose all prime numbers.',
      type: 'mcq',
      marks: 4,
      negativeMarks: 1,
      options: [
        { text: '2', isCorrect: true },
        { text: '3', isCorrect: true },
        { text: '4', isCorrect: false },
      ],
      createdBy: examiner.id,
    });
    const qTf = await Question.create({
      title: 'Sky',
      prompt: 'The sky is blue on a clear day.',
      type: 'true_false',
      marks: 2,
      options: [
        { text: 'True', isCorrect: true },
        { text: 'False', isCorrect: false },
      ],
      createdBy: examiner.id,
    });
    const qDesc = await Question.create({
      title: 'Essay',
      prompt: 'Describe HTTP statelessness.',
      type: 'descriptive',
      marks: 5,
      createdBy: examiner.id,
    });

    const bp = buildBlueprint(
      {
        title: 'Networks Midterm',
        description: 'Answer all questions.',
        subject: 'Computer Networks',
        durationMinutes: 30,
        passingMarks: 5,
        questions: [
          { question: qMcq.id, order: 1, marksOverride: null },
          { question: qTf.id, order: 2, marksOverride: null },
          { question: qDesc.id, order: 3, marksOverride: null },
        ],
      },
      [qMcq.toObject(), qTf.toObject(), qDesc.toObject()]
    );

    const publishedExam = await Exam.create({
      ...bp,
      status: 'published',
      allowedCandidates: [candidateA.id],
      scheduledStart: new Date(Date.now() - 60_000),
      scheduledEnd: new Date(Date.now() + 3_600_000),
      createdBy: examiner.id,
    });

    const upcomingExam = await Exam.create({
      ...bp,
      title: 'Future Exam',
      status: 'published',
      allowedCandidates: [candidateA.id],
      scheduledStart: new Date(Date.now() + 3_600_000),
      scheduledEnd: new Date(Date.now() + 7_200_000),
      createdBy: examiner.id,
    });

    // Auth & RBAC checks
    await api('GET', '/attempts/exams', null, undefined, 401);
    await api('GET', '/attempts/exams', examiner, undefined, 403);

    // Candidate A sees only assigned published exams; Candidate B sees none
    const listA = await api('GET', '/attempts/exams', candidateA, undefined, 200);
    assert.equal(listA.data.exams.length, 2);
    assert.doesNotMatch(
      JSON.stringify(listA),
      /isCorrect|correctAnswer|gradingBlueprint|allowedCandidates/
    );
    const listB = await api('GET', '/attempts/exams', candidateB, undefined, 200);
    assert.equal(listB.data.exams.length, 0);

    // Candidate A cannot start upcoming exam
    await api('POST', '/attempts', candidateA, { examId: upcomingExam.id }, 409);

    // Candidate B cannot start exam assigned only to Candidate A
    await api('POST', '/attempts', candidateB, { examId: publishedExam.id }, 404);

    // Candidate A starts exam (ignores spoofed candidateId in body)
    const started = await api(
      'POST',
      '/attempts',
      candidateA,
      { examId: publishedExam.id, candidate: candidateB.id },
      201
    );
    const attemptId = started.data.attempt.id;
    assert.equal(started.data.questions.length, 3);
    assert.doesNotMatch(
      JSON.stringify(started),
      /isCorrect|correctAnswer|gradingBlueprint|allowedCandidates/
    );

    // Repeating start resumes the same attempt (no duplicate created)
    const resumed = await api('POST', '/attempts', candidateA, { examId: publishedExam.id }, 200);
    assert.equal(resumed.data.attempt.id, attemptId);
    assert.equal(resumed.data.resumed, true);
    assert.equal(await Attempt.countDocuments({ exam: publishedExam.id }), 1);

    // Candidate B cannot access Candidate A's attempt or save answers
    await api('GET', `/attempts/${attemptId}`, candidateB, undefined, 403);
    await api(
      'PUT',
      '/answers',
      candidateB,
      { attemptId, questionId: qMcq.id, selectedOptionIndexes: [0, 1] },
      403
    );

    // Save MCQ, true/false, and descriptive answers
    await api(
      'PUT',
      '/answers',
      candidateA,
      { attemptId, questionId: qMcq.id, selectedOptionIndexes: [1, 0] },
      200
    );
    await api(
      'PUT',
      '/answers',
      candidateA,
      { attemptId, questionId: qTf.id, selectedOptionIndexes: [0] },
      200
    );
    await api(
      'PUT',
      '/answers',
      candidateA,
      { attemptId, questionId: qDesc.id, textResponse: 'Each request is independent.' },
      200
    );

    // Refresh recovery restores saved answers and remaining time
    const recovered = await api('GET', `/attempts/${attemptId}`, candidateA, undefined, 200);
    assert.equal(recovered.data.answers.length, 3);
    assert.ok(recovered.data.attempt.remainingMs > 0);
    assert.doesNotMatch(
      JSON.stringify(recovered),
      /isCorrect|correctAnswer|marksAwarded|gradingBlueprint/
    );

    // Submit attempt and verify idempotency + objective grading execution
    const submitted1 = await api('POST', `/attempts/${attemptId}/submit`, candidateA, {}, 200);
    assert.equal(submitted1.data.attempt.status, 'submitted');
    assert.equal(submitted1.data.alreadySubmitted, false);
    assert.doesNotMatch(JSON.stringify(submitted1), /objectiveSubtotal|marksAwarded|isCorrect/);

    const submitted2 = await api('POST', `/attempts/${attemptId}/submit`, candidateA, {}, 200);
    assert.equal(submitted2.data.alreadySubmitted, true);

    // Editing after submission is rejected
    await api(
      'PUT',
      '/answers',
      candidateA,
      { attemptId, questionId: qTf.id, selectedOptionIndexes: [1] },
      409
    );

    // Verify existing grading integration scored objective answers and left descriptive untouched
    const savedMcq = await Answer.findOne({ attempt: attemptId, question: qMcq.id }).lean();
    const savedTf = await Answer.findOne({ attempt: attemptId, question: qTf.id }).lean();
    const savedDesc = await Answer.findOne({ attempt: attemptId, question: qDesc.id }).lean();
    assert.equal(savedMcq.isCorrect, true);
    assert.equal(savedMcq.marksAwarded, 4);
    assert.equal(savedTf.isCorrect, true);
    assert.equal(savedTf.marksAwarded, 2);
    assert.equal(savedDesc.evaluatedAt, null);

    // Verify expired attempt auto-submits and rejects new answers
    const expExam = await Exam.create({
      ...bp,
      title: 'Expiry Exam',
      status: 'published',
      allowedCandidates: [candidateB.id],
      createdBy: examiner.id,
    });
    const expStart = await api('POST', '/attempts', candidateB, { examId: expExam.id }, 201);
    const expAttemptId = expStart.data.attempt.id;
    await Attempt.updateOne(
      { _id: expAttemptId },
      { $set: { expiresAt: new Date(Date.now() - 5000) } }
    );
    await api(
      'PUT',
      '/answers',
      candidateB,
      { attemptId: expAttemptId, questionId: qMcq.id, selectedOptionIndexes: [0] },
      409
    );
    const expCheck = await api('GET', `/attempts/${expAttemptId}`, candidateB, undefined, 200);
    assert.equal(expCheck.data.attempt.status, 'auto_submitted');
  }
);
