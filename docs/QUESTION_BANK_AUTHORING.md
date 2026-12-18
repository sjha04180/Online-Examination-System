# Question Bank & Exam Management — CM-PROJ-021

## Try the feature
1. Use a local test database and configure the backend/frontend as in the README. Do not use any MongoDB URI pasted into a group chat.
2. Sign in with an examiner account. Open **Examiner Workspace → Question Bank & Exams** (`/examiner/authoring`).
3. Create a question with a title, prompt, category, subject, difficulty and marks. For MCQ, enter distinct choices and tick at least one correct answer. True/false, normalized exact-match short-answer, and manually evaluated descriptive questions are also supported.
4. In **Exam blueprints**, add questions to a draft, reorder them and optionally override marks. Total marks are computed by the server. You can edit a draft; publishing and scheduling are intentionally not part of this module.

## API contract
All routes are under `/api/authoring` and require an active admin or examiner. Examiners only see or change their own resources; admins can manage all. Candidate accounts cannot use these endpoints. Auth uses the existing Bearer token.

- `GET /questions?page=1&category=Math&difficulty=hard&type=mcq&subject=General&q=prime`: optional filters and literal search. Returns 50 per page with `pagination.hasNext`.
- `POST /questions`, `GET /questions/:id`, `PUT /questions/:id`, `DELETE /questions/:id`. PUT replaces authoring fields. DELETE removes a question from the active bank without destroying exam history.
- `GET /exams?page=1`, `POST /exams`, `GET /exams/:id`, `PUT /exams/:id`. PUT only applies to drafts and rebuilds their snapshot. Server derives order from the array, computes totals and rejects duplicate, missing or inaccessible questions. Example:
  `{"title":"Midterm","subject":"Math","durationMinutes":60,"passingMarks":2,"questions":[{"question":"123456789012345678901234","marksOverride":4}]}`
- Existing drafts created before this module need to be saved again before they can be graded. Scheduling/publishing should reject drafts without an existing snapshot, and must not repopulate live question keys from the bank.
- Examinee-facing delivery: explicitly select `+gradingBlueprint` server-side, then project it through `candidateBlueprint(snapshot)`. This preserves choice order without disclosing keys. Do not expose raw Question documents or grading snapshots to candidates.
- Submission: once answers are frozen and Attempt is `submitted` or `auto_submitted`, call `gradeSubmittedAttempt(String(attempt._id), {session})` from `backend/services/gradeSubmittedAttempt.js`. The optional session allows use inside the submission transaction. This updates saved objective Answer rows, returns the objective subtotal and manual count, and never publishes a score. Missing answers get zero, wrong answers incur the configured penalty, and MCQ requires the exact set of zero-based IDs. Descriptive rows are left untouched. Do not re-run after the attempt is finalized as `evaluated`. Results owns combining manual marks and objective subtotal, applying any final floor/passing policy, and publishing scores.
- Deployment handoff: keep databases/secrets outside git; the project's starter auth permits examiner self-registration. Before public deployment, the authentication owner should approve and implement controlled examiner provisioning. No existing team auth policy was changed.

## Tests
`node --test backend/tests/*.test.js` runs the pure tests. To also run actual HTTP/database tests, use a disposable localhost MongoDB and set `AUTHORING_TEST_MONGO_URI=mongodb://127.0.0.1:27019/`. The test creates and drops a uniquely named temporary database; never run it against the shared database. Build with `cd frontend && npm ci && npm run build`.
