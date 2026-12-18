# API Documentation

**Base URL (Local):** `http://localhost:5000/api`

All responses follow a consistent JSON envelope:

```json
{
  "success": true,
  "message": "Human-readable status message",
  "data": {}
}
```

Error responses return:

```json
{
  "success": false,
  "message": "Error description"
}
```

---

## 1. Health Check

### `GET /api/health`
Verifies Express server availability and MongoDB connection state.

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

---

## 2. Authentication Foundation (`/api/auth`)

### `POST /api/auth/register`
Registers a new `candidate` (default) or `examiner` account. Public self-registration for `admin` is rejected (`403 Forbidden`).

- **Auth required:** No
- **Request Body:**
```json
{
  "name": "Candidate Name",
  "email": "candidate@example.com",
  "password": "password123",
  "role": "candidate"
}
```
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
      "lastLoginAt": null,
      "createdAt": "..."
    },
    "token": "<jwt_token>"
  }
}
```

### `POST /api/auth/login`
Authenticates an existing user and returns a signed JWT.

- **Auth required:** No
- **Request Body:**
```json
{
  "email": "candidate@example.com",
  "password": "password123"
}
```
- **Response (`200 OK`):** Returns `{ user, token }`.

### `GET /api/auth/me`
Returns the currently authenticated user profile.

- **Auth required:** Yes (`Authorization: Bearer <jwt_token>`)
- **Response (`200 OK`):** Returns `{ user }`.

---

## 3. Role-Based Access Middleware

Backend routes use:
- `protect` (`backend/middleware/authMiddleware.js`) — validates Bearer JWT and active account status.
- `authorize(...roles)` (`backend/middleware/roleMiddleware.js`) — restricts route access to `'admin'`, `'examiner'`, and/or `'candidate'`.

Example for upcoming feature modules:

```js
router.post('/exams', protect, authorize('examiner', 'admin'), createExam);
```

---

## 4. Planned Feature Endpoints (Next Sprint)

- `/api/users` — Admin user & role management
- `/api/questions` — Question bank CRUD (`Examiner` / `Admin`)
- `/api/exams` — Exam creation, scheduling, and publishing
- `/api/attempts` — Candidate exam start, timer tracking, and submission
- `/api/answers` — Answer persistence and evaluation
- `/api/scores` — Automated & manual score publication
- `/api/appeals` — Candidate grade appeal submission & Examiner review
