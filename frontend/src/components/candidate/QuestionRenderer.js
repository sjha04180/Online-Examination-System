'use client';

import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { QUESTION_TYPE_LABELS } from '@/lib/examHelpers';

const SHORT_ANSWER_MAX = 1000;
const DESCRIPTIVE_MAX = 10000;

export function QuestionRenderer({
  question,
  index,
  total,
  answer,
  saveState,
  markedForReview,
  disabled = false,
  onChangeAnswer,
  onToggleReview,
  onClearAnswer,
  onRetrySave,
}) {
  if (!question) return null;

  const selected = Array.isArray(answer?.selectedOptionIndexes)
    ? answer.selectedOptionIndexes
    : [];
  const textValue = typeof answer?.textResponse === 'string' ? answer.textResponse : '';
  const hasResponse = selected.length > 0 || textValue.trim().length > 0;
  const maxLength =
    question.type === 'short_answer' ? SHORT_ANSWER_MAX : DESCRIPTIVE_MAX;

  const toggleMcqOption = (optIndex) => {
    if (disabled) return;
    const exists = selected.includes(optIndex);
    const next = exists
      ? selected.filter((i) => i !== optIndex)
      : [...selected, optIndex].sort((a, b) => a - b);
    onChangeAnswer({ selectedOptionIndexes: next, textResponse: '' });
  };

  const selectTrueFalseOption = (optIndex) => {
    if (disabled) return;
    onChangeAnswer({ selectedOptionIndexes: [optIndex], textResponse: '' });
  };

  const statusTone = saveState?.status;

  return (
    <section
      aria-labelledby={`question-heading-${question.question}`}
      className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6"
    >
      {/* Question Header */}
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-4">
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center rounded-lg bg-slate-900 px-2.5 py-1 text-xs font-semibold text-white">
            Question {index + 1} of {total}
          </span>
          <Badge tone="info">
            {QUESTION_TYPE_LABELS[question.type] || question.type}
          </Badge>
          <Badge tone="neutral">
            {question.marks} {question.marks === 1 ? 'mark' : 'marks'}
          </Badge>
          {Number(question.negativeMarks) > 0 && (
            <Badge tone="warning">−{question.negativeMarks} wrong</Badge>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {statusTone === 'saving' && (
            <span className="text-xs font-medium text-blue-700">Saving...</span>
          )}
          {statusTone === 'saved' && (
            <span className="text-xs font-medium text-emerald-700">Saved</span>
          )}
          {statusTone === 'dirty' && (
            <span className="text-xs font-medium text-amber-700">Pending save</span>
          )}
          {statusTone === 'error' && (
            <button
              type="button"
              onClick={onRetrySave}
              className="rounded border border-rose-200 bg-rose-50 px-2 py-0.5 text-xs font-medium text-rose-700 hover:bg-rose-100"
            >
              Save failed — Retry
            </button>
          )}

          <Button
            variant={markedForReview ? 'primary' : 'secondary'}
            size="sm"
            disabled={disabled}
            onClick={onToggleReview}
            aria-pressed={markedForReview}
            className={
              markedForReview
                ? 'bg-purple-600 hover:bg-purple-700 focus:ring-purple-500'
                : ''
            }
          >
            {markedForReview ? 'Marked for Review' : 'Mark for Review'}
          </Button>
        </div>
      </div>

      {/* Question Prompt */}
      <div className="mt-5">
        {question.title && (
          <h2
            id={`question-heading-${question.question}`}
            className="text-base font-semibold text-slate-900 sm:text-lg"
          >
            {question.title}
          </h2>
        )}
        <p
          id={question.title ? undefined : `question-heading-${question.question}`}
          className="mt-2 whitespace-pre-line text-sm leading-relaxed text-slate-800 sm:text-base"
        >
          {question.prompt}
        </p>
      </div>

      {/* Error banner for this question */}
      {saveState?.status === 'error' && saveState.error && (
        <div
          role="alert"
          className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800"
        >
          <span>{saveState.error}</span>
          {onRetrySave && (
            <button
              type="button"
              onClick={onRetrySave}
              className="font-semibold underline hover:text-rose-950"
            >
              Retry save
            </button>
          )}
        </div>
      )}

      {/* Answer Inputs */}
      <div className="mt-6">
        {question.type === 'mcq' && (
          <fieldset disabled={disabled} className="space-y-3">
            <legend className="mb-3 text-xs font-medium text-slate-500">
              Select all option(s) that apply.
            </legend>
            {(question.options || []).map((option, optIndex) => {
              const checked = selected.includes(optIndex);
              const inputId = `q-${question.question}-opt-${optIndex}`;
              return (
                <label
                  key={inputId}
                  htmlFor={inputId}
                  className={`flex cursor-pointer items-start gap-3 rounded-xl border p-3.5 transition-colors ${
                    checked
                      ? 'border-brand-500 bg-brand-50/70 ring-1 ring-brand-500'
                      : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50'
                  } ${disabled ? 'cursor-not-allowed opacity-70' : ''}`}
                >
                  <input
                    id={inputId}
                    type="checkbox"
                    checked={checked}
                    disabled={disabled}
                    onChange={() => toggleMcqOption(optIndex)}
                    className="mt-0.5 h-4 w-4 rounded border-slate-300 text-brand-600 focus:ring-brand-500"
                  />
                  <span className="flex-1 text-sm text-slate-900">
                    <span className="mr-2 font-semibold text-slate-500">
                      {String.fromCharCode(65 + optIndex)}.
                    </span>
                    {option.text}
                  </span>
                </label>
              );
            })}
          </fieldset>
        )}

        {question.type === 'true_false' && (
          <fieldset disabled={disabled} className="space-y-3">
            <legend className="mb-3 text-xs font-medium text-slate-500">
              Select one option.
            </legend>
            {(question.options || []).map((option, optIndex) => {
              const checked = selected.includes(optIndex);
              const inputId = `q-${question.question}-tf-${optIndex}`;
              return (
                <label
                  key={inputId}
                  htmlFor={inputId}
                  className={`flex cursor-pointer items-center gap-3 rounded-xl border p-3.5 transition-colors ${
                    checked
                      ? 'border-brand-500 bg-brand-50/70 ring-1 ring-brand-500'
                      : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50'
                  } ${disabled ? 'cursor-not-allowed opacity-70' : ''}`}
                >
                  <input
                    id={inputId}
                    type="radio"
                    name={`tf-${question.question}`}
                    checked={checked}
                    disabled={disabled}
                    onChange={() => selectTrueFalseOption(optIndex)}
                    className="h-4 w-4 border-slate-300 text-brand-600 focus:ring-brand-500"
                  />
                  <span className="text-sm font-medium text-slate-900">
                    {option.text}
                  </span>
                </label>
              );
            })}
          </fieldset>
        )}

        {question.type === 'short_answer' && (
          <div>
            <label
              htmlFor={`q-${question.question}-short`}
              className="mb-2 block text-xs font-medium text-slate-600"
            >
              Type your short answer below
            </label>
            <input
              id={`q-${question.question}-short`}
              type="text"
              maxLength={SHORT_ANSWER_MAX}
              disabled={disabled}
              value={textValue}
              onChange={(e) =>
                onChangeAnswer({
                  selectedOptionIndexes: [],
                  textResponse: e.target.value,
                })
              }
              placeholder="Enter your answer..."
              className="w-full rounded-xl border border-slate-300 bg-white px-4 py-3 text-sm text-slate-900 shadow-sm placeholder:text-slate-400 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20 disabled:bg-slate-100"
            />
            <p className="mt-1.5 text-right text-xs text-slate-400">
              {textValue.length} / {SHORT_ANSWER_MAX} characters
            </p>
          </div>
        )}

        {question.type === 'descriptive' && (
          <div>
            <label
              htmlFor={`q-${question.question}-desc`}
              className="mb-2 block text-xs font-medium text-slate-600"
            >
              Write your detailed response below (manually evaluated by an examiner)
            </label>
            <textarea
              id={`q-${question.question}-desc`}
              rows={8}
              maxLength={DESCRIPTIVE_MAX}
              disabled={disabled}
              value={textValue}
              onChange={(e) =>
                onChangeAnswer({
                  selectedOptionIndexes: [],
                  textResponse: e.target.value,
                })
              }
              placeholder="Write your complete answer here..."
              className="w-full resize-y rounded-xl border border-slate-300 bg-white px-4 py-3 text-sm leading-relaxed text-slate-900 shadow-sm placeholder:text-slate-400 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20 disabled:bg-slate-100"
            />
            <div className="mt-1.5 flex items-center justify-between text-xs text-slate-400">
              <span>Autosaves shortly after you pause typing.</span>
              <span>
                {textValue.length} / {maxLength} characters
              </span>
            </div>
          </div>
        )}
      </div>

      {/* Clear Answer */}
      {hasResponse && !disabled && (
        <div className="mt-5 flex justify-end border-t border-slate-100 pt-4">
          <Button variant="ghost" size="sm" onClick={onClearAnswer}>
            Clear Answer
          </Button>
        </div>
      )}
    </section>
  );
}
