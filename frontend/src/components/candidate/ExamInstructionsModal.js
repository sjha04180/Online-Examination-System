'use client';

import { useEffect } from 'react';
import Link from 'next/link';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Alert } from '@/components/common/Alert';
import { LoadingSpinner } from '@/components/common/LoadingSpinner';
import {
  ATTEMPT_STATUS_BADGES,
  AVAILABILITY_BADGES,
  QUESTION_TYPE_LABELS,
  formatDuration,
  formatScheduleWindow,
} from '@/lib/examHelpers';

export function ExamInstructionsModal({
  open,
  exam,
  loading,
  error,
  starting,
  onClose,
  onStart,
}) {
  useEffect(() => {
    if (!open) return undefined;
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const attempt = exam?.latestAttempt;
  const availabilityMeta = exam
    ? AVAILABILITY_BADGES[exam.availability] || AVAILABILITY_BADGES.closed
    : null;
  const attemptMeta = attempt ? ATTEMPT_STATUS_BADGES[attempt.status] : null;
  const typeEntries = Object.entries(exam?.questionTypeCounts || {}).filter(([, count]) => count > 0);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="exam-instructions-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-slate-200 bg-white shadow-xl">
        <div className="sticky top-0 flex items-start justify-between gap-4 border-b border-slate-200 bg-white px-6 py-4">
          <div>
            <p className="text-xs font-medium uppercase tracking-wide text-brand-700">
              {exam?.subject || 'Exam Details'}
            </p>
            <h2
              id="exam-instructions-title"
              className="mt-0.5 text-lg font-bold text-slate-900"
            >
              {exam?.title || 'Loading Instructions...'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close instructions"
            className="rounded-lg border border-slate-200 px-2.5 py-1 text-sm text-slate-600 hover:bg-slate-100 hover:text-slate-900"
          >
            ✕
          </button>
        </div>

        <div className="space-y-5 px-6 py-5">
          {loading && (
            <div className="flex justify-center py-8">
              <LoadingSpinner label="Loading exam instructions..." />
            </div>
          )}

          {error && <Alert tone="error" title="Could not load details">{error}</Alert>}

          {!loading && exam && (
            <>
              <div className="flex flex-wrap items-center gap-2">
                {attemptMeta ? (
                  <Badge tone={attemptMeta.tone}>{attemptMeta.label}</Badge>
                ) : (
                  <Badge tone={availabilityMeta.tone}>{availabilityMeta.label}</Badge>
                )}
                {exam.hasNegativeMarking && (
                  <Badge tone="warning">Negative marking applies</Badge>
                )}
              </div>

              {exam.description && (
                <div>
                  <h3 className="text-sm font-semibold text-slate-900">Overview</h3>
                  <p className="mt-1 whitespace-pre-line text-sm text-slate-600">
                    {exam.description}
                  </p>
                </div>
              )}

              <dl className="grid grid-cols-2 gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm sm:grid-cols-4">
                <div>
                  <dt className="text-xs text-slate-500">Duration</dt>
                  <dd className="mt-0.5 font-semibold text-slate-900">
                    {formatDuration(exam.durationMinutes)}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-slate-500">Questions</dt>
                  <dd className="mt-0.5 font-semibold text-slate-900">
                    {exam.questionCount ?? '—'}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-slate-500">Total Marks</dt>
                  <dd className="mt-0.5 font-semibold text-slate-900">
                    {exam.totalMarks}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-slate-500">Passing Marks</dt>
                  <dd className="mt-0.5 font-semibold text-slate-900">
                    {exam.passingMarks ?? 0}
                  </dd>
                </div>
              </dl>

              {typeEntries.length > 0 && (
                <div>
                  <h3 className="text-sm font-semibold text-slate-900">Question Breakdown</h3>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {typeEntries.map(([type, count]) => (
                      <Badge key={type} tone="info">
                        {QUESTION_TYPE_LABELS[type] || type}: {count}
                      </Badge>
                    ))}
                  </div>
                </div>
              )}

              <div>
                <h3 className="text-sm font-semibold text-slate-900">Availability Window</h3>
                <p className="mt-1 text-sm text-slate-600">
                  {formatScheduleWindow(exam.scheduledStart, exam.scheduledEnd)}
                </p>
              </div>

              <div className="rounded-xl border border-blue-100 bg-blue-50/70 p-4">
                <h3 className="text-sm font-semibold text-blue-900">Important Instructions</h3>
                <ul className="mt-2 list-disc space-y-1.5 pl-5 text-sm text-blue-900/90">
                  <li>Your exam timer is controlled by the server and begins when you start the attempt.</li>
                  <li>Answers autosave automatically while you work. Watch the save indicator in the top bar.</li>
                  <li>If you refresh the page or reconnect, you can resume your active attempt with saved answers intact.</li>
                  <li>Multiple-choice questions may have one or more correct answers.</li>
                  <li>When time expires, your attempt will be automatically submitted and locked.</li>
                  <li>Once submitted, answers cannot be edited.</li>
                </ul>
              </div>

              {exam.unavailableReason && !exam.canStart && !exam.canResume && (
                <Alert tone="warning" title="Unavailable">
                  {exam.unavailableReason}
                </Alert>
              )}
            </>
          )}
        </div>

        <div className="sticky bottom-0 flex flex-wrap items-center justify-end gap-2 border-t border-slate-200 bg-slate-50 px-6 py-4">
          <Button variant="secondary" onClick={onClose}>
            Close
          </Button>
          {!loading && exam?.canResume && attempt?.id && (
            <Link
              href={`/candidate/attempts/${attempt.id}`}
              className="inline-flex items-center justify-center rounded-lg bg-amber-600 px-4 py-2 text-sm font-medium text-white shadow-sm transition-colors hover:bg-amber-700"
            >
              Resume Exam
            </Link>
          )}
          {!loading && exam?.canStart && (
            <Button disabled={starting} onClick={() => onStart(exam.id)}>
              {starting ? 'Starting Exam...' : 'Start Exam'}
            </Button>
          )}
          {!loading && exam?.actionState === 'completed' && attempt?.id && (
            <Link
              href={`/candidate/attempts/${attempt.id}`}
              className="inline-flex items-center justify-center rounded-lg bg-emerald-600 px-4 py-2 text-sm font-medium text-white shadow-sm transition-colors hover:bg-emerald-700"
            >
              View Submission
            </Link>
          )}
        </div>
      </div>
    </div>
  );
}
