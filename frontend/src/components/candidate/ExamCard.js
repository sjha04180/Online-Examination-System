'use client';

import Link from 'next/link';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import {
  ATTEMPT_STATUS_BADGES,
  AVAILABILITY_BADGES,
  formatDuration,
  formatScheduleWindow,
} from '@/lib/examHelpers';

export function ExamCard({ exam, startingId, onViewInstructions, onStartExam }) {
  const isBusy = startingId === exam.id;
  const attempt = exam.latestAttempt;
  const availabilityMeta = AVAILABILITY_BADGES[exam.availability] || AVAILABILITY_BADGES.closed;
  const attemptMeta = attempt ? ATTEMPT_STATUS_BADGES[attempt.status] : null;

  return (
    <article className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-5 shadow-sm transition-shadow hover:shadow-md">
      <div>
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="min-w-0 flex-1">
            <p className="text-xs font-medium uppercase tracking-wide text-brand-700">
              {exam.subject || 'General'}
            </p>
            <h3 className="mt-1 text-base font-semibold text-slate-900 break-words">
              {exam.title}
            </h3>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            {attemptMeta ? (
              <Badge tone={attemptMeta.tone}>{attemptMeta.label}</Badge>
            ) : (
              <Badge tone={availabilityMeta.tone}>{availabilityMeta.label}</Badge>
            )}
          </div>
        </div>

        {exam.description && (
          <p className="mt-2 line-clamp-2 text-sm text-slate-600">
            {exam.description}
          </p>
        )}

        <dl className="mt-4 grid grid-cols-2 gap-3 rounded-lg bg-slate-50 p-3 text-xs sm:grid-cols-3">
          <div>
            <dt className="text-slate-500">Duration</dt>
            <dd className="mt-0.5 font-semibold text-slate-900">
              {formatDuration(exam.durationMinutes)}
            </dd>
          </div>
          <div>
            <dt className="text-slate-500">Total Marks</dt>
            <dd className="mt-0.5 font-semibold text-slate-900">
              {exam.totalMarks}
              {exam.passingMarks > 0 && (
                <span className="font-normal text-slate-500"> (Pass: {exam.passingMarks})</span>
              )}
            </dd>
          </div>
          <div>
            <dt className="text-slate-500">Questions</dt>
            <dd className="mt-0.5 font-semibold text-slate-900">
              {exam.questionCount ?? '—'}
            </dd>
          </div>
        </dl>

        <p className="mt-3 text-xs text-slate-500">
          <span className="font-medium text-slate-700">Schedule:</span>{' '}
          {formatScheduleWindow(exam.scheduledStart, exam.scheduledEnd)}
        </p>

        {exam.unavailableReason && !exam.canStart && !exam.canResume && (
          <p className="mt-2 text-xs text-slate-500">{exam.unavailableReason}</p>
        )}
      </div>

      <div className="mt-5 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-4">
        <Button
          variant="secondary"
          size="sm"
          onClick={() => onViewInstructions(exam)}
        >
          View Instructions
        </Button>

        {exam.canResume && attempt?.id && (
          <Link
            href={`/candidate/attempts/${attempt.id}`}
            className="inline-flex items-center justify-center rounded-lg bg-amber-600 px-3 py-1.5 text-xs font-medium text-white shadow-sm transition-colors hover:bg-amber-700 focus:outline-none focus:ring-2 focus:ring-amber-500 focus:ring-offset-2"
          >
            Resume Exam
          </Link>
        )}

        {exam.canStart && (
          <Button
            size="sm"
            disabled={isBusy}
            onClick={() => onStartExam(exam.id)}
          >
            {isBusy ? 'Starting...' : 'Start Exam'}
          </Button>
        )}

        {exam.actionState === 'completed' && attempt?.id && (
          <Link
            href={`/candidate/attempts/${attempt.id}`}
            className="inline-flex items-center justify-center rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-medium text-emerald-800 transition-colors hover:bg-emerald-100"
          >
            View Submission
          </Link>
        )}
      </div>
    </article>
  );
}
