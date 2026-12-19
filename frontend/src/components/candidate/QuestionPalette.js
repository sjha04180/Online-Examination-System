'use client';

import { hasAnswerValue } from '@/lib/examHelpers';

export function QuestionPalette({
  questions,
  answersMap,
  reviewFlags,
  saveStates,
  currentIndex,
  onSelectIndex,
}) {
  const total = questions.length;
  const answeredCount = questions.filter((q) => hasAnswerValue(answersMap[q.question])).length;
  const markedCount = questions.filter((q) => reviewFlags.has(q.question)).length;
  const unansweredCount = total - answeredCount;
  const progressPct = total > 0 ? Math.round((answeredCount / total) * 100) : 0;

  return (
    <aside
      aria-label="Question navigation panel"
      className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
    >
      <div className="flex items-center justify-between">
        <h2 className="text-sm font-semibold text-slate-900">Question Palette</h2>
        <span className="text-xs font-medium text-slate-500">
          {answeredCount}/{total} answered
        </span>
      </div>

      {/* Progress Bar */}
      <div className="mt-3">
        <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
          <div
            className="h-full rounded-full bg-emerald-500 transition-all duration-300"
            style={{ width: `${progressPct}%` }}
            role="progressbar"
            aria-valuenow={progressPct}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-label="Exam completion progress"
          />
        </div>
        <div className="mt-2 grid grid-cols-3 gap-2 text-center text-[11px]">
          <div className="rounded-lg bg-emerald-50 px-2 py-1 text-emerald-800">
            <span className="block font-bold">{answeredCount}</span>
            Answered
          </div>
          <div className="rounded-lg bg-slate-100 px-2 py-1 text-slate-700">
            <span className="block font-bold">{unansweredCount}</span>
            Left
          </div>
          <div className="rounded-lg bg-purple-50 px-2 py-1 text-purple-800">
            <span className="block font-bold">{markedCount}</span>
            Review
          </div>
        </div>
      </div>

      {/* Grid of Question Numbers */}
      <div className="mt-4 grid grid-cols-5 gap-2 sm:grid-cols-6 lg:grid-cols-5">
        {questions.map((q, idx) => {
          const answered = hasAnswerValue(answersMap[q.question]);
          const marked = reviewFlags.has(q.question);
          const isCurrent = idx === currentIndex;
          const hasSaveError = saveStates[q.question]?.status === 'error';

          let tileClass = 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100';
          let statusLabel = 'Unanswered';

          if (answered && marked) {
            tileClass =
              'border-purple-400 bg-purple-600 text-white hover:bg-purple-700';
            statusLabel = 'Answered and marked for review';
          } else if (marked) {
            tileClass =
              'border-purple-300 bg-purple-100 text-purple-900 hover:bg-purple-200';
            statusLabel = 'Marked for review';
          } else if (answered) {
            tileClass =
              'border-emerald-300 bg-emerald-100 text-emerald-900 hover:bg-emerald-200';
            statusLabel = 'Answered';
          }

          return (
            <button
              key={q.question}
              type="button"
              onClick={() => onSelectIndex(idx)}
              aria-current={isCurrent ? 'step' : undefined}
              aria-label={`Question ${idx + 1}: ${statusLabel}${hasSaveError ? ', save failed' : ''}`}
              className={`relative flex h-10 w-full items-center justify-center rounded-lg border text-sm font-semibold transition-all focus:outline-none focus:ring-2 focus:ring-brand-500 ${tileClass} ${
                isCurrent ? 'ring-2 ring-brand-600 ring-offset-2' : ''
              }`}
            >
              {idx + 1}
              {hasSaveError && (
                <span
                  aria-hidden="true"
                  className="absolute -right-1 -top-1 h-2.5 w-2.5 rounded-full border border-white bg-rose-600"
                />
              )}
              {answered && marked && !hasSaveError && (
                <span
                  aria-hidden="true"
                  className="absolute bottom-0.5 right-0.5 h-2 w-2 rounded-full bg-emerald-300"
                />
              )}
            </button>
          );
        })}
      </div>

      {/* Legend */}
      <ul className="mt-4 space-y-1.5 border-t border-slate-100 pt-3 text-xs text-slate-600">
        <li className="flex items-center gap-2">
          <span className="h-3 w-3 rounded border border-emerald-300 bg-emerald-100" />
          Answered
        </li>
        <li className="flex items-center gap-2">
          <span className="h-3 w-3 rounded border border-slate-200 bg-slate-50" />
          Unanswered
        </li>
        <li className="flex items-center gap-2">
          <span className="h-3 w-3 rounded border border-purple-300 bg-purple-100" />
          Marked for review
        </li>
        <li className="flex items-center gap-2">
          <span className="h-3 w-3 rounded border border-purple-400 bg-purple-600" />
          Answered &amp; marked
        </li>
        <li className="flex items-center gap-2">
          <span className="h-2.5 w-2.5 rounded-full bg-rose-600" />
          Save failed (retry needed)
        </li>
      </ul>
    </aside>
  );
}
