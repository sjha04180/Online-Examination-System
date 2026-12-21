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

## 8. Candidate Attempts & Answers (`/api/attempts`, `/api/answers`)

Owned by **Ajitesh**. All endpoints require `protect` and `authorize('candidate')`. Candidate identity is always derived from `req.user._id`; any `candidate` field supplied in request payloads is ignored.

**Security guarantees:**
- Candidate responses never expose `Question.options.isCorrect`, `Question.correctAnswer`, `Exam.gradingBlueprint`, `Exam.allowedCandidates`, `Answer.isCorrect`, `Answer.marksAwarded`, `Answer.evaluatedBy`, `Answer.evaluatedAt`, or objective grading subtotals.
- All deadlines (`expiresAt`, `remainingMs`, `remainingSeconds`, `serverTime`) are computed and enforced on the server.
- Ownership is enforced on every attempt and answer operation (`403 Forbidden` for another candidate's attempt).
- Repeated start requests resume an existing `in_progress` attempt instead of creating duplicates; concurrent start races are handled via the unique `{ exam, candidate, attemptNumber }` index.
- Repeated submission requests are idempotent and never re-grade or corrupt attempt state.

### `GET /api/attempts/exams`
Lists published exams assigned to the authenticated candidate (`allowedCandidates` includes `req.user._id`), enriched with availability status (`available` | `upcoming` | `closed` | `not_ready`), `canStart`, `canResume`, `actionState`, and `latestAttempt` summary (lazily auto-submitting any expired `in_progress` attempt).

### `GET /api/attempts/exams/:examId`
Returns sanitized exam instructions, schedule window, question count, question type breakdown, negative marking flag, availability, and `latestAttempt` summary for an assigned published exam. Question prompts and options are not returned before an attempt starts.

### `GET /api/attempts`
Lists all attempts owned by the authenticated candidate (with exam metadata). Lazily auto-submits any expired `in_progress` attempt.

### `POST /api/attempts`
Starts a new attempt (`201 Created`) or resumes an existing `in_progress` attempt (`200 OK`, `resumed: true`).

- **Request Body:** `{ "examId": "<24-hex ObjectId>" }`
- **Checks:** Exam must be `published`, assigned to `req.user._id`, have a finalized `gradingBlueprint` snapshot, and be within `[scheduledStart, scheduledEnd)`.
- **Deadline:** `expiresAt = min(startedAt + durationMinutes, scheduledEnd)` when `scheduledEnd` is set.
- **Errors:** `400` (`INVALID_ID`), `404` (`EXAM_NOT_FOUND`), `409` (`EXAM_NOT_STARTED` | `EXAM_CLOSED` | `EXAM_NOT_READY` | `ATTEMPT_EXPIRED` | `ATTEMPT_ALREADY_SUBMITTED`).

### `GET /api/attempts/:id`
Retrieves an attempt owned by the authenticated candidate for refresh recovery and resume. If `in_progress` and active, returns sanitized questions (projected through `candidateBlueprint`), saved answers, `serverTime`, `expiresAt`, `remainingMs`, and `remainingSeconds`. If expired, atomically auto-submits it and returns the locked submission summary (`autoSubmitted: true`).

### `POST /api/attempts/:id/submit`
Atomically transitions an `in_progress` attempt to `submitted` (or `auto_submitted` if server deadline has passed), invokes `gradeSubmittedAttempt(String(attempt._id))`, and returns a locked summary without exposing grading scores.

- **Idempotency:** Calling submit on an already `submitted`, `auto_submitted`, or `evaluated` attempt returns `200 OK` with `alreadySubmitted: true` without re-grading.
- **Errors:** `400` (`INVALID_ID`), `403` (`FORBIDDEN`), `404` (`ATTEMPT_NOT_FOUND`).

### `PUT /api/answers`
Upserts a single candidate answer for an active, unexpired attempt owned by the authenticated candidate.

- **Request Body:**
  ```json
  {
    "attemptId": "<24-hex ObjectId>",
    "questionId": "<24-hex ObjectId>",
    "selectedOptionIndexes": [0, 2],
    "textResponse": ""
  }
  ```
- **Validation (against server-side `gradingBlueprint`):**
  - `mcq`: unique integer indexes within option bounds; empty array clears answer.
  - `true_false`: 0 or 1 integer index within option bounds.
  - `short_answer`: string, trimmed, max `1000` chars.
  - `descriptive`: string, trimmed, max `10000` chars.
- **Response (`200 OK`):** `{ answer, expiresAt, remainingMs, remainingSeconds, serverTime }`.
- **Errors:** `400` (`INVALID_ID` | `INVALID_QUESTION` | `VALIDATION_ERROR`), `403` (`FORBIDDEN`), `404` (`ATTEMPT_NOT_FOUND`), `409` (`ATTEMPT_EXPIRED` | `ATTEMPT_NOT_EDITABLE`).

### `GET /api/answers/attempt/:attemptId`
Returns sanitized saved answers for an active `in_progress` attempt owned by the authenticated candidate. Returns `409` (`ATTEMPT_NOT_EDITABLE`) once submitted or expired.

---

## 9. Manual Review, Scores & Results (`/api/scores`)

Owned by **Rishu**. All endpoints require `protect`.

**Authorization & data protection rules:**
- **Review queue & manual descriptive grading:** `examiner` (only exams where `exam.createdBy === req.user._id`) and `admin` (all exams). Candidates receive `403`.
- **Publishing scores:** `examiner` (owned exams) and `admin` only. Cannot publish while `manualPendingCount > 0` (`409 PENDING_MANUAL_REVIEW`) or twice (`409 ALREADY_PUBLISHED`).
- **Candidate results:** `candidate` can access only their own **published** scores. Unpublished attempts never leak marks, correctness, `correctAnswer`, or `gradingBlueprint`.

### `GET /api/scores/review-queue`
Lists submitted/auto-submitted/evaluated attempts for exams containing descriptive questions.
- **Auth / Role:** `examiner` (owned exams), `admin` (all exams)
- **Query Params:** `status` (`pending_review` | `ready_to_publish` | `published`), `pendingOnly` (`true` | `false`), `examId`, `q`, `page`, `limit`.
- **Response (`200 OK`):** `data: { items, stats }`, `pagination`.

### `GET /api/scores/review-queue/:attemptId`
Returns full grading context for one submitted attempt (exam, candidate, objective summary, descriptive prompts/responses, existing marks, reviewer identity/timestamps, and score summary).
- **Auth / Role:** `examiner` (owned exam), `admin`.

### `PUT /api/scores/review-queue/:attemptId/answers/:questionId`
Awards marks and feedback for a single descriptive answer (upserting an `Answer` record if left blank). Automatically creates/recomputes the linked `Score` document.
- **Auth / Role:** `examiner` (owned exam), `admin`.
- **Request Body:** `{ "marksAwarded": 7.5, "feedback": "Well explained", "confirmOverride": false, "expectedUpdatedAt": null }`
- **Validation:** `0 <= marksAwarded <= maxMarks`, max 2 decimals, `feedback <= 2000` chars. Question must be `descriptive`.
- **Duplicate/override guard:** Re-grading an already reviewed answer requires `confirmOverride: true`; stale `expectedUpdatedAt` returns `409 CONCURRENT_MODIFICATION`; published scores are locked (`409 SCORE_ALREADY_PUBLISHED`).

### `POST /api/scores/attempt/:attemptId/compute`
Idempotently refreshes objective grading if needed and recomputes the `Score` document (`objectiveMarks`, `descriptiveMarks`, `obtainedMarks`, `percentage`, `passed`, `manualPendingCount`, `status`). Locked once published (`409`).
- **Auth / Role:** `examiner` (owned exam), `admin`.

### `POST /api/scores/:id/publish`
Publishes a completed score (`status: 'published'`, `publishedAt`, `publishedBy`, optional `remarks`) and ensures `Attempt.status = 'evaluated'`.
- **Auth / Role:** `examiner` (owned exam), `admin`.

### `GET /api/scores`
Lists scores for examiner-owned exams (all for admin), filterable by `examId`, `status`, `passed`, `q`, `page`, `limit`.
- **Auth / Role:** `examiner`, `admin`.

### `GET /api/scores/me`
Lists the authenticated candidate's `publishedResults` and `pendingResults` (status-only, zero marks leaked for unpublished attempts).
- **Auth / Role:** `candidate`.

### `GET /api/scores/attempt/:attemptId` and `GET /api/scores/:id`
Returns detailed per-question breakdown and score summary.
- **Auth / Role:** `candidate` (own **published** result only; `403` for other candidate, `409 RESULT_NOT_PUBLISHED` if unpublished), `examiner` (owned exam), `admin`.

---

## 10. Appeals (`/api/appeals`)

Owned by **Rishu**. All endpoints require `protect`.

### `POST /api/appeals`
Submits an appeal for the authenticated candidate's own published score/attempt (optionally tied to a specific `answerId`).
- **Auth / Role:** `candidate`.
- **Request Body:** `{ "scoreId": "...", "attemptId": "...", "answerId": null, "reason": "10-2000 chars" }`
- **Guards:** `403` for another candidate's score, `409 RESULT_NOT_PUBLISHED` before publication, `409 DUPLICATE_APPEAL` if an active (`pending`/`under_review`) appeal exists for the same `(score, answer)`.

### `GET /api/appeals/me`
Returns only appeals owned by the authenticated candidate.
- **Auth / Role:** `candidate`.

### `GET /api/appeals`
Lists appeals scoped to examiner's exams (all for admin), filterable by `status` (`pending` | `under_review` | `approved` | `rejected`), `examId`, `page`, `limit`.
- **Auth / Role:** `examiner`, `admin`.

### `GET /api/appeals/:id`
Returns a single appeal with `statusHistory` (candidate owner, owning examiner, or admin only).

### `PATCH /api/appeals/:id/review`
Moves an appeal to `under_review`, `approved`, or `rejected`. Appends a `statusHistory` entry and sets `reviewedBy`, `reviewedAt`, and `resolutionNotes`.
- **Auth / Role:** `examiner` (owned exam), `admin`.
- **Request Body:** `{ "status": "approved", "resolutionNotes": "Required for approved/rejected", "adjustedMarks": 9 }`
- **Guards:** Already-resolved appeals (`approved`/`rejected`) are locked (`409 APPEAL_ALREADY_RESOLVED`). Optional `adjustedMarks` is allowed only on `approved`, validated against question/exam bounds, and recomputes the `Score` document.

---

## 11. Remaining Feature Endpoints (Owned by Other Members)

- **Bhavesh** — Exam scheduling & publishing transitions (must populate `allowedCandidates` and preserve `gradingBlueprint` snapshot when publishing; optional `maxAttempts` field can be added later to support retakes)
