const test = require('node:test');
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');

const uri = process.env.PLATFORM_TEST_MONGO_URI || process.env.AUTH_TEST_MONGO_URI;

test(
  'platform security, admin analytics, scheduling, objective score creation, and appeal reconciliation',
  { skip: !uri },
  async (t) => {
    if (!/^mongodb:\/\/(127\.0\.0\.1|localhost):\d+\/?$/.test(uri)) {
      throw new Error('Use a disposable local MongoDB server');
    }

    process.env.NODE_ENV = 'test';
    process.env.JWT_SECRET = 'disposable-platform-integration-secret-32chars!';

    const mongoose = require('mongoose');
    const app = require('../server');
    const User = require('../models/User');
    const { signToken } = require('../utils/jwt');

    await mongoose.connect(uri, {
      dbName: 'platform_test_' + randomUUID().replaceAll('-', ''),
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

    async function call(method, path, token, body, expectedStatus) {
      const res = await fetch(`${baseUrl}${path}`, {
        method,
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: body !== undefined ? JSON.stringify(body) : undefined,
      });
      const json = res.status === 204 ? null : await res.json();
      assert.equal(res.status, expectedStatus, `${method} ${path} -> ${JSON.stringify(json)}`);
      return { res, json };
    }

    // Create Admin, Examiner, Candidate
    const [adminUser, examinerUser, candidateUser] = await Promise.all([
      User.create({ role: 'admin', name: 'Platform Admin', email: 'admin@platform.test', password: 'Password123!' }),
      User.create({ role: 'examiner', name: 'Platform Examiner', email: 'ex@platform.test', password: 'Password123!' }),
      User.create({ role: 'candidate', name: 'Platform Candidate', email: 'cand@platform.test', password: 'Password123!' }),
    ]);

    const adminToken = signToken({ id: adminUser.id, role: 'admin' });
    const examinerToken = signToken({ id: examinerUser.id, role: 'examiner' });
    const candidateToken = signToken({ id: candidateUser.id, role: 'candidate' });

    // 1. Helmet headers + public stats + NoSQL operator sanitization
    const { res: statsRes, json: statsJson } = await call('GET', '/health/stats', null, undefined, 200);
    assert.equal(statsRes.headers.get('x-content-type-options'), 'nosniff');
    assert.equal(statsRes.headers.get('x-frame-options'), 'DENY');
    assert.equal(statsRes.headers.get('x-powered-by'), null);
    assert.equal(statsJson.data.registeredUsers, 3);

    // NoSQL operator injection attempt on login is sanitized/rejected safely
    await call('POST', '/auth/login', null, { email: { $gt: '' }, password: { $ne: '' } }, 400);

    // 2. RBAC checks on /api/admin/*
    await call('GET', '/admin/stats', null, undefined, 401);
    await call('GET', '/admin/stats', candidateToken, undefined, 403);
    await call('GET', '/admin/stats', examinerToken, undefined, 403);

    // 3. Examiner creates inline-question exam with schedule validation
    const now = Date.now();
    const startIso = new Date(now - 60_000).toISOString();
    const endIso = new Date(now + 3600_000).toISOString();
    const badEndIso = new Date(now - 120_000).toISOString();

    await call(
      'POST',
      '/authoring/exams',
      examinerToken,
      {
        title: 'Invalid Window Exam',
        durationMinutes: 30,
        passingMarks: 2,
        scheduledStart: startIso,
        scheduledEnd: badEndIso,
        questions: [{ prompt: 'Q1?', type: 'true_false', options: [{ text: 'True', isCorrect: true }, { text: 'False', isCorrect: false }], marks: 4 }],
      },
      400
    );

    const { json: examCreate } = await call(
      'POST',
      '/authoring/exams',
      examinerToken,
      {
        title: 'Objective Production Exam',
        subject: 'Engineering',
        durationMinutes: 30,
        passingMarks: 4,
        scheduledStart: startIso,
        scheduledEnd: endIso,
        allowedCandidates: [candidateUser.id],
        questions: [
          {
            prompt: 'Which protocol is stateless?',
            type: 'mcq',
            marks: 4,
            options: [
              { text: 'HTTP', isCorrect: true },
              { text: 'TCP session state', isCorrect: false },
            ],
          },
          {
            prompt: 'HTTPS encrypts traffic in transit.',
            type: 'true_false',
            marks: 2,
            options: [
              { text: 'True', isCorrect: true },
              { text: 'False', isCorrect: false },
            ],
          },
        ],
      },
      201
    );
    const examId = examCreate.data._id;

    // Publish + test unpublish before attempts -> re-publish
    await call('POST', `/authoring/exams/${examId}/publish`, examinerToken, { allowedCandidates: [candidateUser.id] }, 200);
    await call('POST', `/authoring/exams/${examId}/unpublish`, examinerToken, {}, 200);
    await call('POST', `/authoring/exams/${examId}/publish`, examinerToken, { allowedCandidates: [candidateUser.id] }, 200);

    // Examiner overview reflects authored items
    const { json: exOverview } = await call('GET', '/authoring/overview', examinerToken, undefined, 200);
    assert.equal(exOverview.data.questionsCount, 2);
    assert.equal(exOverview.data.publishedExams, 1);

    // 4. Candidate starts, saves answers, verifies no answer key exposure, submits
    const { json: startAttempt } = await call('POST', '/attempts', candidateToken, { examId }, 201);
    const attemptId = startAttempt.data.attempt.id;
    assert.equal(JSON.stringify(startAttempt).includes('isCorrect'), false);

    const q1Id = startAttempt.data.questions[0].question;
    const q2Id = startAttempt.data.questions[1].question;
    await call('PUT', '/answers', candidateToken, { attemptId, questionId: q1Id, selectedOptionIndexes: [0] }, 200);
    await call('PUT', '/answers', candidateToken, { attemptId, questionId: q2Id, selectedOptionIndexes: [1] }, 200);

    // Submit -> should automatically create Score with status ready_to_publish (4/6 marks)
    await call('POST', `/attempts/${attemptId}/submit`, candidateToken, undefined, 200);

    // Unpublish blocked once attempts exist
    await call('POST', `/authoring/exams/${examId}/unpublish`, examinerToken, {}, 409);

    // Staff results automatically contains the Score for objective-only exam
    const { json: staffScores } = await call('GET', '/scores', examinerToken, undefined, 200);
    assert.equal(staffScores.data.scores.length, 1);
    const score = staffScores.data.scores[0];
    assert.equal(score.status, 'ready_to_publish');
    assert.equal(score.obtainedMarks, 4);
    assert.equal(score.passed, true);

    // Candidate cannot see unpublished result
    await call('GET', `/scores/attempt/${attemptId}`, candidateToken, undefined, 409);

    // Examiner publishes score
    await call('POST', `/scores/${score.id}/publish`, examinerToken, { remarks: 'Well done' }, 200);

    // Candidate views published result & submits an appeal
    const { json: candResult } = await call('GET', `/scores/attempt/${attemptId}`, candidateToken, undefined, 200);
    assert.equal(candResult.data.score.obtainedMarks, 4);

    const { json: appealCreate } = await call(
      'POST',
      '/appeals',
      candidateToken,
      { scoreId: score.id, reason: 'Requesting overall review of score.' },
      201
    );
    const appealId = appealCreate.data.appeal.id;

    // Examiner approves overall appeal with adjustedMarks = 6 -> descriptiveMarks reconciled to 2, objectiveMarks stays 4
    const { json: appealResolved } = await call(
      'PATCH',
      `/appeals/${appealId}/review`,
      examinerToken,
      { status: 'approved', adjustedMarks: 6, resolutionNotes: 'Granted full credit after review.' },
      200
    );
    assert.equal(appealResolved.data.appeal.scoreDetails.obtainedMarks, 6);

    // 5. Admin stats, exam oversight, and audit logs
    const { json: adminStats } = await call('GET', '/admin/stats', adminToken, undefined, 200);
    assert.equal(adminStats.data.users.total, 3);
    assert.equal(adminStats.data.exams.published, 1);
    assert.equal(adminStats.data.results.published, 1);

    const { json: adminExams } = await call('GET', '/admin/exams', adminToken, undefined, 200);
    assert.equal(adminExams.data.exams.length, 1);

    const { json: auditLogs } = await call('GET', '/admin/audit-logs', adminToken, undefined, 200);
    assert.ok(auditLogs.data.logs.length >= 2);
  }
);
