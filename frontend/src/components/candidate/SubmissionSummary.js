'use client';

import Link from 'next/link';
import { Badge } from '@/components/ui/Badge';
import { ATTEMPT_STATUS_BADGES, formatTimestamp } from '@/lib/examHelpers';

export function SubmissionSummary({ exam, attempt, summary, autoSubmitted = false }) {
  const isAuto = autoSubmitted || attempt?.status === 'auto_submitted';
  const statusMeta = ATTEMPT_STATUS_BADGES[attempt?.status] || ATTEMPT_STATUS_BADGES.submitted;

  return (
    <div className="mx-auto max-w-2xl px-4 py-12 sm:py-16">
      <div className="rounded-2xl border border-slate-200 bg-white p-6 text-center shadow-sm sm:p-10">
        <div
          aria-hidden="true"
          className={`mx-auto flex h-14 w-14 items-center justify-center rounded-full text-2xl font-bold ${
            isAuto
              ? 'bg-blue-100 text-blue-700'
              : 'bg-emerald-100 text-emerald-700'
          }`}
        >
          ✓
        </div>

        <div className="mt-4 flex justify-center">
          <Badge tone={statusMeta.tone}>{statusMeta.label}</Badge>
        </div>

        <h1 className="mt-3 text-2xl font-bold text-slate-900">
          {isAuto ? 'Time Expired — Attempt Auto-Submitted' : 'Exam Submitted Successfully'}
        </h1>
        <p className="mt-2 text-sm text-slate-600">
          {isAuto
            ? 'The server deadline was reached, so your saved answers were automatically finalized and locked.'
            : 'Your attempt has been securely recorded and locked. No further changes can be made.'}
        </p>

        <dl className="mt-6 grid gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4 text-left text-sm sm:grid-cols-2">
          <div>
            <dt className="text-xs text-slate-500">Exam</dt>
            <dd className="mt-0.5 font-semibold text-slate-900">
              {exam?.title || 'Examination'}
            </dd>
          </div>
          <div>
            <dt className="text-xs text-slate-500">Subject</dt>
            <dd className="mt-0.5 font-semibold text-slate-900">
              {exam?.subject || 'General'}
            </dd>
          </div>
          <div>
            <dt className="text-xs text-slate-500">Questions Answered</dt>
            <dd className="mt-0.5 font-semibold text-slate-900">
              {summary?.answeredCount ?? 0} / {summary?.totalQuestions ?? 0}
            </dd>
          </div>
          <div>
            <dt className="text-xs text-slate-500">Submitted At</dt>
            <dd className="mt-0.5 font-semibold text-slate-900">
              {formatTimestamp(attempt?.submittedAt)}
            </dd>
          </div>
        </dl>

        <p className="mt-5 rounded-lg border border-blue-100 bg-blue-50 px-4 py-3 text-xs text-blue-900">
          Objective responses are queued for automatic scoring. Descriptive responses (if any) will be reviewed by an examiner. Final results will appear once published in the Results &amp; Scores module.
        </p>

        <div className="mt-6 flex flex-wrap justify-center gap-3">
          <Link
            href="/candidate/results"
            className="inline-flex items-center justify-center rounded-lg border border-slate-300 bg-white px-5 py-2.5 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50"
          >
            View Results &amp; Appeals
          </Link>
          <Link
            href="/candidate"
            className="inline-flex items-center justify-center rounded-lg bg-brand-600 px-5 py-2.5 text-sm font-medium text-white shadow-sm transition-colors hover:bg-brand-700"
          >
            Back to Candidate Portal
          </Link>
        </div>
      </div>
    </div>
  );
}
