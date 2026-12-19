# API Documentation

**Base URL (Local):** `http://localhost:5000/api`

---

## 1. Standard Response & Error Conventions

All API responses return JSON with a consistent envelope:

```json
{
  "success": true,
  "message": "Human-readable status message",
  "data": {}
}
```

Paginated list responses may include a top-level `pagination` object:

```json
{
  "success": true,
  "message": "Users retrieved successfully",
  "data": { "users": [] },
  "pagination": {
    "page": 1,
    "limit": 20,
    "total": 42,
    "hasNext": true
  }
}
```

Error responses return:

```json
{
  "success": false,
  "message": "Error description",
  "code": "VALIDATION_ERROR",
  "errors": [{ "field": "email", "message": "Please provide a valid email address" }]
}
```

- `code` and `errors` are included when applicable.
- `stack` is included **only** when `NODE_ENV=development` (never in production or test).
- Database credentials, password hashes, JWT secrets, and internal connection errors are never returned.

| Status | Meaning |
|---|---|
| `200` | Request succeeded |
| `201` | Resource created |
| `204` | Deleted/archived with empty body |
| `400` | Validation error, malformed JSON, or invalid ObjectId |
| `401` | Missing, malformed, invalid, expired, or invalidated JWT |
| `403` | Authenticated user lacks required role/ownership, account deactivated, or blocked CORS origin |
| `404` | Route or record not found |
| `409` | Conflict (e.g., duplicate email, self-lockout prevention, non-draft edit) |
| `413` | Request body exceeded `1mb` limit |
| `500` | Unexpected server error (sanitized in production) |
| `503` | Database temporarily unavailable / service not ready |

---

## 2. Health & Readiness (`/api/health`)

### `GET /api/health`
Reports Express server availability and MongoDB connection state.

- **Auth required:** No
- **Response (`200 OK`):**
```json
{
  "success": true,
  "message": "Online Examination System API is running",
  "data": {
    "service": "online-exam-system-backend",
    "status": "healthy",
    "environment": "development",
    "uptimeSeconds": 12,
    "timestamp": "2026-12-18T10:50:00.000Z",
    "database": {
      "state": "connected",
      "readyState": 1,
      "host": "127.0.0.1",
      "name": "online_exam_system"
    }
  }
}
```

### `GET /api/health/ready`
Readiness probe for deployments and orchestrators.

- **Auth required:** No
- **Response (`200 OK`):** Returned when MongoDB `readyState === 1`.
- **Response (`503 Service Unavailable`):** Returned when MongoDB is disconnected or unavailable.

---

## 3. Authentication (`/api/auth`)

### `POST /api/auth/register`
Registers a new `candidate` (default) account. Public self-registration for `admin` is **always** rejected (`403 Forbidden`). Self-registration for `examiner` is controlled by `ALLOW_EXAMINER_SELF_REGISTRATION` (defaults to `true` outside production for starter compatibility, and `false` in production unless explicitly enabled).

- **Auth required:** No
- **Validation:** `name` (2–100 chars), `email` (valid email, normalized lowercase), `password` (6–128 chars), optional `role` (`candidate` | `examiner` | `admin`).
- **Response (`201 Created`):**
```json
{
  "success": true,
  "message": "User registered successfully",
  "data": {
    "user": {
      "id": "...",
      "name": "Candidate Name",
      "email": "candidate@example.com",
      "role": "candidate",
      "isActive": true,
      "createdBy": null,
      "lastLoginAt": null,
      "createdAt": "...",
      "updatedAt": "..."
    },
    "token": "<jwt_token>"
  }
}
```

### `POST /api/auth/login`
Authenticates an active user using bcrypt password verification and returns a signed HS256 JWT.

- **Auth required:** No
- **Request Body:**
```json
{
  "email": "candidate@example.com",
  "password": "password123"
}
```
- **Responses:** `200 OK` (`{ user, token }`), `400` (validation), `401` (invalid credentials), `403` (deactivated account).

### `GET /api/auth/me`
Returns the currently authenticated user profile.

- **Auth required:** Yes (`Authorization: Bearer <jwt_token>`)
- **Response (`200 OK`):** `{ user }`.

### `PATCH /api/auth/me`
Updates the authenticated user's own `name`. Attempting to pass `role` or `isActive` is rejected with `400`.

- **Auth required:** Yes
- **Request Body:** `{ "name": "Updated Name" }`
- **Response (`200 OK`):** `{ user }`.

### `POST /api/auth/change-password`
Verifies `currentPassword`, hashes `newPassword` with bcrypt, sets `passwordChangedAt` (invalidating previously issued tokens from earlier seconds), and returns a fresh JWT.

- **Auth required:** Yes
- **Request Body:**
```json
{
  "currentPassword": "oldPassword123",
  "newPassword": "newPassword456"
}
```
- **Response (`200 OK`):** `{ user, token }`.

### `POST /api/auth/logout`
Confirms stateless JWT logout; client discards the stored token.

