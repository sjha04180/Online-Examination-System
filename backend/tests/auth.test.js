const test = require('node:test');
const assert = require('node:assert/strict');
const jwt = require('jsonwebtoken');
const mongoose = require('mongoose');

const { parseOrigins, validateStartupEnv, resolveMongoDbName } = require('../config/env');
const { sanitizeMongoError } = require('../config/db');
const { signToken, verifyToken } = require('../utils/jwt');
const AppError = require('../utils/AppError');
const User = require('../models/User');
const { authorize } = require('../middleware/roleMiddleware');
const { extractBearerToken, protect } = require('../middleware/authMiddleware');
const {
  isOwner,
  buildOwnerScope,
  requireSelfOrAdmin,
  requireOwnershipOrAdmin,
} = require('../middleware/ownershipMiddleware');
const {
  validateObjectId,
  validateRegister,
  validateLogin,
  validateUpdateProfile,
  validateChangePassword,
  validateAdminCreateUser,
  validateAdminUpdateUser,
  validateUserStatusUpdate,
} = require('../middleware/validationMiddleware');
const { notFound, errorHandler } = require('../middleware/errorMiddleware');
const authService = require('../services/authService');
const userService = require('../services/userService');

function runMiddleware(mw, req) {
  return new Promise((resolve) => {
    mw(req, {}, (err) => resolve(err || null));
  });
}

function createMockRes() {
  return {
    statusCode: 200,
    body: null,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(payload) {
      this.body = payload;
      return this;
    },
  };
}

function withEnv(overrides, fn) {
  const previous = {};
  for (const [key, value] of Object.entries(overrides)) {
    previous[key] = process.env[key];
    if (value === undefined) {
      delete process.env[key];
    } else {
      process.env[key] = value;
    }
  }
  const restore = () => {
    for (const [key, value] of Object.entries(previous)) {
      if (value === undefined) {
        delete process.env[key];
      } else {
        process.env[key] = value;
      }
    }
  };
  try {
    const result = fn();
    if (result && typeof result.then === 'function') {
      return result.finally(restore);
    }
    restore();
    return result;
  } catch (err) {
    restore();
    throw err;
  }
}

test('resolveMongoDbName defaults Atlas/root URIs to online_exam_system', () => {
  assert.equal(
    resolveMongoDbName('mongodb+srv://user:pass@cluster.mongodb.net/?retryWrites=true'),
    'online_exam_system'
  );
  assert.equal(
    resolveMongoDbName('mongodb://127.0.0.1:27017/custom_exam_db'),
    'custom_exam_db'
  );
  assert.equal(
    resolveMongoDbName('mongodb+srv://user:pass@cluster.mongodb.net/test', 'online_exam_system'),
    'online_exam_system'
  );
});

test('env helpers parse multiple CORS origins and validate startup config', () => {
  assert.deepEqual(parseOrigins('http://localhost:3000/, https://exam.example.com/ '), [
    'http://localhost:3000',
    'https://exam.example.com',
  ]);

  withEnv({ MONGODB_URI: '', JWT_SECRET: '', NODE_ENV: 'development' }, () => {
    assert.throws(() => validateStartupEnv(), /MONGODB_URI/);
  });

  withEnv(
    {
      MONGODB_URI: 'mongodb://127.0.0.1:27017/test_db',
      JWT_SECRET: 'short',
      NODE_ENV: 'production',
    },
    () => {
      assert.throws(() => validateStartupEnv(), /32 characters/);
    }
  );

  withEnv(
    {
      MONGODB_URI: 'mongodb://127.0.0.1:27017/test_db',
      JWT_SECRET: 'a'.repeat(40),
      NODE_ENV: 'production',
    },
    () => {
      assert.doesNotThrow(() => validateStartupEnv());
    }
  );
});

test('sanitizeMongoError strips embedded MongoDB credentials', () => {
  const raw = 'Failed to connect mongodb+srv://admin:SuperSecretPass@cluster0.example.net/db';
  const cleaned = sanitizeMongoError(raw);
  assert.equal(cleaned.includes('SuperSecretPass'), false);
  assert.equal(cleaned.includes('admin:'), false);
  assert.match(cleaned, /mongodb\+srv:\/\/\*\*\*@cluster0\.example\.net\/db/);
});

