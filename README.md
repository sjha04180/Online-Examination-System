# Online Examination System

Full-stack **Online Examination System** foundation for **Creare Mind** (**Team ID:** `TEAM-41479`, **Project ID:** `CM-PROJ-021`).

This repository establishes the initial architecture, authentication foundation, database schemas, and role-based dashboard shells so all five team members can develop features in parallel.

---

## Technology Stack

- **Frontend:** Next.js (App Router, JavaScript), React, Tailwind CSS, Axios
- **Backend:** Node.js, Express.js
- **Database:** MongoDB with Mongoose
- **Authentication:** JSON Web Tokens (`jsonwebtoken`) + Password Hashing (`bcryptjs`)
- **Version Control:** Git & GitHub

---

## Folder Structure

```text
online-examination-system/
├── frontend/
│   ├── src/
│   │   ├── app/
│   │   │   ├── (auth)/            # Login & registration pages
│   │   │   ├── (dashboard)/       # Shared dashboard hub (/dashboard)
│   │   │   ├── admin/             # Admin layout & placeholder dashboard
│   │   │   ├── examiner/          # Examiner layout & placeholder dashboard
│   │   │   ├── candidate/         # Candidate layout & placeholder dashboard
│   │   │   ├── globals.css
│   │   │   ├── layout.js          # Root App Router layout
│   │   │   └── page.js            # Landing page + live backend health check
│   │   ├── components/
│   │   │   ├── common/            # Alert, BackendStatusCard, EmptyState, LoadingSpinner
│   │   │   ├── layout/            # Navbar, Footer, DashboardShell
│   │   │   └── ui/                # Button, Card, Badge, Input
│   │   ├── hooks/                 # useAuth, useHealth
│   │   ├── lib/                   # constants, localStorage helpers
│   │   └── services/              # Axios client, authService, healthService
│   └── package.json
│
├── backend/
│   ├── config/                    # env.js, db.js
│   ├── controllers/               # authController.js, healthController.js
│   ├── middleware/                # authMiddleware.js, roleMiddleware.js, errorMiddleware.js
│   ├── models/                    # User, Question, Exam, Attempt, Answer, Score, Appeal
│   ├── routes/                    # index.js, healthRoutes.js, authRoutes.js
│   ├── services/                  # authService.js
│   ├── utils/                     # AppError.js, asyncHandler.js, jwt.js
│   ├── server.js                  # Express entry point
│   └── package.json
│
├── docs/
│   ├── API_DOCUMENTATION.md
│   └── DATABASE_SCHEMA.md
│
├── .env.example
├── .gitignore
└── README.md
```

---

## Prerequisites

- **Node.js** (v18+ recommended; verified on Node v26.14.0)
- **npm** (v9+)
- **MongoDB** (local MongoDB Community Server or MongoDB Atlas connection URI)
- **Git**

---

## Environment Variable Setup

Copy `.env.example` to `.env` in the project root (or create `backend/.env` and `frontend/.env.local`):

```bash
cp .env.example .env
```

Required variables:

| Variable | Description | Example |
|---|---|---|
| `PORT` | Express server port | `5000` |
| `NODE_ENV` | Runtime environment (`development` / `production`) | `development` |
| `MONGODB_URI` | MongoDB connection string | `mongodb://127.0.0.1:27017/online_exam_system` |
| `JWT_SECRET` | Secret key used to sign/verify JWTs | `replace_with_a_secure_random_secret_key` |
| `JWT_EXPIRES_IN` | JWT token lifetime | `7d` |
| `FRONTEND_URL` | Allowed CORS origin for Next.js | `http://localhost:3000` |
| `NEXT_PUBLIC_API_URL` | Base API URL used by the frontend Axios client | `http://localhost:5000/api` |

> **Security Note:** Never commit `.env` or `.env.local` files. They are excluded in `.gitignore`. Also note that Next.js reads `NEXT_PUBLIC_API_URL` from `frontend/.env.local` (with a development fallback to `http://localhost:5000/api`).

---

## Installation & Running Locally

### 1. Install Backend Dependencies

```bash
cd backend
npm install
```

### 2. Install Frontend Dependencies

```bash
cd ../frontend
npm install
```

### 3. Start the Backend Server

From `backend/`:

```bash
npm run dev
```

Or for standard production start:

```bash
npm start
```

The Express API starts on `http://localhost:5000` (or the configured `PORT`).

### 4. Start the Frontend Development Server

From `frontend/` (in a second terminal):

```bash
npm run dev
```

Open `http://localhost:3000` in your browser.

---

## API Health Check Verification

Verify the backend and MongoDB connection using `curl`, PowerShell, or a browser:

```bash
curl http://localhost:5000/api/health
```

Expected response (`200 OK`):

```json
{
  "success": true,
  "message": "Online Examination System API is running",
  "data": {
    "service": "online-exam-system-backend",
    "status": "healthy",
    "environment": "development",
    "uptimeSeconds": 4,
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

The Next.js home page (`/`) and `/admin` dashboard also render a live **Backend & Database Connectivity** card that automatically calls `GET /api/health` through Axios.

---

## Question Bank and Exam Authoring

- Sign in as an examiner and open `/examiner/authoring` to add reusable questions and assemble draft exams.
- Use the question bank filters to find questions by category or difficulty. The draft exam totals are calculated from the marks assigned to its questions.
- The authoring API is mounted at `/api/authoring`. Objective grading runs via `gradeSubmittedAttempt` when candidates submit attempts.

## Manual Descriptive Review, Results & Appeals

- **Examiner/Admin:** Open `/examiner/reviews` to grade descriptive answers with validation and override protection, `/examiner/results` to monitor and publish scores, and `/examiner/appeals` to resolve appeals with optional mark adjustments and audit history.
- **Candidate:** Open `/candidate/results` to view published scores, per-question breakdowns, and feedback (unpublished attempts hide marks), and `/candidate/appeals` to track submitted appeals.
- **Local Demo Seed Data:** From `backend/`, run `npm run seed` to create fictional local test accounts, a published exam with mixed objective/descriptive questions, a pending-review attempt, and a published result with a pending appeal. (Demo script refuses to run in `NODE_ENV=production`.)

---

## Additional Documentation

- [API Documentation](docs/API_DOCUMENTATION.md)
- [Database Schema Documentation](docs/DATABASE_SCHEMA.md)
- [Question Bank & Exam Authoring](docs/QUESTION_BANK_AUTHORING.md)
- [QA Acceptance Matrix](docs/QA_ACCEPTANCE_MATRIX.md)
- [Release Evidence & Walkthrough](docs/RELEASE_EVIDENCE.md)
