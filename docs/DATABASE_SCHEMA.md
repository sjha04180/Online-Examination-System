# Database Schema Design

Database: **MongoDB** (via **Mongoose**)  
Models location: `backend/models/`

All models enable `{ timestamps: true }`, which automatically maintains `createdAt` and `updatedAt` fields.

---

## Entity Relationship Overview

```text
User (admin | examiner | candidate)
 ├──< Question (createdBy -> User)
 ├──< Exam (createdBy -> User, questions[].question -> Question, allowedCandidates[] -> User)
 ├──< Attempt (exam -> Exam, candidate -> User)
 │     ├──< Answer (attempt -> Attempt, exam -> Exam, question -> Question, candidate -> User, evaluatedBy -> User)
 │     └─── Score (attempt -> Attempt [1:1], exam -> Exam, candidate -> User, gradedBy -> User)
 │           └──< Appeal (score -> Score, attempt -> Attempt, answer -> Answer, candidate -> User, reviewedBy -> User)
```

---

## 1. User (`backend/models/User.js`)

| Field | Type | Constraints / Notes |
|---|---|---|
| `name` | String | Required, trimmed, max 100 chars |
| `email` | String | Required, unique, lowercase, trimmed |
| `password` | String | Required, min 6 chars, `select: false`, hashed with `bcryptjs` |
| `role` | String | Enum: `['admin', 'examiner', 'candidate']`, default `'candidate'`, indexed |
| `isActive` | Boolean | Default `true` |
| `createdBy` | ObjectId (`User`) | Optional ownership/audit field for admin-provisioned accounts |
| `lastLoginAt` | Date | Updated on successful login |
| `passwordChangedAt` | Date | Default `null`; invalidates JWTs issued before the password change |
| `createdAt` / `updatedAt` | Date | Managed by Mongoose `timestamps: true` |

**Serialization:** `toJSON` and `toObject` transforms automatically strip `password` and `__v`.

---

## 2. Question (`backend/models/Question.js`)

| Field | Type | Constraints / Notes |
|---|---|---|
| `title` | String | Required, trimmed, max 200 chars |
| `prompt` | String | Required, trimmed |
| `type` | String | Enum: `['mcq', 'true_false', 'short_answer', 'descriptive']`, default `'mcq'` |
| `options` | Array | `[{ text: String, isCorrect: Boolean }]` |
| `correctAnswer` | String | Reference answer for non-MCQ questions |
| `marks` | Number | Required, min 0, default 1 |
| `negativeMarks` | Number | Min 0, default 0 |
| `difficulty` | String | Enum: `['easy', 'medium', 'hard']`, default `'medium'` |
| `subject` | String | Indexed, default `'General'` |
| `category` | String | Trimmed, default `'General'` |
| `archivedAt` | Date | Default `null`; soft-archive timestamp |
| `tags` | [String] | Topic tags |
| `isPublished` | Boolean | Default `false` |
| `createdBy` | ObjectId (`User`) | **Ownership:** Examiner/Admin author, required, indexed |
| `createdAt` / `updatedAt` | Date | Managed by Mongoose `timestamps: true` |

---

## 3. Exam (`backend/models/Exam.js`)

| Field | Type | Constraints / Notes |
|---|---|---|
| `title` | String | Required, trimmed, max 200 chars |
| `description` | String | Optional summary |
| `subject` | String | Indexed, default `'General'` |
| `questions` | Array | `[{ question: ObjectId('Question'), order: Number, marksOverride: Number }]` |
| `gradingBlueprint` | Array | Internal snapshot (`select: false`); never expose to candidates |
| `durationMinutes` | Number | Required, min 1 |
| `totalMarks` | Number | Required, min 0 |
| `passingMarks` | Number | Min 0 |
| `scheduledStart` / `scheduledEnd` | Date | Exam availability window |
| `status` | String | Enum: `['draft', 'published', 'archived']`, default `'draft'`, indexed |
| `allowedCandidates` | [ObjectId (`User`)] | Assigned candidates |
| `createdBy` | ObjectId (`User`) | **Ownership:** Examiner/Admin owner, required, indexed |
| `createdAt` / `updatedAt` | Date | Managed by Mongoose `timestamps: true` |

---

## 4. Attempt (`backend/models/Attempt.js`)

| Field | Type | Constraints / Notes |
|---|---|---|
| `exam` | ObjectId (`Exam`) | Required, indexed |
| `candidate` | ObjectId (`User`) | **Ownership:** Candidate taking the exam, required, indexed |
| `attemptNumber` | Number | Default 1, min 1 |
| `status` | String | Enum: `['in_progress', 'submitted', 'auto_submitted', 'evaluated']`, indexed |
| `startedAt` | Date | Default `Date.now` |
| `submittedAt` | Date | Timestamp when submitted |
| `expiresAt` | Date | Computed deadline |
| `createdAt` / `updatedAt` | Date | Managed by Mongoose `timestamps: true` |