test('JWT sign and verify enforce secret, expiration, and HS256 algorithm', () => {
  withEnv({ JWT_SECRET: 'unit-test-secret-key-at-least-32-chars!' }, () => {
    const token = signToken({ id: '507f1f77bcf86cd799439011', role: 'candidate' });
    const decoded = verifyToken(token);
    assert.equal(decoded.id, '507f1f77bcf86cd799439011');
    assert.equal(decoded.role, 'candidate');

    const expired = signToken({ id: '507f1f77bcf86cd799439011' }, { expiresIn: '-1s' });
    assert.throws(() => verifyToken(expired), { name: 'TokenExpiredError' });

    const wrongSecret = jwt.sign({ id: '507f1f77bcf86cd799439011' }, 'other-secret');
    assert.throws(() => verifyToken(wrongSecret), { name: 'JsonWebTokenError' });

    const unsigned = jwt.sign({ id: '507f1f77bcf86cd799439011' }, '', { algorithm: 'none' });
    assert.throws(() => verifyToken(unsigned), { name: 'JsonWebTokenError' });
  });

  withEnv({ JWT_SECRET: '' }, () => {
    assert.throws(() => signToken({ id: 'x' }), { statusCode: 500 });
  });
});

test('User model hashes passwords with bcrypt and strips sensitive fields on JSON serialization', async () => {
  const user = new User({
    name: 'Prince Test',
    email: 'prince@example.test',
    password: 'StrongPassword123',
    role: 'candidate',
  });

  // Trigger Mongoose pre-save middleware manually without a live database
  await user.validate();
  await new Promise((resolve, reject) => {
    User.schema.s.hooks.execPre('save', user, [], (err) => (err ? reject(err) : resolve()));
  });

  assert.notEqual(user.password, 'StrongPassword123');
  assert.match(user.password, /^\$2[aby]\$/);
  assert.equal(await user.comparePassword('StrongPassword123'), true);
  assert.equal(await user.comparePassword('WrongPassword'), false);
  assert.equal(await user.comparePassword({ $ne: '' }), false);

  const json = user.toJSON();
  assert.equal(json.password, undefined);
  assert.equal(json.__v, undefined);
  assert.equal(json.email, 'prince@example.test');
});

test('extractBearerToken parses valid headers and rejects malformed headers', () => {
  assert.equal(extractBearerToken('Bearer abc.def.ghi'), 'abc.def.ghi');
  assert.equal(extractBearerToken('Bearer   abc.def.ghi'), 'abc.def.ghi');
  assert.equal(extractBearerToken(undefined), null);
  assert.equal(extractBearerToken('Basic abc123'), null);
  assert.equal(extractBearerToken('Bearer '), null);
  assert.equal(extractBearerToken('Bearer a b'), null);
});

test('protect middleware enforces auth token validity, user state, and passwordChangedAt', async (t) => {
  const userId = new mongoose.Types.ObjectId();
  const originalFindById = User.findById;
  t.after(() => {
    User.findById = originalFindById;
  });

  await withEnv({ JWT_SECRET: 'protect-middleware-secret-key-32-chars!' }, async () => {
    const validToken = signToken({ id: String(userId), role: 'candidate' });

    const missingErr = await runMiddleware(protect, { headers: {} });
    assert.equal(missingErr.statusCode, 401);

    const badIdToken = signToken({ id: 'not-an-object-id', role: 'candidate' });
    const badIdErr = await runMiddleware(protect, {
      headers: { authorization: `Bearer ${badIdToken}` },
    });
    assert.equal(badIdErr.statusCode, 401);

    User.findById = () => ({ select: async () => null });
    const deletedErr = await runMiddleware(protect, {
      headers: { authorization: `Bearer ${validToken}` },
    });
    assert.equal(deletedErr.statusCode, 401);

    User.findById = () => ({
      select: async () => ({ _id: userId, role: 'candidate', isActive: false }),
    });
    const inactiveErr = await runMiddleware(protect, {
      headers: { authorization: `Bearer ${validToken}` },
    });
    assert.equal(inactiveErr.statusCode, 403);

    User.findById = () => ({
      select: async () => ({
        _id: userId,
        role: 'candidate',
        isActive: true,
        passwordChangedAt: new Date(Date.now() + 10_000),
      }),
    });
    const staleErr = await runMiddleware(protect, {
      headers: { authorization: `Bearer ${validToken}` },
    });
    assert.equal(staleErr.statusCode, 401);

    const activeUser = {
      _id: userId,
      role: 'candidate',
      isActive: true,
      passwordChangedAt: null,
    };
    User.findById = () => ({ select: async () => activeUser });
    const req = { headers: { authorization: `Bearer ${validToken}` } };
    const okErr = await runMiddleware(protect, req);
    assert.equal(okErr, null);
    assert.equal(req.user, activeUser);
  });
});

