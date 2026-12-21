# Online Examination System

Enterprise full-stack **Online Examination System** developed for **Creare Mind** (**Team ID:** `TEAM-41479`, **Project ID:** `CM-PROJ-021`).

Designed with a dark-header, neutral-surface, enterprise-blue UI architecture supporting end-to-end digital assessment authoring, scheduled examination delivery, server-enforced timers, real-time autosave & recovery, objective auto-grading, descriptive manual evaluation, score publication, grade appeals, and security audit logging.

---

## Core Features

- **Authentication & Security:** JWT (HS256) authentication, `bcryptjs` password hashing, `passwordChangedAt` token invalidation, Helmet HTTP headers, rate limiting on auth & autosave routes, NoSQL operator sanitization, and centralized `AuditLog` tracking.
- **Admin Control Center (`/admin`):** Live database KPIs, User & Role Directory (`/admin/users`), Platform Exam Oversight (`/admin/exams`), and Security Audit Trail (`/admin/audit-logs`).
- **Examiner Workspace (`/examiner`):**
  - **Exam Builder & Question Bank (`/examiner/authoring`):** Create exams directly using inline Question & Answer boxes (`mcq`, `true_false`, `short_answer`, `descriptive`) or reuse bank items; configure marks, negative marking, scheduling windows (`scheduledStart` / `scheduledEnd`), candidate eligibility, and publish/unpublish/archive lifecycle.
  - **Descriptive Review Queue (`/examiner/reviews`):** Grade manual responses with feedback and optimistic concurrency checks.
  - **Results & Appeals (`/examiner/results`, `/examiner/appeals`):** Publish finalized results and resolve candidate appeals with reconciled scores.
- **Candidate Portal (`/candidate`):** View assigned/upcoming exams and instructions, take timed exams (`/candidate/attempts/[attemptId]`) with server-anchored countdown, question palette, mark-for-review, debounced autosave, refresh recovery, idempotent submission, published scorecards, and appeals.
- **Profile & Account Security (`/profile`):** Update display name and change password for any role.

---

## Technology Stack

- **Frontend:** Next.js 15 (App Router), React 19, Tailwind CSS, Axios
- **Backend:** Node.js, Express.js, Helmet, `express-rate-limit`
- **Database:** MongoDB / MongoDB Atlas (`online_exam_system`) with Mongoose
- **Authentication:** `jsonwebtoken` + `bcryptjs`
- **Testing & CI:** Node Test Runner (`node --test`), Playwright (`playwright-core`), GitHub Actions

---

## Architecture

```text
online-examination-system/
├── frontend/
│   ├── e2e/                     # Playwright E2E browser suite (e2e.mjs)
│   ├── src/
│   │   ├── app/
│   │   │   ├── (auth)/          # /login, /register
│   │   │   ├── (dashboard)/     # /dashboard hub
│   │   │   ├── admin/           # /admin, /admin/users, /admin/exams, /admin/audit-logs
│   │   │   ├── examiner/        # /examiner, /authoring, /reviews, /results, /appeals
│   │   │   ├── candidate/       # /candidate, /attempts/[attemptId], /results, /appeals
│   │   │   ├── profile/         # /profile (account settings & password change)
│   │   │   ├── icon.svg
│   │   │   ├── layout.js
│   │   │   └── page.js          # Enterprise landing page
│   │   ├── components/          # common/, layout/, ui/, home/, candidate/
│   │   ├── hooks/               # useAuth, useHealth, useExamTimer, useAnswerAutosave
│   │   ├── lib/                 # constants, storage, examHelpers
│   │   └── services/            # api, authService, adminService, attemptService, scoreService, appealService
│   ├── Dockerfile
│   └── package.json
├── backend/
│   ├── config/                  # env.js (dbName resolution), db.js
│   ├── controllers/             # admin, auth, user, health, attempt, answer, score, appeal
│   ├── middleware/              # auth, role, ownership, validation, sanitize, rateLimit, error
│   ├── models/                  # User, Question, Exam, Attempt, Answer, Score, Appeal, AuditLog
│   ├── routes/                  # index, admin, authoring, auth, user, health, attempt, answer, score, appeal
│   ├── services/                # Business logic & grading engines
│   ├── scripts/seed.js          # Idempotent fictional local dev seed
│   ├── tests/                   # Unit + MongoDB integration test suites
│   ├── utils/                   # AppError, asyncHandler, jwt, response
│   ├── Dockerfile
│   └── package.json
├── docs/
│   ├── PROJECT_AUDIT.md
│   ├── API_DOCUMENTATION.md
│   ├── DATABASE_SCHEMA.md
│   ├── DEPLOYMENT_GUIDE.md
│   ├── SECURITY_CHECKLIST.md
│   └── TESTING_REPORT.md
├── .github/workflows/ci.yml
├── docker-compose.yml
├── .env.example
└── README.md
```

---

## Installation & Environment Setup

### 1. Install Dependencies

```bash
cd backend && npm install
cd ../frontend && npm install
```

### 2. Configure Environment Variables

Copy `.env.example` to `.env` in the repository root (or `backend/.env`) and create `frontend/.env.local` if overriding the API URL:

```bash
cp .env.example .env
```

Generate a strong `JWT_SECRET`:
```bash
node -e "console.log(require('crypto').randomBytes(64).toString('hex'))"
```

Ensure `MONGODB_URI` points to your MongoDB Atlas or local MongoDB instance (database `online_exam_system` is enforced by default). Never commit `.env` or `frontend/.env.local`.

---

## Running Locally

### 1. Seed Fictional Demo Data (Local / Dev Only)

```bash
cd backend
npm run seed
```

Fictional demo accounts created by `seed.js` (default password `DemoPass@123`, configurable via `SEED_*_PASSWORD` env vars):
- **Admin:** `admin.demo@exam.local`
- **Examiner:** `examiner.demo@exam.local`
- **Candidate 1 (pending descriptive review):** `candidate1.demo@exam.local`
- **Candidate 2 (published score + pending appeal):** `candidate2.demo@exam.local`

### 2. Start Backend & Frontend

In terminal 1 (`backend/`):
```bash
npm run dev
```
*(Or `npm start` for production mode on `http://localhost:5000`.)*

In terminal 2 (`frontend/`):
```bash
npm run dev
```
*(Or `npm run build && npm run start` for production mode on `http://localhost:3000`.)*

---

## Running Tests

### Backend Unit & MongoDB Integration Tests
From `backend/` (with local MongoDB running for integration suites):
```powershell
$env:AUTH_TEST_MONGO_URI="mongodb://127.0.0.1:27017"
$env:AUTHORING_TEST_MONGO_URI="mongodb://127.0.0.1:27017"
$env:ATTEMPT_TEST_MONGO_URI="mongodb://127.0.0.1:27017"
$env:RESULTS_TEST_MONGO_URI="mongodb://127.0.0.1:27017"
$env:PLATFORM_TEST_MONGO_URI="mongodb://127.0.0.1:27017"
npm test
```

### Frontend Production Build & Playwright E2E
From `frontend/` (with backend and frontend running):
```bash
npm run build
npm run test:e2e
```

---

## Documentation Index

- [Project Audit](docs/PROJECT_AUDIT.md)
- [API Documentation](docs/API_DOCUMENTATION.md)
- [Database Schema](docs/DATABASE_SCHEMA.md)
- [Deployment Guide](docs/DEPLOYMENT_GUIDE.md)
- [Security Checklist](docs/SECURITY_CHECKLIST.md)
- [Testing Report](docs/TESTING_REPORT.md)