**Indexes:** Unique compound index `{ exam: 1, candidate: 1, attemptNumber: 1 }`.

**Candidate Attempt Notes (No Schema Changes Required):**
- Default policy enforces 1 attempt per candidate per exam (`attemptNumber: 1`). Concurrent start races resolve against the unique index.
- `expiresAt` is always computed server-side as `min(startedAt + durationMinutes, scheduledEnd)` when `scheduledEnd` is set.
- `markedForReview` flags in the candidate UI are currently persisted client-side per attempt in browser storage; if cross-device sync is needed later, the team may add an optional field on `Answer` or `Attempt`.
- Submitting atomically transitions `status` from `in_progress` to `submitted` (or `auto_submitted` if past `expiresAt`) and invokes `gradeSubmittedAttempt` to populate objective `Answer` scores. Final `Score` publication remains owned by the Results module.

---

## 5. Answer (`backend/models/Answer.js`)

| Field | Type | Constraints / Notes |
|---|---|---|
| `attempt` | ObjectId (`Attempt`) | Required, indexed |
| `exam` | ObjectId (`Exam`) | Required, indexed |
| `question` | ObjectId (`Question`) | Required |
| `candidate` | ObjectId (`User`) | **Ownership:** Candidate who submitted the answer, required, indexed |
| `selectedOptionIndexes` | [Number] | For MCQ / True-False selections |
| `textResponse` | String | For short-answer / descriptive questions |
| `isCorrect` | Boolean | `null` until evaluated |
| `marksAwarded` | Number | Default `0`; may be negative for objective wrong-answer penalties |
| `evaluatedBy` | ObjectId (`User`) | Examiner/Admin evaluator (`null` if auto-graded) |
| `evaluatedAt` | Date | Evaluation timestamp |
| `feedback` | String | Optional examiner feedback (max 2000 chars, default `''`) |
| `reviewStatus` | String | Optional enum: `['auto_graded', 'pending_review', 'reviewed']` |
| `createdAt` / `updatedAt` | Date | Managed by Mongoose `timestamps: true` |

**Indexes:** Unique compound index `{ attempt: 1, question: 1 }`.

---

## 6. Score (`backend/models/Score.js`)

| Field | Type | Constraints / Notes |
|---|---|---|
| `attempt` | ObjectId (`Attempt`) | Required, unique (1-to-1 with Attempt) |
| `exam` | ObjectId (`Exam`) | Required, indexed |
| `candidate` | ObjectId (`User`) | **Ownership:** Candidate who earned this score, required, indexed |
| `totalMarks` | Number | Required, min 0 |
| `obtainedMarks` | Number | Required, default 0 |
| `percentage` | Number | 0–100 |
| `passed` | Boolean | Default `false` |
| `gradedBy` | ObjectId (`User`) | Examiner/Admin (`null` if auto-graded) |
| `status` | String | Enum: `['pending_review', 'ready_to_publish', 'published']`, default `'pending_review'`, indexed |
| `objectiveMarks` | Number | Sum of auto-graded objective marks (default `0`) |
| `descriptiveMarks` | Number | Sum of reviewed descriptive marks (default `0`) |
| `manualPendingCount` | Number | Remaining unreviewed descriptive answers (min `0`, default `0`) |
| `evaluatedAt` | Date | Timestamp when evaluation completed |
| `publishedBy` | ObjectId (`User`) | Examiner/Admin who published the result |
| `publishedAt` | Date | Result release timestamp |
| `remarks` | String | Examiner feedback (max 2000 chars) |
| `createdAt` / `updatedAt` | Date | Managed by Mongoose `timestamps: true` |

---

## 7. Appeal (`backend/models/Appeal.js`)

| Field | Type | Constraints / Notes |
|---|---|---|
| `score` | ObjectId (`Score`) | Required, indexed |
| `attempt` | ObjectId (`Attempt`) | Required, indexed |
| `answer` | ObjectId (`Answer`) | Optional specific disputed answer |
| `candidate` | ObjectId (`User`) | **Ownership:** Candidate raising the appeal, required, indexed |
| `reason` | String | Required, max 2000 chars |
| `status` | String | Enum: `['pending', 'under_review', 'approved', 'rejected']`, indexed |
| `reviewedBy` | ObjectId (`User`) | **Handler:** Examiner/Admin reviewing the appeal |
| `resolutionNotes` | String | Decision explanation (max 2000 chars) |
| `adjustedMarks` | Number | Optional updated mark recorded when approving an appeal |
| `statusHistory` | Array | `[{ status, changedBy: ObjectId('User'), changedAt: Date, note: String }]` |
| `reviewedAt` | Date | Resolution timestamp |
| `createdAt` / `updatedAt` | Date | Managed by Mongoose `timestamps: true` |

**Indexes:** Compound index `{ score: 1, answer: 1, status: 1 }` for duplicate active appeal checks.