test('authorize middleware enforces role-based access control', async () => {
  const guard = authorize('admin', 'examiner');
  assert.equal((await runMiddleware(guard, {})).statusCode, 401);
  assert.equal((await runMiddleware(guard, { user: { role: 'candidate' } })).statusCode, 403);
  assert.equal(await runMiddleware(guard, { user: { role: 'examiner' } }), null);
  assert.equal(await runMiddleware(guard, { user: { role: 'admin' } }), null);
});

test('ownership helpers and middleware enforce record ownership and admin override', async () => {
  const ownerId = new mongoose.Types.ObjectId();
  const otherId = new mongoose.Types.ObjectId();
  const adminUser = { _id: otherId, role: 'admin' };
  const ownerUser = { _id: ownerId, role: 'candidate' };
  const otherUser = { _id: otherId, role: 'candidate' };

  assert.equal(isOwner({ candidate: ownerId }, ownerUser, 'candidate'), true);
  assert.equal(isOwner({ candidate: ownerId }, otherUser, 'candidate'), false);
  assert.deepEqual(buildOwnerScope(adminUser, 'createdBy'), {});
  assert.deepEqual(buildOwnerScope(ownerUser, 'candidate'), { candidate: ownerId });

  const selfGuard = requireSelfOrAdmin('id');
  assert.equal(
    (await runMiddleware(selfGuard, { user: ownerUser, params: { id: 'bad-id' } })).statusCode,
    400
  );
  assert.equal(
    (await runMiddleware(selfGuard, { user: otherUser, params: { id: String(ownerId) } })).statusCode,
    403
  );
  assert.equal(
    await runMiddleware(selfGuard, { user: ownerUser, params: { id: String(ownerId) } }),
    null
  );
  assert.equal(
    await runMiddleware(selfGuard, { user: adminUser, params: { id: String(ownerId) } }),
    null
  );

  const resource = { _id: new mongoose.Types.ObjectId(), createdBy: ownerId };
  const ownershipGuard = requireOwnershipOrAdmin({
    Model: { findById: async (id) => (id === String(resource._id) ? resource : null) },
    resourceName: 'Exam',
  });
  assert.equal(
    (await runMiddleware(ownershipGuard, { user: ownerUser, params: { id: String(otherId) } }))
      .statusCode,
    404
  );
  assert.equal(
    (await runMiddleware(ownershipGuard, { user: otherUser, params: { id: String(resource._id) } }))
      .statusCode,
    403
  );
  const reqOk = { user: ownerUser, params: { id: String(resource._id) } };
  assert.equal(await runMiddleware(ownershipGuard, reqOk), null);
  assert.equal(reqOk.resource, resource);
});

test('validation middleware rejects malformed payloads, operator injection, and invalid IDs', async () => {
  assert.equal(
    (await runMiddleware(validateObjectId('id'), { params: { id: 'invalid' } })).statusCode,
    400
  );
  assert.equal(
    await runMiddleware(validateObjectId('id'), {
      params: { id: String(new mongoose.Types.ObjectId()) },
    }),
    null
  );

  assert.equal((await runMiddleware(validateRegister, { body: null })).statusCode, 400);
  assert.equal(
    (
      await runMiddleware(validateRegister, {
        body: { name: ' ', email: 'not-an-email', password: '123' },
      })
    ).statusCode,
    400
  );
  assert.equal(
    (
      await runMiddleware(validateRegister, {
        body: { name: 'Valid Name', email: 'a@b.com', password: 'x'.repeat(200) },
      })
    ).statusCode,
    400
  );
  const regReq = {
    body: { name: '  Alice  ', email: ' ALICE@Example.COM ', password: 'password123' },
  };
  assert.equal(await runMiddleware(validateRegister, regReq), null);
  assert.deepEqual(regReq.body, {
    name: 'Alice',
    email: 'alice@example.com',
    password: 'password123',
    role: 'candidate',
  });

  // Reject NoSQL operator object injection on login
  assert.equal(
    (
      await runMiddleware(validateLogin, {
        body: { email: { $ne: '' }, password: { $ne: '' } },
      })
    ).statusCode,
    400
  );

  assert.equal(
    (await runMiddleware(validateUpdateProfile, { body: { name: 'Alice', role: 'admin' } }))
      .statusCode,
    400
  );
  assert.equal(
    (
      await runMiddleware(validateChangePassword, {
        body: { currentPassword: 'samepassword', newPassword: 'samepassword' },
      })
    ).statusCode,
    400
  );
  assert.equal(
    (
      await runMiddleware(validateAdminCreateUser, {
        body: { name: 'Bob', email: 'bob@test.com', password: 'password123', role: 'superadmin' },
      })
    ).statusCode,
    400
  );
  assert.equal((await runMiddleware(validateAdminUpdateUser, { body: {} })).statusCode, 400);
  assert.equal(
    (await runMiddleware(validateAdminUpdateUser, { body: { password: 'hacked' } })).statusCode,
    400
  );
  assert.equal(
    (await runMiddleware(validateUserStatusUpdate, { body: { isActive: 'false' } })).statusCode,
    400
  );
});

