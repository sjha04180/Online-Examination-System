/**
 * Idempotent fictional seed script for local development and QA walkthroughs.
 *
 * Usage (from backend/):
 *   npm run seed
 *
 * Optional env overrides:
 *   SEED_ADMIN_PASSWORD, SEED_EXAMINER_PASSWORD, SEED_CANDIDATE_PASSWORD
 *   (Defaults to 'DemoPass@123' strictly for fictional local test accounts.)
 */
const { connectDB, disconnectDB } = require('../config/db');
const env = require('../config/env');
const User = require('../models/User');
const Question = require('../models/Question');
const Exam = require('../models/Exam');
const Attempt = require('../models/Attempt');
const Answer = require('../models/Answer');
const Score = require('../models/Score');
const Appeal = require('../models/Appeal');
const { buildBlueprint } = require('../services/authoringRules');
const { gradeSubmittedAttempt } = require('../services/gradeSubmittedAttempt');
const { ensureScoreDocumentForAttempt } = require('../services/scoreService');

const DEMO_PASS = {
  admin: process.env.SEED_ADMIN_PASSWORD || 'DemoPass@123',
  examiner: process.env.SEED_EXAMINER_PASSWORD || 'DemoPass@123',
  candidate: process.env.SEED_CANDIDATE_PASSWORD || 'DemoPass@123',
};

async function upsertUser({ name, email, role, password, createdBy = null }) {
  let user = await User.findOne({ email: email.toLowerCase() });
  if (!user) {
    user = await User.create({
      name,
      email: email.toLowerCase(),
      role,
      password,
      isActive: true,
      createdBy,
    });
    console.log(`Created ${role}: ${email}`);
  } else {
    console.log(`Existing ${role}: ${email}`);
  }
  return user;
}

async function upsertQuestion(payload) {
  let q = await Question.findOne({ title: payload.title, createdBy: payload.createdBy, archivedAt: null });
  if (!q) {
    q = await Question.create(payload);
    console.log(`Created question: ${payload.title} (${payload.type})`);
  }
  return q;
}

