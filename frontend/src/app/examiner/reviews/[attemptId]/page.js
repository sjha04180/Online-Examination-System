'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { Card } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Alert } from '@/components/common/Alert';
import { LoadingSpinner } from '@/components/common/LoadingSpinner';
import { useAuth } from '@/hooks/useAuth';
import {
  fetchReviewAttemptDetail,
  gradeDescriptiveAnswer,
  computeScoreForAttempt,
  publishScore,
} from '@/services/scoreService';
import {
  QUESTION_TYPE_LABELS,
  REVIEW_STATUS_BADGES,
  SCORE_STATUS_BADGES,
  formatTimestamp,
} from '@/lib/examHelpers';

function DescriptiveGradeForm({
  attemptId,
  question,
  isPublished,
  onSaved,
}) {
  const alreadyReviewed = question.reviewStatus === 'reviewed';
  const [marks, setMarks] = useState(
    question.marksAwarded !== null && question.marksAwarded !== undefined
      ? String(question.marksAwarded)
      : ''
  );
  const [feedback, setFeedback] = useState(question.feedback || '');
  const [editingOverride, setEditingOverride] = useState(!alreadyReviewed);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  useEffect(() => {
    setMarks(
      question.marksAwarded !== null && question.marksAwarded !== undefined
        ? String(question.marksAwarded)
        : ''
    );
    setFeedback(question.feedback || '');
    setEditingOverride(question.reviewStatus !== 'reviewed');
  }, [question.marksAwarded, question.feedback, question.reviewStatus, question.updatedAt]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSuccess('');

    const numericMarks = Number(marks);
    if (marks.trim() === '' || !Number.isFinite(numericMarks)) {
      setError('Please enter a valid numeric mark.');
      return;
    }
    if (numericMarks < 0) {
      setError('Marks cannot be negative.');
      return;
    }
    if (numericMarks > question.maxMarks) {
      setError(`Marks cannot exceed maximum marks (${question.maxMarks}).`);
      return;
    }

    setSaving(true);
    try {
      await gradeDescriptiveAnswer(attemptId, question.questionId, {
        marksAwarded: numericMarks,
        feedback,
        confirmOverride: alreadyReviewed,
        expectedUpdatedAt: alreadyReviewed ? question.updatedAt : null,
      });
      setSuccess('Marks and feedback saved.');
      setEditingOverride(false);
      await onSaved();
    } catch (err) {
      setError(err?.message || 'Could not save review.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="mt-4 space-y-3 rounded-lg border border-slate-200 bg-slate-50 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs font-semibold uppercase tracking-wide text-slate-600">
          Examiner Evaluation
        </p>
        {alreadyReviewed && (
          <p className="text-xs text-slate-500">
            Reviewed by{' '}
            <span className="font-medium text-slate-700">
              {question.evaluatedBy?.name || question.evaluatedBy?.email || 'Examiner'}
            </span>{' '}
            • {formatTimestamp(question.evaluatedAt)}
          </p>
        )}
      </div>

      {error && <Alert tone="error">{error}</Alert>}
      {success && <Alert tone="success">{success}</Alert>}

      {alreadyReviewed && !editingOverride ? (
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1 text-sm">
            <p className="font-semibold text-slate-900">
              Awarded: {question.marksAwarded} / {question.maxMarks} marks
            </p>
            <p className="text-slate-600">
              {question.feedback || 'No feedback comments provided.'}
            </p>
          </div>
          {!isPublished && (
            <Button
              size="sm"
              variant="secondary"
              type="button"
              onClick={() => setEditingOverride(true)}
            >
              Override Marks
            </Button>
          )}
        </div>
      ) : isPublished ? (
        <p className="text-xs text-slate-600">
          Result is published and locked. Use the Appeals Queue to record any approved score adjustment.
        </p>
      ) : (
        <>
          {alreadyReviewed && (
            <Alert tone="warning">
              You are overriding a previously saved review. Submitting will replace the awarded marks and update reviewer timestamps.
            </Alert>
          )}
          <div className="grid gap-3 sm:grid-cols-3">
            <div>
              <label
                htmlFor={`marks-${question.questionId}`}
                className="block text-xs font-medium text-slate-700"
              >
                Marks Awarded (0 – {question.maxMarks})
              </label>
              <input
                id={`marks-${question.questionId}`}
                type="number"
                step="0.01"
                min="0"
                max={question.maxMarks}
                required
                value={marks}
                onChange={(e) => setMarks(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20"
              />
            </div>
            <div className="sm:col-span-2">
              <label
                htmlFor={`feedback-${question.questionId}`}
                className="block text-xs font-medium text-slate-700"
              >
                Feedback / Evaluation Notes
              </label>
              <textarea
                id={`feedback-${question.questionId}`}
                rows={3}
                maxLength={2000}
                value={feedback}
                onChange={(e) => setFeedback(e.target.value)}
                placeholder="Explain strengths, missing points, or rubric deduction..."
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20"
              />
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button type="submit" size="sm" disabled={saving}>
              {saving ? 'Saving...' : alreadyReviewed ? 'Confirm & Save Override' : 'Save Review'}
            </Button>
            {alreadyReviewed && (
              <Button
                type="button"
                size="sm"
                variant="secondary"
                disabled={saving}
                onClick={() => {
                  setEditingOverride(false);
                  setError('');
                }}
              >
                Cancel
              </Button>
            )}
          </div>
        </>
      )}
    </form>
  );
}

export default function ExaminerReviewDetailPage() {
  const params = useParams();
  const attemptId = typeof params?.attemptId === 'string' ? params.attemptId : '';
  const { user, loading: authLoading } = useAuth();

  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [publishRemarks, setPublishRemarks] = useState('');
  const [publishing, setPublishing] = useState(false);
  const [computing, setComputing] = useState(false);
  const [actionMessage, setActionMessage] = useState('');
  const [actionError, setActionError] = useState('');

  const isStaff = user?.role === 'examiner' || user?.role === 'admin';

  const loadDetail = useCallback(async () => {
    if (!attemptId) return;
    setLoading(true);
    setError('');
    try {
      const res = await fetchReviewAttemptDetail(attemptId);
      setData(res?.data || null);
      setPublishRemarks(res?.data?.score?.remarks || '');
    } catch (err) {
      setError(err?.message || 'Unable to load attempt review details.');
    } finally {
      setLoading(false);
    }
  }, [attemptId]);

  useEffect(() => {
    if (authLoading) return;
    if (!user || !isStaff) {
      setLoading(false);
      return;
    }
    loadDetail();
  }, [authLoading, user, isStaff, loadDetail]);

  const handleCompute = async () => {
    setComputing(true);
    setActionError('');
    setActionMessage('');
    try {
      await computeScoreForAttempt(attemptId);
      setActionMessage('Score totals refreshed from saved answers.');
      await loadDetail();
    } catch (err) {
      setActionError(err?.message || 'Unable to compute score.');
    } finally {
      setComputing(false);
    }
  };

  const handlePublish = async () => {
    if (!data?.score?.id) return;
    setPublishing(true);
    setActionError('');
    setActionMessage('');
    try {
      await publishScore(data.score.id, publishRemarks);
      setActionMessage('Result published! The candidate can now view their score and submit appeals.');
      await loadDetail();
    } catch (err) {
      setActionError(err?.message || 'Unable to publish result.');
    } finally {
      setPublishing(false);
    }
  };

  if (authLoading || loading) {
    return (
      <div className="flex justify-center py-12">
        <LoadingSpinner label="Loading submission for review..." />
      </div>
    );
  }

  if (!user || !isStaff) {
    return (
      <Alert tone="error" title="Access restricted">
        Only authorized examiner and admin accounts can grade submissions.
      </Alert>
    );
  }

  if (error) {
    return (
      <div className="space-y-4">
        <Alert tone="error" title="Could not load submission">{error}</Alert>
        <Link
          href="/examiner/reviews"
          className="inline-flex items-center rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
        >
          ← Back to Review Queue
        </Link>
      </div>
    );
  }

  if (!data) return null;

  const { attempt, exam, candidate, score, totals, questions = [] } = data;
  const isPublished = score?.status === 'published';
  const statusKey = score?.status || (totals.manualPendingCount === 0 ? 'ready_to_publish' : 'pending_review');
  const statusMeta = SCORE_STATUS_BADGES[statusKey] || SCORE_STATUS_BADGES.pending_review;
  const descriptiveQuestions = questions.filter((q) => q.type === 'descriptive');
  const objectiveQuestions = questions.filter((q) => q.type !== 'descriptive');

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <Link
            href="/examiner/reviews"
            className="text-xs font-medium text-brand-700 hover:underline"
          >
            ← Back to Review Queue
          </Link>
          <h2 className="mt-1 text-xl font-bold text-slate-900">
            {exam?.title || 'Attempt Review'}
          </h2>
          <p className="text-sm text-slate-500">
            {candidate?.name} ({candidate?.email}) • Submitted {formatTimestamp(attempt?.submittedAt)}
          </p>
        </div>
        <Badge tone={statusMeta.tone}>{statusMeta.label}</Badge>
      </div>

      {actionMessage && <Alert tone="success">{actionMessage}</Alert>}
      {actionError && <Alert tone="error">{actionError}</Alert>}

      {/* Score Summary & Publish Controls */}
      <Card
        title="Score Summary & Publication"
        subtitle={
          isPublished
            ? `Published on ${formatTimestamp(score?.publishedAt)}`
            : totals.manualPendingCount > 0
              ? `${totals.manualPendingCount} descriptive answer(s) still need review before publishing.`
              : 'All descriptive answers are reviewed. Ready to publish result to candidate.'
        }
      >
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
          <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
            <p className="text-xs text-slate-500">Objective Marks</p>
            <p className="mt-1 text-lg font-bold text-slate-900">{totals.objectiveMarks}</p>
          </div>
          <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
            <p className="text-xs text-slate-500">Descriptive Marks</p>
            <p className="mt-1 text-lg font-bold text-slate-900">{totals.descriptiveMarks}</p>
          </div>
          <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
            <p className="text-xs text-slate-500">Total Obtained</p>
            <p className="mt-1 text-lg font-bold text-slate-900">
              {totals.obtainedMarks} / {totals.totalMarks}
            </p>
          </div>
          <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
            <p className="text-xs text-slate-500">Percentage</p>
            <p className="mt-1 text-lg font-bold text-slate-900">{totals.percentage}%</p>
          </div>
          <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
            <p className="text-xs text-slate-500">Outcome (Pass: {exam?.passingMarks ?? 0})</p>
            <p className={`mt-1 text-lg font-bold ${totals.passed ? 'text-emerald-700' : 'text-rose-700'}`}>
              {totals.manualPendingCount > 0 ? 'Pending' : totals.passed ? 'Passed' : 'Failed'}
            </p>
          </div>
        </div>

        {!isPublished && (
          <div className="mt-4 flex flex-col gap-3 border-t border-slate-200 pt-4 sm:flex-row sm:items-end">
            <div className="flex-1">
              <label htmlFor="publish-remarks" className="block text-xs font-medium text-slate-700">
                Overall Result Remarks (Optional)
              </label>
              <input
                id="publish-remarks"
                type="text"
                maxLength={2000}
                value={publishRemarks}
                onChange={(e) => setPublishRemarks(e.target.value)}
                placeholder="Add overall remarks visible to the candidate once published..."
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20"
              />
            </div>
            <div className="flex flex-wrap gap-2">
              <Button variant="secondary" size="sm" disabled={computing} onClick={handleCompute}>
                {computing ? 'Computing...' : 'Refresh Objective Score'}
              </Button>
              <Button
                size="sm"
                disabled={publishing || totals.manualPendingCount > 0 || !score?.id}
                onClick={handlePublish}
              >
                {publishing ? 'Publishing...' : 'Publish Result'}
              </Button>
            </div>
          </div>
        )}
      </Card>

      {/* Descriptive Answers */}
      <section className="space-y-4">
        <h3 className="text-base font-semibold text-slate-900">
          Descriptive Questions ({descriptiveQuestions.length})
        </h3>
        {descriptiveQuestions.length === 0 ? (
          <Card>
            <p className="text-sm text-slate-600">
              This exam contains no descriptive questions. You can compute and publish the score directly.
            </p>
          </Card>
        ) : (
          descriptiveQuestions.map((q) => {
            const revMeta = REVIEW_STATUS_BADGES[q.reviewStatus] || REVIEW_STATUS_BADGES.pending_review;
            return (
              <Card
                key={q.questionId}
                title={`Q${q.order}. ${q.title}`}
                subtitle={`Descriptive • Max ${q.maxMarks} marks`}
                action={<Badge tone={revMeta.tone}>{revMeta.label}</Badge>}
              >
                <p className="whitespace-pre-wrap text-sm text-slate-800">{q.prompt}</p>
                <div className="mt-3 rounded-lg border border-slate-200 bg-white p-3">
                  <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                    Candidate Response
                  </p>
                  <p className="mt-1 whitespace-pre-wrap text-sm text-slate-800">
                    {q.textResponse || <em className="text-slate-400">No response submitted.</em>}
                  </p>
                </div>

                <DescriptiveGradeForm
                  attemptId={attemptId}
                  question={q}
                  isPublished={isPublished}
                  onSaved={loadDetail}
                />
              </Card>
            );
          })
        )}
      </section>

      {/* Objective Summary */}
      {objectiveQuestions.length > 0 && (
        <Card
          title={`Objective Questions Summary (${objectiveQuestions.length})`}
          subtitle="Automatically graded from the locked exam snapshot."
        >
          <div className="space-y-3">
            {objectiveQuestions.map((q) => (
              <div
                key={q.questionId}
                className="flex flex-wrap items-start justify-between gap-3 rounded-lg border border-slate-200 bg-slate-50 p-3 text-sm"
              >
                <div className="min-w-0 flex-1">
                  <p className="font-medium text-slate-900">
                    Q{q.order}. {q.title}{' '}
                    <span className="text-xs font-normal text-slate-500">
                      ({QUESTION_TYPE_LABELS[q.type] || q.type})
                    </span>
                  </p>
                  <p className="mt-0.5 text-xs text-slate-600">{q.prompt}</p>
                  {q.type === 'short_answer' ? (
                    <p className="mt-1 text-xs text-slate-700">
                      Answer: <span className="font-medium">{q.textResponse || '—'}</span> • Expected:{' '}
                      <span className="font-medium">{q.correctAnswer}</span>
                    </p>
                  ) : (
                    <p className="mt-1 text-xs text-slate-700">
                      Selected:{' '}
                      <span className="font-medium">
                        {q.selectedOptionIndexes?.length
                          ? q.selectedOptionIndexes.map((idx) => q.options?.[idx]?.text || idx).join(', ')
                          : 'Unanswered'}
                      </span>
                    </p>
                  )}
                </div>
                <div className="text-right">
                  <Badge
                    tone={q.isCorrect === true ? 'success' : q.isCorrect === false ? 'danger' : 'neutral'}
                  >
                    {q.isCorrect === true ? 'Correct' : q.isCorrect === false ? 'Incorrect' : 'Unanswered'}
                  </Badge>
                  <p className="mt-1 text-xs font-semibold text-slate-900">
                    {q.marksAwarded ?? 0} / {q.maxMarks}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </Card>
      )}
    </div>
  );
}