test('authService enforces role self-registration policy and rejects bad credentials', async (t) => {
  const originalFindOne = User.findOne;
  t.after(() => {
    User.findOne = originalFindOne;
  });

  await assert.rejects(
    () =>
      authService.registerUser({
        name: 'Sneaky',
        email: 'admin@example.test',
        password: 'password123',
        role: 'admin',
      }),
    { statusCode: 403 }
  );

  await withEnv(
    { NODE_ENV: 'production', ALLOW_EXAMINER_SELF_REGISTRATION: undefined },
    async () => {
      await assert.rejects(
        () =>
          authService.registerUser({
            name: 'Examiner',
            email: 'examiner@example.test',
            password: 'password123',
            role: 'examiner',
          }),
        { statusCode: 403 }
      );
    }
  );

  User.findOne = () => ({ email: 'dup@example.test' });
  await assert.rejects(
    () =>
      authService.registerUser({
        name: 'Duplicate',
        email: 'dup@example.test',
        password: 'password123',
      }),
    { statusCode: 409 }
  );

  User.findOne = () => ({ select: async () => null });
  await assert.rejects(
    () => authService.loginUser({ email: 'nobody@example.test', password: 'password123' }),
    { statusCode: 401 }
  );

  User.findOne = () => ({
    select: async () => ({
      isActive: false,
      comparePassword: async () => true,
    }),
  });
  await assert.rejects(
    () => authService.loginUser({ email: 'inactive@example.test', password: 'password123' }),
    { statusCode: 403 }
  );
});

test('userService prevents admin self-deactivation and self-demotion', async (t) => {
  const adminId = new mongoose.Types.ObjectId();
  const originalFindById = User.findById;
  t.after(() => {
    User.findById = originalFindById;
  });

  User.findById = () => ({
    select: async () => ({ _id: adminId, role: 'admin', isActive: true }),
  });

  await assert.rejects(
    () => userService.updateUserAsAdmin(String(adminId), { isActive: false }, adminId),
    { statusCode: 409 }
  );
  await assert.rejects(
    () => userService.updateUserAsAdmin(String(adminId), { role: 'candidate' }, adminId),
    { statusCode: 409 }
  );
});

test('errorHandler normalizes DB outages, invalid JSON, duplicate keys, and hides prod stacks', () => {
  const req = { method: 'GET', originalUrl: '/api/missing' };

  let captured;
  notFound(req, {}, (err) => {
    captured = err;
  });
  assert.equal(captured.statusCode, 404);

  const resJson = createMockRes();
  const syntaxErr = new SyntaxError('Unexpected token');
  syntaxErr.status = 400;
  syntaxErr.body = '{bad';
  errorHandler(syntaxErr, req, resJson, () => {});
  assert.equal(resJson.statusCode, 400);
  assert.equal(resJson.body.code, 'INVALID_JSON');

  const resDup = createMockRes();
  errorHandler({ code: 11000, keyValue: { email: 'a@b.com' } }, req, resDup, () => {});
  assert.equal(resDup.statusCode, 409);
  assert.equal(resDup.body.code, 'DUPLICATE_KEY');

  const resDb = createMockRes();
  errorHandler(
    Object.assign(new Error('mongodb://secret:pass@host'), {
      name: 'MongooseServerSelectionError',
    }),
    req,
    resDb,
    () => {}
  );
  assert.equal(resDb.statusCode, 503);
  assert.equal(resDb.body.code, 'DATABASE_UNAVAILABLE');
  assert.equal(resDb.body.message.includes('secret'), false);

  withEnv({ NODE_ENV: 'production' }, () => {
    const resProd = createMockRes();
    errorHandler(new Error('internal SQL/DB detail'), req, resProd, () => {});
    assert.equal(resProd.statusCode, 500);
    assert.equal(resProd.body.message, 'Internal server error');
    assert.equal(resProd.body.stack, undefined);

    const resOp = createMockRes();
    errorHandler(new AppError('Explicit client error', 422), req, resOp, () => {});
    assert.equal(resOp.statusCode, 422);
    assert.equal(resOp.body.message, 'Explicit client error');
  });
});
