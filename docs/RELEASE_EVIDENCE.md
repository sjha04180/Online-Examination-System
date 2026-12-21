# Release Evidence & Walkthrough

**Owner:** Rishu (`feature/rishu-results-qa`)  
**Project:** Online Examination System (`CM-PROJ-021`, `TEAM-41479`)

---

## 1. Security Hygiene Reminder

- Never commit real `.env`, `.env.local`, MongoDB Atlas URIs, JWT secrets, or real user data.
- A prior commit (`c8f3291`) accidentally added a MongoDB Atlas connection string to `.env.example`. It has been scrubbed from `feature/rishu-results-qa` on GitHub and locally (force-pushed clean commit `17bb3a1`), and `.env.example` uses `mongodb://127.0.0.1:27017/online_exam_system`. **Team action:** rotate the exposed Atlas password and verify no `.env` files are tracked.

---

## 2. Fictional Local Seed Data (`backend/scripts/seed.js`)

Run against a **local or staging** database (refuses to run when `NODE_ENV=production` unless `ALLOW_PROD_SEED=true`):

```bash
cd backend
npm run seed
```

### Seeded Fictional Accounts

| Role | Email | Password | Seeded State |
|---|---|---|---|
| Admin | `admin.demo@exam.local` | `SEED_ADMIN_PASSWORD` (default local demo) | Full oversight access |
| Examiner | `examiner.demo@exam.local` | `SEED_EXAMINER_PASSWORD` (default local demo) | Owns the demo exam, review queue, results & appeals |
| Candidate 1 | `candidate1.demo@exam.local` | `SEED_CANDIDATE_PASSWORD` (default local demo) | Submitted attempt awaiting descriptive manual review |
| Candidate 2 | `candidate2.demo@exam.local` | `SEED_CANDIDATE_PASSWORD` (default local demo) | Published result with 1 pending appeal |

### Seeded Exam & Records
- **Exam:** `Full-Stack Web Engineering Demo Exam` (45 min, 30 marks total, passing 12 marks)
  - Q1: MCQ with negative marking (4 marks, -1 penalty)
  - Q2: True/False (2 marks)
  - Q3: Short Answer (4 marks, expected `PUT`)
  - Q4 & Q5: Descriptive (10 marks each)
- **Attempt A (Candidate 1):** `submitted` — objective answers auto-graded; both descriptive answers queued for manual review.
- **Attempt B (Candidate 2):** `evaluated` + `Score` `published` — objective & descriptive graded, remarks added, 1 `pending` appeal referencing Q5.

---

## 3. End-to-End Walkthrough Checklist

1. **Publish Exam:** Ensure a published exam exists with `gradingBlueprint` and `allowedCandidates` (automated via `npm run seed`).
2. **Start Attempt (Candidate):** Log in as a candidate → `/candidate` → click **Start Exam** → navigates to `/candidate/attempts/[attemptId]`.
3. **Autosave & Refresh Recovery:** Answer MCQ/descriptive questions, observe `Saved` indicator, refresh the page, verify answers and server timer restore.
4. **Submit Attempt:** Click **Submit Exam** → confirm → attempt transitions atomically to `submitted` and objective answers are auto-graded (no scores leaked to candidate).
5. **Manual Descriptive Review (Examiner):** Log in as `examiner.demo@exam.local` → `/examiner/reviews` → open Candidate 1's submission → enter marks (`0` to maxMarks) and feedback → click **Save Review** → verify reviewer name & timestamp recorded → test duplicate override warning.
6. **Publish Result (Examiner):** Once all descriptive questions are reviewed, click **Publish Result** (or publish from `/examiner/results`).
7. **View Result (Candidate):** Log in as Candidate 1/2 → `/candidate/results` → open breakdown → verify marks, percentage, pass/fail, feedback, and that answer keys are hidden.
8. **Submit & Resolve Appeal:** Candidate submits an appeal on `/candidate/results/[attemptId]` → track on `/candidate/appeals` → Examiner/Admin opens `/examiner/appeals` → marks `Under Review` → approves with optional adjusted marks or rejects with required notes → verify updated score & status history.

---

## 4. Screenshots Checklist (To Capture Against Live Environment)

Save screenshots locally (e.g. `docs/screenshots/`) after starting MongoDB, backend, and frontend with `npm run seed`:
- [ ] `01-examiner-review-queue.png` — `/examiner/reviews` with pending, ready, and published counts
- [ ] `02-examiner-grading-detail.png` — `/examiner/reviews/[attemptId]` grading a descriptive answer
- [ ] `03-examiner-results-publish.png` — `/examiner/results` showing scores and Publish button
- [ ] `04-candidate-results.png` — `/candidate/results` showing published score & awaiting publication row
- [ ] `05-candidate-breakdown-appeal.png` — `/candidate/results/[attemptId]` breakdown + appeal form
- [ ] `06-examiner-appeals-resolution.png` — `/examiner/appeals` resolving an appeal with status history
- [ ] `07-mobile-responsive-view.png` — mobile viewport (`375px`) verifying responsive tables/cards

*Note: Live screenshots were not captured automatically in this session because no running MongoDB instance was configured.*

---

## 5. Deployment Status & Verification Checklist

- **Frontend URL:** *(Pending team confirmation — Vercel / Netlify / host)*
- **Backend API URL:** *(Pending team confirmation — Render / Railway / host)*
- **Required Env Vars:** See `.env.example` (ensure `NODE_ENV=production`, strong random 32+ char `JWT_SECRET`, `FRONTEND_URL` set to exact deployed frontend origin, and `NEXT_PUBLIC_API_URL` set to deployed `/api` base URL).
- **Readiness Probe:** Verify `GET /api/health/ready` returns `200 OK` (`database.state === "connected"`).
- **Post-Deploy Smoke Test:** Verify CORS from frontend origin, login, `/api/scores/review-queue` (401 without token, 403 for candidate), and `/api/scores/me` (candidate own results).