- **Auth required:** Yes
- **Response (`200 OK`):** `data: null`.

---

## 4. User & Role Management (`/api/users`)

All `/api/users` endpoints require authentication (`protect`). Accounts are deactivated via `isActive: false` instead of hard-deleted so historical exam, attempt, score, and appeal references remain intact.

### `GET /api/users`
Lists users with pagination and optional filters.

- **Auth / Role:** `admin` only
- **Query Params:** `page` (default `1`), `limit` (default `20`, max `100`), `role` (`admin` | `examiner` | `candidate`), `isActive` (`true` | `false`), `q` (literal case-insensitive search on `name` or `email`).
- **Response (`200 OK`):** `data: { users: [...] }` + `pagination`.

### `POST /api/users`
Provisions a user account (`admin`, `examiner`, or `candidate`) and sets `createdBy` to the acting admin's ID.

- **Auth / Role:** `admin` only
- **Request Body:** `{ "name", "email", "password", "role", "isActive": true }`
- **Response (`201 Created`):** `data: { user }`.

### `GET /api/users/:id`
Returns a single sanitized user profile.

- **Auth / Ownership:** `admin` or the account owner (`requireSelfOrAdmin('id')`).
- **Response (`200 OK`):** `data: { user }`.

### `PATCH /api/users/:id`
Updates `name`, `role`, and/or `isActive`. Password cannot be modified here. Self-deactivation and self-demotion by the acting admin are rejected (`409 Conflict`).

- **Auth / Role:** `admin` only
- **Response (`200 OK`):** `data: { user }`.

### `PATCH /api/users/:id/status`
Activates or deactivates an account (`{ "isActive": boolean }`). Self-deactivation is rejected (`409 Conflict`).

- **Auth / Role:** `admin` only
- **Response (`200 OK`):** `data: { user }`.

---

## 5. Question Bank & Exam Authoring (`/api/authoring`)

Implemented and maintained separately in [QUESTION_BANK_AUTHORING.md](QUESTION_BANK_AUTHORING.md).

---

## 6. Shared Middleware & Contracts for Remaining Modules

Backend routes should reuse Prince's middleware instead of re-implementing auth or validation:

- `protect` (`backend/middleware/authMiddleware.js`) — validates strict `Bearer <token>` format, HS256 JWT signature & expiry, ObjectId user ID, active account status, and `passwordChangedAt` invalidation.
- `authorize(...roles)` (`backend/middleware/roleMiddleware.js`) — restricts access to `'admin'`, `'examiner'`, and/or `'candidate'`.
- `requireOwnershipOrAdmin({ Model, paramName, ownerField, resourceName })` (`backend/middleware/ownershipMiddleware.js`) — loads record by ID (`404` if missing), enforces `ownerField` match or `admin` role (`403` otherwise), attaches `req.resource`.
- `requireSelfOrAdmin(paramName)` (`backend/middleware/ownershipMiddleware.js`) — restricts access to the matching user or `admin`.
- `buildOwnerScope(user, ownerField)` (`backend/middleware/ownershipMiddleware.js`) — returns `{}` for admins and `{ [ownerField]: user._id }` for non-admins.
- `validateObjectId(paramName)` (`backend/middleware/validationMiddleware.js`) — rejects malformed ObjectIds with `400`.
- `sendSuccess(res, { statusCode, message, data, pagination })` (`backend/utils/response.js`) — standard response envelope.

Example for upcoming feature routes:

```js
router.get(
  '/attempts/:id',
  protect,
  authorize('candidate', 'admin'),
  requireOwnershipOrAdmin({
    Model: Attempt,
    ownerField: 'candidate',
    resourceName: 'Attempt',
  }),
  getAttempt
);
```

---

## 7. Environment Variables

| Variable | Required | Default | Notes |
|---|---|---|---|
| `PORT` | No | `5000` | Express server port |
| `NODE_ENV` | No | `development` | `development`, `test`, or `production` |
| `MONGODB_URI` | Yes | — | MongoDB connection string (never commit real URI) |
| `JWT_SECRET` | Yes | — | Strong random secret (32+ chars required in production) |
| `JWT_EXPIRES_IN` | No | `7d` | JWT expiry duration |
| `FRONTEND_URL` | No | `http://localhost:3000` | Single origin or comma-separated CORS allowlist |
| `ALLOW_EXAMINER_SELF_REGISTRATION` | No | `true` (dev) / `false` (prod) | Controls public `examiner` self-registration |

---

## 8. Remaining Feature Endpoints (Owned by Other Members)

- **Bhavesh** — Exam scheduling & publishing transitions (building on `/api/authoring` and `gradeSubmittedAttempt`)
- **Ajitesh** — `/api/attempts` and `/api/answers` (server-enforced deadlines, autosave, refresh recovery, idempotent submission)
- **Rishu** — Descriptive review queue, `/api/scores`, `/api/appeals`, seed data, and QA evidence
