const test = require('node:test');
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');

const uri = process.env.RESULTS_TEST_MONGO_URI;

test(
  'results, descriptive review, and appeals API end-to-end on disposable local MongoDB',
  { skip: !uri },
  async (t) => {
    if (!/^mongodb:\/\/(127\.0\.0\.1|localhost):\d+\/?$/.test(uri)) {
      throw new Error('Use a disposable local MongoDB server, not the shared team database');
    }

    process.env.NODE_ENV = 'test';
    process.env.JWT_SECRET = 'disposable-results-integration-test-secret-32chars!';

    const mongoose = require('mongoose');
    const app = require('../server');
    const { signToken } = require('../utils/jwt');
    const User = require('../models/User');
    const Question = require('../models/Question');
    const Exam = require('../models/Exam');
    const { buildBlueprint } = require('../services/authoringRules');

    await mongoose.connect(uri, {
      dbName: 'results_test_' + randomUUID().replaceAll('-', ''),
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
        body: body ? JSON.stringify(body) : undefined,
      });
      const json = res.status === 204 ? null : await res.json();
      assert.equal(res.status, expectedStatus, `${method} ${path} -> ${JSON.stringify(json)}`);
      return json;
    }

    const [admin, examiner1, examiner2, cand1, cand2] = await Promise.all([
      makeActor('admin', 'admin'),
      makeActor('examiner', 'ex1'),
      makeActor('examiner', 'ex2'),
      makeActor('candidate', 'c1'),
      makeActor('candidate', 'c2'),
    ]);

    const qMcq = await Question.create({
      title: 'MCQ 1',
      prompt: 'Pick 2',
      type: 'mcq',
      marks: 4,
      negativeMarks: 1,
      options: [
        { text: '1', isCorrect: false },
        { text: '2', isCorrect: true },
      ],
      createdBy: examiner1.id,
    });
    const qDesc = await Question.create({
      title: 'Essay 1',
      prompt: 'Explain idempotency',
      type: 'descriptive',
      marks: 6,
      createdBy: examiner1.id,
    });

    const bp = buildBlueprint(
      {
        title: 'Results E2E Exam',
        durationMinutes: 30,
        passingMarks: 6,
        questions: [
          { question: qMcq.id, order: 1, marksOverride: null },
          { question: qDesc.id, order: 2, marksOverride: null },
        ],
      },
      [qMcq, qDesc]
    );
    const exam = await Exam.create({
      ...bp,
      status: 'published',
      allowedCandidates: [cand1.id],
      createdBy: examiner1.id,
    });

    // Candidate starts, saves answers, submits
    const started = await api('POST', '/attempts', cand1, { examId: exam.id }, 201);
    const attemptId = started.data.attempt.id;
    await api('PUT', '/answers', cand1, { attemptId, questionId: qMcq.id, selectedOptionIndexes: [1] }, 200);
    await api('PUT', '/answers', cand1, { attemptId, questionId: qDesc.id, textResponse: 'Safe to repeat.' }, 200);
    await api('POST', `/attempts/${attemptId}/submit`, cand1, null, 200);

    // RBAC checks
    await api('GET', '/scores/review-queue', null, null, 401);
    await api('GET', '/scores/review-queue', cand1, null, 403);
    const ex2Queue = await api('GET', '/scores/review-queue', examiner2, null, 200);
    assert.equal(ex2Queue.data.items.length, 0);
    await api('GET', `/scores/review-queue/${attemptId}`, examiner2, null, 403);

    // Examiner 1 sees attempt in review queue
    const ex1Queue = await api('GET', '/scores/review-queue', examiner1, null, 200);
    assert.equal(ex1Queue.data.items.length, 1);
    assert.equal(ex1Queue.data.items[0].manualPendingCount, 1);

    // Invalid marks rejected
    await api('PUT', `/scores/review-queue/${attemptId}/answers/${qDesc.id}`, examiner1, { marksAwarded: -1 }, 400);
    await api('PUT', `/scores/review-queue/${attemptId}/answers/${qDesc.id}`, examiner1, { marksAwarded: 7 }, 400);

    // Grade descriptive answer
    const graded = await api(
      'PUT',
      `/scores/review-queue/${attemptId}/answers/${qDesc.id}`,
      examiner1,
      { marksAwarded: 4, feedback: 'Good start' },
      200
    );
    assert.equal(graded.data.score.obtainedMarks, 8);
    assert.equal(graded.data.score.status, 'ready_to_publish');
    const scoreId = graded.data.score.id;

    // Duplicate review without confirmOverride rejected
    await api(
      'PUT',
      `/scores/review-queue/${attemptId}/answers/${qDesc.id}`,
      examiner1,
      { marksAwarded: 5, feedback: 'Revised' },
      409
    );

    // Candidate cannot see unpublished result
    await api('GET', `/scores/attempt/${attemptId}`, cand1, null, 409);

    // Publish result
    const published = await api('POST', `/scores/${scoreId}/publish`, examiner1, { remarks: 'Well done' }, 200);
    assert.equal(published.data.score.status, 'published');
    // Duplicate publish rejected
    await api('POST', `/scores/${scoreId}/publish`, examiner1, {}, 409);

    // Candidate views own result; cand2 blocked
    const ownResult = await api('GET', `/scores/attempt/${attemptId}`, cand1, null, 200);
    assert.equal(ownResult.data.score.obtainedMarks, 8);
    await api('GET', `/scores/attempt/${attemptId}`, cand2, null, 403);

    // Candidate submits appeal; duplicate rejected; cand2 blocked
    const appealRes = await api(
      'POST',
      '/appeals',
      cand1,
      { scoreId, reason: 'Requesting review of the descriptive rubric score.' },
      201
    );
    const appealId = appealRes.data.appeal.id;
    await api(
      'POST',
      '/appeals',
      cand1,
      { scoreId, reason: 'Duplicate appeal attempt should be blocked.' },
      409
    );
    await api('GET', `/appeals/${appealId}`, cand2, null, 403);

    // Admin approves appeal with adjustedMarks
    const resolved = await api(
      'PATCH',
      `/appeals/${appealId}/review`,
      admin,
      { status: 'approved', resolutionNotes: 'Awarded 1 extra mark.', adjustedMarks: 9 },
      200
    );
    assert.equal(resolved.data.appeal.status, 'approved');
    assert.equal(resolved.data.appeal.scoreDetails.obtainedMarks, 9);

    // Already resolved appeal locked
    await api(
      'PATCH',
      `/appeals/${appealId}/review`,
      admin,
      { status: 'rejected', resolutionNotes: 'Attempted overwrite.' },
      409
    );
  }
);
