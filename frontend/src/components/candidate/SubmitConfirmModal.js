'use client';

import { useEffect } from 'react';
import { Button } from '@/components/ui/Button';
import { Alert } from '@/components/common/Alert';

export function SubmitConfirmModal({
  open,
  totalQuestions,
  answeredCount,
  unansweredCount,
  markedCount,
  unsavedCount,
  submitting,
  error,
  onCancel,
  onConfirm,
}) {
  useEffect(() => {
    if (!open || submitting) return undefined;
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') {
        onCancel();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, submitting, onCancel]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="submit-confirm-title"
      onClick={(e) => {
        if (e.target === e.currentTarget && !submitting) onCancel();
      }}
    >
      <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white shadow-xl">
        <div className="border-b border-slate-200 px-6 py-4">
          <h2 id="submit-confirm-title" className="text-lg font-bold text-slate-900">
            Submit Exam?
          </h2>
          <p className="mt-1 text-sm text-slate-500">
            Please review your progress before finalizing. You will not be able to edit answers after submission.
          </p>
        </div>

        <div className="space-y-4 px-6 py-5">
          <dl className="grid grid-cols-2 gap-3 text-sm">
            <div className="rounded-lg border border-emerald-100 bg-emerald-50 p-3">
              <dt className="text-xs text-emerald-700">Answered</dt>
              <dd className="mt-0.5 text-lg font-bold text-emerald-900">
                {answeredCount} / {totalQuestions}
              </dd>
            </div>
            <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
              <dt className="text-xs text-slate-600">Unanswered</dt>
              <dd className="mt-0.5 text-lg font-bold text-slate-900">
                {unansweredCount}
              </dd>
            </div>
            <div className="rounded-lg border border-purple-100 bg-purple-50 p-3">
              <dt className="text-xs text-purple-700">Marked for Review</dt>
              <dd className="mt-0.5 text-lg font-bold text-purple-900">
                {markedCount}
              </dd>
            </div>
            <div className="rounded-lg border border-amber-100 bg-amber-50 p-3">
              <dt className="text-xs text-amber-700">Pending Save</dt>
              <dd className="mt-0.5 text-lg font-bold text-amber-900">
                {unsavedCount}
              </dd>
            </div>
          </dl>

          {unansweredCount > 0 && (
            <Alert tone="warning">
              You still have {unansweredCount} unanswered{' '}
              {unansweredCount === 1 ? 'question' : 'questions'}.
            </Alert>
          )}

          {unsavedCount > 0 && (
            <Alert tone="info">
              Any pending answers will be saved automatically before your attempt is submitted.
            </Alert>
          )}

          {error && <Alert tone="error" title="Submission failed">{error}</Alert>}
        </div>

        <div className="flex flex-wrap items-center justify-end gap-2 border-t border-slate-200 bg-slate-50 px-6 py-4">
          <Button variant="secondary" disabled={submitting} onClick={onCancel}>
            Continue Exam
          </Button>
          <Button variant="danger" disabled={submitting} onClick={onConfirm}>
            {submitting ? 'Submitting...' : 'Confirm & Submit'}
          </Button>
        </div>
      </div>
    </div>
  );
}