async function runSeed() {
  if (env.nodeEnv === 'production' && process.env.ALLOW_PROD_SEED !== 'true') {
    throw new Error('Refusing to run demo seed script in production without ALLOW_PROD_SEED=true.');
  }

  await connectDB();

  try {
    // 1. Fictional test accounts
    const admin = await upsertUser({
      name: 'Demo Admin',
      email: 'admin.demo@exam.local',
      role: 'admin',
      password: DEMO_PASS.admin,
    });
    const examiner = await upsertUser({
      name: 'Prof. Demo Examiner',
      email: 'examiner.demo@exam.local',
      role: 'examiner',
      password: DEMO_PASS.examiner,
      createdBy: admin._id,
    });
    const candidateA = await upsertUser({
      name: 'Aarav Demo Candidate',
      email: 'candidate1.demo@exam.local',
      role: 'candidate',
      password: DEMO_PASS.candidate,
      createdBy: admin._id,
    });
    const candidateB = await upsertUser({
      name: 'Meera Demo Candidate',
      email: 'candidate2.demo@exam.local',
      role: 'candidate',
      password: DEMO_PASS.candidate,
      createdBy: admin._id,
    });

    // 2. Sample questions (objective + descriptive)
    const qMcq = await upsertQuestion({
      title: 'HTTP Status for Created Resource',
      prompt: 'Which HTTP status code indicates that a new resource was successfully created?',
      type: 'mcq',
      marks: 4,
      negativeMarks: 1,
      difficulty: 'easy',
      subject: 'Web Engineering',
      category: 'HTTP',
      options: [
        { text: '200 OK', isCorrect: false },
        { text: '201 Created', isCorrect: true },
        { text: '204 No Content', isCorrect: false },
        { text: '409 Conflict', isCorrect: false },
      ],
      createdBy: examiner._id,
      isPublished: true,
    });

    const qTf = await upsertQuestion({
      title: 'JWT Statelessness',
      prompt: 'True or False: A signed JWT payload is encrypted and unreadable by clients.',
      type: 'true_false',
      marks: 2,
      negativeMarks: 0,
      difficulty: 'easy',
      subject: 'Web Engineering',
      category: 'Security',
      options: [
        { text: 'True', isCorrect: false },
        { text: 'False', isCorrect: true },
      ],
      createdBy: examiner._id,
      isPublished: true,
    });

    const qShort = await upsertQuestion({
      title: 'REST Idempotent Update Verb',
      prompt: 'Which HTTP method is conventionally used for idempotent full replacement of a resource?',
      type: 'short_answer',
      marks: 4,
      negativeMarks: 0,
      difficulty: 'medium',
      subject: 'Web Engineering',
      category: 'REST',
      correctAnswer: 'PUT',
      createdBy: examiner._id,
      isPublished: true,
    });

    const qDesc1 = await upsertQuestion({
      title: 'Server-Side Deadline Enforcement',
      prompt: 'Explain why examination timers and submission deadlines must be enforced on the server rather than relying solely on the browser clock.',
      type: 'descriptive',
      marks: 10,
      negativeMarks: 0,
      difficulty: 'medium',
      subject: 'Web Engineering',
      category: 'Architecture',
      createdBy: examiner._id,
      isPublished: true,
    });

    const qDesc2 = await upsertQuestion({
      title: 'Idempotent Submission Design',
      prompt: 'Describe how you would make an exam submission endpoint safe against duplicate button clicks and concurrent network retries.',
      type: 'descriptive',
      marks: 10,
      negativeMarks: 0,
      difficulty: 'hard',
      subject: 'Web Engineering',
      category: 'Reliability',
      createdBy: examiner._id,
      isPublished: true,
    });

    // 3. Published exam with proper gradingBlueprint snapshot
    const examTitle = 'Full-Stack Web Engineering Demo Exam';
    let exam = await Exam.findOne({ title: examTitle, createdBy: examiner._id }).select('+gradingBlueprint');
    if (!exam) {
      const questionsInput = [
        { question: String(qMcq._id), order: 1, marksOverride: null },
        { question: String(qTf._id), order: 2, marksOverride: null },
        { question: String(qShort._id), order: 3, marksOverride: null },
        { question: String(qDesc1._id), order: 4, marksOverride: null },
        { question: String(qDesc2._id), order: 5, marksOverride: null },
      ];
      const blueprintData = buildBlueprint(
        {
          title: examTitle,
          description: 'Fictional demo exam combining objective and descriptive questions for end-to-end QA walkthroughs.',
          subject: 'Web Engineering',
          durationMinutes: 45,
          passingMarks: 12,
          questions: questionsInput,
        },
        [qMcq, qTf, qShort, qDesc1, qDesc2]
      );

      exam = await Exam.create({
        ...blueprintData,
        status: 'published',
        scheduledStart: new Date(Date.now() - 60 * 60 * 1000),
        scheduledEnd: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
        allowedCandidates: [candidateA._id, candidateB._id],
        createdBy: examiner._id,
      });
      console.log(`Created published exam: ${examTitle}`);
    } else {
      console.log(`Existing exam: ${examTitle}`);
    }

    // 4. Candidate A: Submitted attempt awaiting manual descriptive review
    const now = new Date();
    let attemptA = await Attempt.findOne({
      exam: exam._id,
      candidate: candidateA._id,
      attemptNumber: 1,
    });
    if (!attemptA) {
      attemptA = await Attempt.create({
        exam: exam._id,
        candidate: candidateA._id,
        attemptNumber: 1,
        status: 'submitted',
        startedAt: new Date(now.getTime() - 35 * 60 * 1000),
        submittedAt: new Date(now.getTime() - 10 * 60 * 1000),
        expiresAt: new Date(now.getTime() + 10 * 60 * 1000),
      });

      await Answer.insertMany([
        {
          attempt: attemptA._id,
          exam: exam._id,
          question: qMcq._id,
          candidate: candidateA._id,
          selectedOptionIndexes: [1],
        },
        {
          attempt: attemptA._id,
          exam: exam._id,
          question: qTf._id,
          candidate: candidateA._id,
          selectedOptionIndexes: [1],
        },
        {
          attempt: attemptA._id,
          exam: exam._id,
          question: qShort._id,
          candidate: candidateA._id,
          textResponse: 'PUT',
        },
        {
          attempt: attemptA._id,
          exam: exam._id,
          question: qDesc1._id,
          candidate: candidateA._id,
          textResponse:
            'Browser clocks can be modified by users or pause when tabs sleep. Enforcing expiresAt on the server guarantees fair deadlines and prevents late edits via direct API requests.',
        },
        {
          attempt: attemptA._id,
          exam: exam._id,
          question: qDesc2._id,
          candidate: candidateA._id,
          textResponse:
            'Use an atomic conditional update matching status=in_progress, return the existing locked summary on repeat calls, and keep grading safe to repeat.',
        },
      ]);

      await gradeSubmittedAttempt(String(attemptA._id));
      await ensureScoreDocumentForAttempt(attemptA.toObject(), exam.toObject(), {
        runObjectiveIfNeeded: false,
      });
      console.log('Seeded Candidate A submitted attempt (pending descriptive review).');
    }

    // 5. Candidate B: Fully evaluated & published score + pending appeal
    let attemptB = await Attempt.findOne({
      exam: exam._id,
      candidate: candidateB._id,
      attemptNumber: 1,
    });
    if (!attemptB) {
      attemptB = await Attempt.create({
        exam: exam._id,
        candidate: candidateB._id,
        attemptNumber: 1,
        status: 'evaluated',
        startedAt: new Date(now.getTime() - 2 * 60 * 60 * 1000),
        submittedAt: new Date(now.getTime() - 90 * 60 * 1000),
        expiresAt: new Date(now.getTime() - 60 * 60 * 1000),
      });

      await Answer.insertMany([
        {
          attempt: attemptB._id,
          exam: exam._id,
          question: qMcq._id,
          candidate: candidateB._id,
          selectedOptionIndexes: [0], // wrong (-1 penalty)
        },
        {
          attempt: attemptB._id,
          exam: exam._id,
          question: qTf._id,
          candidate: candidateB._id,
          selectedOptionIndexes: [1], // correct (+2)
        },
        {
          attempt: attemptB._id,
          exam: exam._id,
          question: qShort._id,
          candidate: candidateB._id,
          textResponse: 'put', // correct (+4)
        },
        {
          attempt: attemptB._id,
          exam: exam._id,
          question: qDesc1._id,
          candidate: candidateB._id,
          textResponse:
            'Clients can tamper with local time or JavaScript timers. The server owns startedAt and expiresAt so every autosave and submit call is checked against trusted UTC time.',
          marksAwarded: 8,
          feedback: 'Clear explanation of client tampering and server UTC checks.',
          reviewStatus: 'reviewed',
          evaluatedBy: examiner._id,
          evaluatedAt: new Date(now.getTime() - 45 * 60 * 1000),
        },
        {
          attempt: attemptB._id,
          exam: exam._id,
          question: qDesc2._id,
          candidate: candidateB._id,
          textResponse:
            'Atomic state transition from in_progress to submitted ensures only the first request triggers finalization and later calls safely return alreadySubmitted=true.',
          marksAwarded: 7,
          feedback: 'Good core idea; could mention database unique indexes and retry handling.',
          reviewStatus: 'reviewed',
          evaluatedBy: examiner._id,
          evaluatedAt: new Date(now.getTime() - 40 * 60 * 1000),
        },
      ]);

      // Run objective grading temporarily as submitted, then mark evaluated
      await Attempt.updateOne({ _id: attemptB._id }, { $set: { status: 'submitted' } });
      await gradeSubmittedAttempt(String(attemptB._id));
      await Attempt.updateOne({ _id: attemptB._id }, { $set: { status: 'evaluated' } });

      const { score: scoreB } = await ensureScoreDocumentForAttempt(
        attemptB.toObject(),
        exam.toObject(),
        { gradedBy: examiner._id }
      );

      await Score.updateOne(
        { _id: scoreB._id },
        {
          $set: {
            status: 'published',
            publishedBy: examiner._id,
            publishedAt: new Date(now.getTime() - 30 * 60 * 1000),
            remarks: 'Solid understanding of web reliability concepts.',
          },
        }
      );

      const descAns2 = await Answer.findOne({ attempt: attemptB._id, question: qDesc2._id }).lean();
      await Appeal.create({
        score: scoreB._id,
        attempt: attemptB._id,
        answer: descAns2._id,
        candidate: candidateB._id,
        reason:
          'I believe Q5 warrants partial extra credit because I covered atomic transitions and safe repeat responses.',
        status: 'pending',
        statusHistory: [
          {
            status: 'pending',
            changedBy: candidateB._id,
            changedAt: new Date(now.getTime() - 15 * 60 * 1000),
            note: 'Appeal submitted by candidate.',
          },
        ],
      });
      console.log('Seeded Candidate B evaluated/published result and pending appeal.');
    }

    console.log('\nSeed complete! Demo accounts (fictional local data only):');
    console.log(`  Admin:      admin.demo@exam.local      / (SEED_ADMIN_PASSWORD or default demo)`);
    console.log(`  Examiner:   examiner.demo@exam.local   / (SEED_EXAMINER_PASSWORD or default demo)`);
    console.log(`  Candidate1: candidate1.demo@exam.local / (SEED_CANDIDATE_PASSWORD or default demo) [pending review]`);
    console.log(`  Candidate2: candidate2.demo@exam.local / (SEED_CANDIDATE_PASSWORD or default demo) [published + appeal]`);
  } finally {
    await disconnectDB();
  }
}

runSeed().catch((error) => {
  console.error('Seed failed:', error.message);
  process.exit(1);
});
