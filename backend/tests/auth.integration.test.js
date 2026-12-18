const test = require('node:test');
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const mongoose = require('mongoose');

const app = require('../server');
const { signToken } = require('../utils/jwt');
const User = require('../models/User');

const mongoUri = process.env.AUTH_TEST_MONGO_URI;

async function startTestServer(t) {
  const server = app.listen(0, '127.0.0.1');
  t.after(() => {
    server.closeAllConnections?.();
    server.close();
  });
  if (!server.listening) {
    await new Promise((resolve) => server.once('listening', resolve));
  }
  return `http://127.0.0.1:${server.address().port}`;
}

test('HTTP foundation: health, readiness outage, security headers, 404, malformed JSON, auth guard', async (t) => {
  const prevSecret = process.env.JWT_SECRET;
  const prevOrigin = process.env.FRONTEND_URL;
  process.env.JWT_SECRET = 'http-test-secret-key-at-least-32-chars!!';
  process.env.FRONTEND_URL = 'http://localhost:3000';
  t.after(() => {
    if (prevSecret === undefined) delete process.env.JWT_SECRET;
    else process.env.JWT_SECRET = prevSecret;
    if (prevOrigin === undefined) delete process.env.FRONTEND_URL;
    else process.env.FRONTEND_URL = prevOrigin;
  });

  const baseUrl = await startTestServer(t);

  const healthRes = await fetch(`${baseUrl}/api/health`);
  assert.equal(healthRes.status, 200);
  assert.equal(healthRes.headers.get('x-powered-by'), null);
  assert.equal(healthRes.headers.get('x-content-type-options'), 'nosniff');
  assert.equal(healthRes.headers.get('x-frame-options'), 'DENY');
  const healthBody = await healthRes.json();
  assert.equal(healthBody.success, true);
  assert.equal(healthBody.data.service, 'online-exam-system-backend');
  assert.equal(typeof healthBody.data.database.state, 'string');

  const readyRes = await fetch(`${baseUrl}/api/health/ready`);
  assert.equal(readyRes.status, 503);
  const readyBody = await readyRes.json();
  assert.equal(readyBody.success, false);

  const missingRes = await fetch(`${baseUrl}/api/does-not-exist`);
  assert.equal(missingRes.status, 404);
  const missingBody = await missingRes.json();
  assert.equal(missingBody.success, false);

  const badJsonRes = await fetch(`${baseUrl}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: '{invalid-json',
  });
  assert.equal(badJsonRes.status, 400);
  const badJsonBody = await badJsonRes.json();
  assert.equal(badJsonBody.code, 'INVALID_JSON');

  const unauthRes = await fetch(`${baseUrl}/api/auth/me`);
  assert.equal(unauthRes.status, 401);

  const badTokenRes = await fetch(`${baseUrl}/api/auth/me`, {
    headers: { Authorization: 'Bearer not-a-real-jwt' },
  });
  assert.equal(badTokenRes.status, 401);

  const expiredToken = signToken(
    { id: String(new mongoose.Types.ObjectId()), role: 'candidate' },
    { expiresIn: '-5s' }
  );
  const expiredRes = await fetch(`${baseUrl}/api/auth/me`, {
    headers: { Authorization: `Bearer ${expiredToken}` },
  });
  assert.equal(expiredRes.status, 401);

  const corsBlockedRes = await fetch(`${baseUrl}/api/health`, {
    headers: { Origin: 'https://unauthorized.example.com' },
  });
  assert.equal(corsBlockedRes.status, 403);

  const corsAllowedRes = await fetch(`${baseUrl}/api/health`, {
    headers: { Origin: 'http://localhost:3000' },
  });
  assert.equal(corsAllowedRes.status, 200);
  assert.equal(corsAllowedRes.headers.get('access-control-allow-origin'), 'http://localhost:3000');
});

test(
  'Auth and admin users API integration on local MongoDB',
  { skip: !mongoUri },
  async (t) => {
    if (!/^mongodb:\/\/(127\.0\.0\.1|localhost):\d+\/?$/.test(mongoUri)) {
      throw new Error('Use a disposable local MongoDB server, not the shared team database');
    }

    process.env.NODE_ENV = 'test';
    process.env.JWT_SECRET = 'disposable-auth-integration-test-secret-32!';
    process.env.ALLOW_EXAMINER_SELF_REGISTRATION = 'true';

    await mongoose.connect(mongoUri, {
      dbName: `auth_test_${randomUUID().replaceAll('-', '')}`,
    });
    t.after(async () => {
      await mongoose.connection.dropDatabase();
      await mongoose.disconnect();
    });

    const baseUrl = await startTestServer(t);

    async function call(method, path, token, body, expectedStatus) {
      const res = await fetch(`${baseUrl}/api${path}`, {
        method,
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: body !== undefined ? JSON.stringify(body) : undefined,
      });
      const payload = await res.json();
      assert.equal(res.status, expectedStatus, JSON.stringify(payload));
      assert.equal(JSON.stringify(payload).includes('"password"'), false);
      return payload;
    }

    // Admin self-registration must always be blocked
    await call(
      'POST',
      '/auth/register',
      null,
      { name: 'Root', email: 'root@test.local', password: 'password123', role: 'admin' },
      403
    );

    // Valid candidate registration + duplicate check
    const candReg = await call(
      'POST',
      '/auth/register',
      null,
      { name: 'Cand One', email: 'cand1@test.local', password: 'password123' },
      201
    );
    const candToken = candReg.data.token;
    const candId = candReg.data.user.id;
    assert.equal(candReg.data.user.role, 'candidate');

    await call(
      'POST',
      '/auth/register',
      null,
      { name: 'Cand Dup', email: 'cand1@test.local', password: 'password123' },
      409
    );

    // Login: valid and wrong password
    await call(
      'POST',
      '/auth/login',
      null,
      { email: 'cand1@test.local', password: 'wrongpassword' },
      401
    );
    const candLogin = await call(
      'POST',
      '/auth/login',
      null,
      { email: 'cand1@test.local', password: 'password123' },
      200
    );
    assert.ok(candLogin.data.token);

    // Profile self-update cannot escalate role
    await call('PATCH', '/auth/me', candToken, { name: 'Hacker', role: 'admin' }, 400);
    const updatedMe = await call('PATCH', '/auth/me', candToken, { name: 'Candidate Updated' }, 200);
    assert.equal(updatedMe.data.user.name, 'Candidate Updated');

    // Candidate cannot access admin users list
    await call('GET', '/users', candToken, undefined, 403);

    // Seed an admin and second candidate directly
    const admin = await User.create({
      name: 'Admin User',
      email: 'admin@test.local',
      password: 'adminPassword123',
      role: 'admin',
    });
    const adminLogin = await call(
      'POST',
      '/auth/login',
      null,
      { email: 'admin@test.local', password: 'adminPassword123' },
      200
    );
    const adminToken = adminLogin.data.token;

    const examinerCreated = await call(
      'POST',
      '/users',
      adminToken,
      {
        name: 'Examiner One',
        email: 'examiner1@test.local',
        password: 'password123',
        role: 'examiner',
      },
      201
    );
    const examinerId = examinerCreated.data.user.id;
    assert.equal(String(examinerCreated.data.user.createdBy), String(admin._id));

    // Ownership boundary on GET /api/users/:id
    await call('GET', `/users/${candId}`, candToken, undefined, 200);
    await call('GET', `/users/${examinerId}`, candToken, undefined, 403);
    await call('GET', `/users/${examinerId}`, adminToken, undefined, 200);

    // Admin list & search & filter
    const listRes = await call('GET', '/users?role=examiner&q=examiner1', adminToken, undefined, 200);
    assert.equal(listRes.data.users.length, 1);
    assert.equal(listRes.pagination.total, 1);

    // Admin self-lockout protection
    await call('PATCH', `/users/${admin._id}/status`, adminToken, { isActive: false }, 409);

    // Deactivating candidate blocks login and existing token
    await call('PATCH', `/users/${candId}/status`, adminToken, { isActive: false }, 200);
    await call('GET', '/auth/me', candToken, undefined, 403);
    await call(
      'POST',
      '/auth/login',
      null,
      { email: 'cand1@test.local', password: 'password123' },
      403
    );

    // Readiness check succeeds when connected to MongoDB
    await call('GET', '/health/ready', null, undefined, 200);
  }
);
