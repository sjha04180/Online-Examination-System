# QA & Acceptance Matrix

**Owner:** Rishu (`feature/rishu-results-qa`)  
**Date:** 2026-12-21  
**Policy:** Only tests actually executed with verified output are marked `PASS`. Cases requiring a live MongoDB instance or browser session that were not executed in this environment are explicitly marked `SKIP` / `NOT TESTED`.

---

## Automated Test Command & Summary

```powershell
cd Online-Examination-System\backend
node --test tests/*.test.js
```

**Actual Result (2026-12-21):**
- Total test cases: `35`
- Passed: `31`
- Failed: `0`
- Skipped: `4` (disposable local MongoDB integration tests require `*_TEST_MONGO_URI` pointing to a local `mongod` instance)

---

## Acceptance Matrix

| # | Requirement Area | Verification Method / Test Case | Status | Evidence / Notes |
|---|---|---|---|---|
| 1 | Server-side deadline enforcement | `tests/attempt.test.js` (`computeExpiresAt`, `isAttemptExpired`, `computeRemaining`, expired attempt auto-submit rejecting edits) | **PASS** | Automated unit tests passed. Live MongoDB test (`attempt.integration.test.js`) **SKIP** (no local `mongod`). |
| 2 | Refresh restoring saved answers | `tests/attempt.test.js` (`startOrResumeAttempt` resumes active attempt, `buildAttemptPayload` returns saved answers) | **PASS (Unit)** / **NOT TESTED (Browser E2E)** | Unit test passed; live browser reload verification pending local MongoDB + frontend server run. |
| 3 | Duplicate submission idempotency | `tests/attempt.test.js` (repeated `submitAttempt` returns `alreadySubmitted: true` without re-grading) | **PASS (Unit)** / **SKIP (DB Integration)** | Unit test passed; `attempt.integration.test.js` skipped without local `mongod`. |
| 4 | Authentication, RBAC & record ownership | `tests/auth.test.js`, `tests/auth.integration.test.js` (HTTP guard), `tests/results.test.js` (`assertStaffCanAccessExam`, `getResultByAttemptId` blocking intruder & unpublished) | **PASS (Unit + HTTP)** / **SKIP (DB Integration)** | 401/403/ownership guards verified in unit tests and HTTP foundation test. |
| 5 | Invalid input & validation errors | `tests/authoring.test.js`, `tests/attempt.test.js`, `tests/results.test.js` (`validateReviewInput`, `validateRemarks`, `validateAppealCreationInput`, `validateAppealReviewInput`) | **PASS** | Negative marks, marks > maxMarks, >2 decimals, non-numbers, short/long reasons, missing resolution notes all rejected (`400`). |
| 6 | Network failure & recovery | `frontend/src/hooks/useAnswerAutosave.js` & `ExamAttemptPage` retry UI (code present from Ajitesh module) | **NOT TESTED** | Requires live browser DevTools offline/throttling test against running backend + MongoDB. |
| 7 | Objective grading & descriptive manual review | `tests/authoring.test.js` (exact sets, penalties, blanks, manual entries) + `tests/results.test.js` (`calculateScoreTotals`, override/bounds validation) | **PASS (Unit)** / **SKIP (DB Integration)** | `results.integration.test.js` covers full HTTP flow once `RESULTS_TEST_MONGO_URI` is provided. |
| 8 | Result visibility & appeal workflow | `tests/results.test.js` (candidate blocked before publish, answer keys stripped after publish, appeal input/resolution validation, concurrent `reviewAppeal` lock) | **PASS (Unit)** / **SKIP (DB Integration)** | Atomic appeal lock prevents concurrent `Answer`/`Score` overwrites; duplicate appeal prevention, resolved-appeal lock, and `adjustedMarks` recomputation covered in `results.integration.test.js` (**SKIP** without local `mongod`). |
| 9 | Loading, empty, error & responsive UI states | Static review & Next.js production build check (`npx next build`) | **PASS (Build)** / **NOT TESTED (Browser E2E)** | Production build compiled cleanly (`16/16` routes generated, `0` errors). Live browser viewport screenshots still to be captured. |

---

## Integration Tests Requiring Local Disposable MongoDB

Run these locally whenever a disposable MongoDB server is running on `127.0.0.1:27017` (do **not** point at the shared team cluster):

```powershell
$env:AUTH_TEST_MONGO_URI="mongodb://127.0.0.1:27017"
$env:AUTHORING_TEST_MONGO_URI="mongodb://127.0.0.1:27017"
$env:ATTEMPT_TEST_MONGO_URI="mongodb://127.0.0.1:27017"
$env:RESULTS_TEST_MONGO_URI="mongodb://127.0.0.1:27017"
cd Online-Examination-System\backend
node --test tests/*.test.js
```

---

## Known Security & Environment Findings

1. **Credential exposure remediated in branch history:** A prior commit (`c8f3291`) accidentally placed a MongoDB Atlas URI inside `.env.example`. That commit has been removed from `feature/rishu-results-qa` via history rewrite (replaced by `17bb3a1` and force-pushed to GitHub), and `.env.example` contains only `mongodb://127.0.0.1:27017/online_exam_system`. **Action required by repo owner/team:** Rotate that Atlas database user password immediately in case GitHub cached the old commit SHA or bots scraped it before cleanup.
2. **Local MongoDB unavailable in automated environment:** Integration suites touching MongoDB were honestly marked `SKIP` above and must be executed against a disposable local `mongod` before final production sign-off.
3. **Exam publishing workflow (Bhavesh's module):** Publishing transitions and `allowedCandidates` management are not yet exposed via `/api/authoring`; the seed script creates a properly snapshotted published exam for QA walkthroughs.
