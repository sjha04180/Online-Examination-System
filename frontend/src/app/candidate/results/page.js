'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { Card } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Alert } from '@/components/common/Alert';
import { EmptyState } from '@/components/common/EmptyState';
import { LoadingSpinner } from '@/components/common/LoadingSpinner';
import { useAuth } from '@/hooks/useAuth';
import { fetchMyResults } from '@/services/scoreService';
import { SCORE_STATUS_BADGES, formatTimestamp } from '@/lib/examHelpers';

export default function CandidateResultsPage() {
  const { user, loading: authLoading } = useAuth();
  const [publishedResults, setPublishedResults] = useState([]);
  const [pendingResults, setPendingResults] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const isCandidate = user?.role === 'candidate';

  const loadResults = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await fetchMyResults();
      setPublishedResults(res?.data?.publishedResults || []);
      setPendingResults(res?.data?.pendingResults || []);
    } catch (err) {
      setError(err?.message || 'Unable to load your results right now.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (authLoading) return;
    if (!user || !isCandidate) {
      setLoading(false);
      return;
    }
    loadResults();
  }, [authLoading, user, isCandidate, loadResults]);

  if (authLoading) {
    return (
      <div className="flex justify-center py-12">
        <LoadingSpinner label="Checking your session..." />
      </div>
    );
  }

  if (!user) {
    return (
      <Card title="Sign in required">
        <p className="text-sm text-slate-600">
          Please sign in with your candidate account to view your published results.
        </p>
        <div className="mt-4">
          <Link
            href="/login"
            className="inline-flex items-center justify-center rounded-lg bg-brand-600 px-4 py-2 text-sm font-medium text-white hover:bg-brand-700"
          >
            Go to Sign In
          </Link>
        </div>
      </Card>
    );
  }

  if (!isCandidate) {
    return (
      <Alert tone="warning" title="Candidate account required">
        Candidate results can only be accessed with a candidate account. Staff should use the Results Oversight view.
      </Alert>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-slate-900">My Results</h2>
          <p className="text-sm text-slate-500">
            View your published scores, examiner feedback, and pending evaluations.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Link
            href="/candidate/appeals"
            className="inline-flex items-center justify-center rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            My Appeals
          </Link>
          <Button variant="secondary" size="sm" disabled={loading} onClick={loadResults}>
            {loading ? 'Refreshing...' : 'Refresh'}
          </Button>
        </div>
      </div>

      {error && (
        <Alert tone="error" title="Could not load results">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span>{error}</span>
            <Button size="sm" variant="secondary" onClick={loadResults}>
              Retry
            </Button>
          </div>
        </Alert>
      )}

      {loading ? (
        <div className="flex justify-center rounded-xl border border-slate-200 bg-white py-12">
          <LoadingSpinner label="Loading your results..." />
        </div>
      ) : publishedResults.length === 0 && pendingResults.length === 0 ? (
        <EmptyState
          title="No submitted exams yet"
          description="Once you complete an examination and your examiner publishes the score, your result will appear here."
          action={
            <Link
              href="/candidate"
              className="inline-flex items-center justify-center rounded-lg bg-brand-600 px-4 py-2 text-sm font-medium text-white hover:bg-brand-700"
            >
              Go to My Exams
            </Link>
          }
        />
      ) : (
        <>
          {/* Published Results */}
          <section className="space-y-4">
            <h3 className="text-base font-semibold text-slate-900">
              Published Results ({publishedResults.length})
            </h3>
            {publishedResults.length === 0 ? (
              <Card>
                <p className="text-sm text-slate-600">
                  No results have been published yet. Pending submissions are listed below.
                </p>
              </Card>
            ) : (
              <div className="grid gap-4 md:grid-cols-2">
                {publishedResults.map((result) => (
                  <Card
                    key={result.id}
                    title={result.examDetails?.title || 'Examination'}
                    subtitle={`${result.examDetails?.subject || 'General'} • Published ${formatTimestamp(result.publishedAt)}`}
                    action={
                      <Badge tone={result.passed ? 'success' : 'danger'}>
                        {result.passed ? 'Passed' : 'Failed'}
                      </Badge>
                    }
                  >
                    <div className="grid grid-cols-3 gap-3 rounded-lg border border-slate-200 bg-slate-50 p-3 text-center">
                      <div>
                        <p className="text-xs text-slate-500">Score</p>
                        <p className="mt-0.5 text-sm font-bold text-slate-900">
                          {result.obtainedMarks} / {result.totalMarks}
                        </p>
                      </div>
                      <div>
                        <p className="text-xs text-slate-500">Percentage</p>
                        <p className="mt-0.5 text-sm font-bold text-slate-900">
                          {result.percentage}%
                        </p>
                      </div>
                      <div>
                        <p className="text-xs text-slate-500">Status</p>
                        <p className="mt-0.5 text-xs font-semibold text-emerald-700">Published</p>
                      </div>
                    </div>

                    {result.remarks && (
                      <p className="mt-3 text-xs text-slate-600">
                        <span className="font-semibold text-slate-800">Remarks:</span> {result.remarks}
                      </p>
                    )}

                    <div className="mt-4 flex flex-wrap justify-end gap-2">
                      <Link
                        href={`/candidate/results/${result.attempt}`}
                        className="inline-flex items-center justify-center rounded-lg bg-brand-600 px-3.5 py-2 text-xs font-medium text-white hover:bg-brand-700"
                      >
                        View Breakdown &amp; Appeal
                      </Link>
                    </div>
                  </Card>
                ))}
              </div>
            )}
          </section>

          {/* Pending Evaluations */}
          {pendingResults.length > 0 && (
            <section className="space-y-3">
              <h3 className="text-base font-semibold text-slate-900">
                Awaiting Publication ({pendingResults.length})
              </h3>
              <Card>
                <p className="mb-3 text-xs text-slate-500">
                  These attempts have been submitted and are currently under evaluation or awaiting final publication.
                </p>
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[520px] text-left text-sm">
                    <thead>
                      <tr className="border-b border-slate-200 text-xs font-semibold uppercase tracking-wider text-slate-500">
                        <th className="py-2 pr-4">Exam</th>
                        <th className="px-4 py-2">Evaluation Status</th>
                        <th className="py-2 pl-4 text-right">Submitted</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {pendingResults.map((item) => {
                        const badge =
                          SCORE_STATUS_BADGES[item.resultStatus] || SCORE_STATUS_BADGES.pending_review;
                        return (
                          <tr key={item.attemptId}>
                            <td className="py-3 pr-4">
                              <p className="font-medium text-slate-900">
                                {item.examDetails?.title || 'Examination'}
                              </p>
                              <p className="text-xs text-slate-500">
                                {item.examDetails?.subject || 'General'}
                              </p>
                            </td>
                            <td className="px-4 py-3">
                              <Badge tone={badge.tone}>
                                {item.resultStatus === 'ready_to_publish'
                                  ? 'Evaluated — Awaiting Release'
                                  : 'Pending Review'}
                              </Badge>
                            </td>
                            <td className="py-3 pl-4 text-right text-xs text-slate-600">
                              {formatTimestamp(item.submittedAt)}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </Card>
            </section>
          )}
        </>
      )}
    </div>
  );
}
