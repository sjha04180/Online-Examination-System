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
import { fetchResultByAttempt } from '@/services/scoreService';
import { fetchMyAppeals, submitAppeal } from '@/services/appealService';
import {
  APPEAL_STATUS_BADGES,
  QUESTION_TYPE_LABELS,
  formatTimestamp,
} from '@/lib/examHelpers';

export default function CandidateResultDetailPage() {
  const params = useParams();
  const attemptId = typeof params?.attemptId === 'string' ? params.attemptId : '';
  const { user, loading: authLoading } = useAuth();

  const [data, setData] = useState(null);
  const [appeals, setAppeals] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [answerId, setAnswerId] = useState('');
  const [reason, setReason] = useState('');
  const [submittingAppeal, setSubmittingAppeal] = useState(false);
  const [appealError, setAppealError] = useState('');
  const [appealSuccess, setAppealSuccess] = useState('');

  const isCandidate = user?.role === 'candidate';

  const loadData = useCallback(async () => {
    if (!attemptId) return;
    setLoading(true);
    setError('');
    try {
      const [res, appealsRes] = await Promise.all([
        fetchResultByAttempt(attemptId),
        fetchMyAppeals(),
      ]);
      setData(res?.data || null);
      const allMyAppeals = appealsRes?.data?.appeals || [];
      setAppeals(allMyAppeals.filter((a) => a.attempt === attemptId));
    } catch (err) {
      setError(err?.message || 'Unable to load result breakdown.');
    } finally {
      setLoading(false);
    }
  }, [attemptId]);

  useEffect(() => {
    if (authLoading) return;
    if (!user || !isCandidate) {
      setLoading(false);
      return;
    }
    loadData();
  }, [authLoading, user, isCandidate, loadData]);

  const handleSubmitAppeal = async (e) => {
    e.preventDefault();
    setAppealError('');
    setAppealSuccess('');

    if (reason.trim().length < 10) {
      setAppealError('Please provide at least 10 characters explaining your appeal.');
      return;
    }

    setSubmittingAppeal(true);
    try {
      await submitAppeal({
        scoreId: data.score.id,
        attemptId,
        answerId: answerId || null,
        reason: reason.trim(),
      });
      setAppealSuccess('Your appeal has been submitted and is pending review.');
      setReason('');
      setAnswerId('');
      await loadData();
    } catch (err) {
      setAppealError(err?.message || 'Could not submit your appeal.');
    } finally {
      setSubmittingAppeal(false);
    }
  };

  if (authLoading || loading) {
    return (
      <div className="flex justify-center py-12">
        <LoadingSpinner label="Loading your result..." />
      </div>
    );
  }

  if (!user || !isCandidate) {
    return (
      <Alert tone="warning" title="Candidate account required">
        Please sign in with your candidate account to view this result.
      </Alert>
    );
  }

  if (error) {
    return (
      <div className="space-y-4">
        <Alert tone="error" title="Result unavailable">{error}</Alert>
        <Link
          href="/candidate/results"
          className="inline-flex items-center rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
        >
          ← Back to My Results
        </Link>
      </div>
    );
  }

  if (!data?.score) return null;

  const { score, exam, attempt, breakdown = [] } = data;
  const appealableAnswers = breakdown.filter((q) => Boolean(q.answerId));

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <Link href="/candidate/results" className="text-xs font-medium text-brand-700 hover:underline">
            ← Back to My Results
          </Link>
          <h2 className="mt-1 text-xl font-bold text-slate-900">{exam?.title || 'Exam Result'}</h2>
          <p className="text-sm text-slate-500">
            {exam?.subject || 'General'} • Submitted {formatTimestamp(attempt?.submittedAt)} • Published{' '}
            {formatTimestamp(score.publishedAt)}
          </p>
        </div>
        <Badge tone={score.passed ? 'success' : 'danger'}>
          {score.passed ? 'Passed' : 'Failed'}
        </Badge>
      </div>

      {/* Summary Cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <p className="text-xs text-slate-500">Total Obtained</p>
          <p className="mt-1 text-2xl font-bold text-slate-900">
            {score.obtainedMarks} / {score.totalMarks}
          </p>
        </Card>
        <Card>
          <p className="text-xs text-slate-500">Percentage</p>
          <p className="mt-1 text-2xl font-bold text-slate-900">{score.percentage}%</p>
        </Card>
        <Card>
          <p className="text-xs text-slate-500">Objective Score</p>
          <p className="mt-1 text-2xl font-bold text-slate-900">{score.objectiveMarks}</p>
        </Card>
        <Card>
          <p className="text-xs text-slate-500">Descriptive Score</p>
          <p className="mt-1 text-2xl font-bold text-slate-900">{score.descriptiveMarks}</p>
        </Card>
      </div>

      {score.remarks && (
        <Alert tone="info" title="Overall Examiner Remarks">
          {score.remarks}
        </Alert>
      )}

      {/* Question Breakdown */}
      <section className="space-y-4">
        <h3 className="text-base font-semibold text-slate-900">Per-Question Breakdown</h3>
        {breakdown.map((q) => (
          <Card
            key={q.questionId}
            title={`Q${q.order}. ${q.title}`}
            subtitle={`${QUESTION_TYPE_LABELS[q.type] || q.type} • Max ${q.maxMarks} marks`}
            action={
              <div className="flex items-center gap-2">
                {q.type !== 'descriptive' && (
                  <Badge
                    tone={q.isCorrect === true ? 'success' : q.isCorrect === false ? 'danger' : 'neutral'}
                  >
                    {q.isCorrect === true ? 'Correct' : q.isCorrect === false ? 'Incorrect' : 'Unanswered'}
                  </Badge>
                )}
                <Badge tone="info">
                  {q.marksAwarded ?? 0} / {q.maxMarks}
                </Badge>
              </div>
            }
          >
            <p className="whitespace-pre-wrap text-sm text-slate-800">{q.prompt}</p>

            <div className="mt-3 rounded-lg border border-slate-200 bg-slate-50 p-3 text-sm">
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                Your Response
              </p>
              {q.type === 'mcq' || q.type === 'true_false' ? (
                <p className="mt-1 text-slate-800">
                  {q.selectedOptionIndexes?.length
                    ? q.selectedOptionIndexes.map((idx) => q.options?.[idx]?.text || idx).join(', ')
                    : 'No option selected'}
                </p>
              ) : (
                <p className="mt-1 whitespace-pre-wrap text-slate-800">
                  {q.textResponse || <em className="text-slate-400">No response submitted.</em>}
                </p>
              )}
            </div>

            {q.feedback && (
              <div className="mt-3 rounded-lg border border-blue-100 bg-blue-50 p-3 text-xs text-blue-900">
                <p className="font-semibold">Examiner Feedback</p>
                <p className="mt-1 whitespace-pre-wrap">{q.feedback}</p>
              </div>
            )}
          </Card>
        ))}
      </section>

      {/* Appeal Submission */}
      <Card
        title="Submit an Appeal"
        subtitle="If you believe a question or score was evaluated incorrectly, submit a formal appeal for review."
      >
        {appealError && <Alert tone="error">{appealError}</Alert>}
        {appealSuccess && <Alert tone="success">{appealSuccess}</Alert>}

        <form onSubmit={handleSubmitAppeal} className="mt-3 space-y-4">
          <div>
            <label htmlFor="appeal-answer" className="block text-xs font-medium text-slate-700">
              Scope (Optional)
            </label>
            <select
              id="appeal-answer"
              value={answerId}
              onChange={(e) => setAnswerId(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20"
            >
              <option value="">Entire Result / Overall Score</option>
              {appealableAnswers.map((q) => (
                <option key={q.answerId} value={q.answerId}>
                  Q{q.order}: {q.title} ({q.marksAwarded ?? 0}/{q.maxMarks})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="appeal-reason" className="block text-xs font-medium text-slate-700">
              Reason for Appeal (10 – 2000 characters)
            </label>
            <textarea
              id="appeal-reason"
              rows={4}
              minLength={10}
              maxLength={2000}
              required
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Explain clearly which rubric point or answer you would like re-evaluated..."
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20"
            />
          </div>
          <Button type="submit" disabled={submittingAppeal}>
            {submittingAppeal ? 'Submitting Appeal...' : 'Submit Appeal'}
          </Button>
        </form>
      </Card>

      {/* Existing Appeals for This Attempt */}
      {appeals.length > 0 && (
        <Card title="Appeals for This Attempt">
          <div className="space-y-3">
            {appeals.map((appeal) => {
              const meta = APPEAL_STATUS_BADGES[appeal.status] || APPEAL_STATUS_BADGES.pending;
              return (
                <div key={appeal.id} className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-sm">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <Badge tone={meta.tone}>{meta.label}</Badge>
                    <span className="text-xs text-slate-500">{formatTimestamp(appeal.createdAt)}</span>
                  </div>
                  <p className="mt-2 whitespace-pre-wrap text-slate-800">{appeal.reason}</p>
                  {appeal.resolutionNotes && (
                    <div className="mt-2 rounded border border-slate-200 bg-white p-2 text-xs text-slate-700">
                      <span className="font-semibold">Resolution:</span> {appeal.resolutionNotes}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </Card>
      )}
    </div>
  );
}
