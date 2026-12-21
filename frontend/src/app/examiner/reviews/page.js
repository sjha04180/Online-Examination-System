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
import { fetchReviewQueue } from '@/services/scoreService';
import { SCORE_STATUS_BADGES, formatTimestamp } from '@/lib/examHelpers';

const STATUS_FILTERS = [
  { key: '', label: 'All Submissions' },
  { key: 'pending_review', label: 'Pending Review' },
  { key: 'ready_to_publish', label: 'Ready to Publish' },
  { key: 'published', label: 'Published' },
];

export default function ExaminerReviewQueuePage() {
  const { user, loading: authLoading } = useAuth();
  const [items, setItems] = useState([]);
  const [stats, setStats] = useState({ total: 0, pendingReview: 0, readyToPublish: 0, published: 0 });
  const [statusFilter, setStatusFilter] = useState('');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const isStaff = user?.role === 'examiner' || user?.role === 'admin';

  const loadQueue = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const params = {};
      if (statusFilter) params.status = statusFilter;
      if (search.trim()) params.q = search.trim();
      const res = await fetchReviewQueue(params);
      setItems(res?.data?.items || []);
      setStats(res?.data?.stats || { total: 0, pendingReview: 0, readyToPublish: 0, published: 0 });
    } catch (err) {
      setError(err?.message || 'Unable to load the review queue.');
    } finally {
      setLoading(false);
    }
  }, [statusFilter, search]);

  useEffect(() => {
    if (authLoading) return;
    if (!user || !isStaff) {
      setLoading(false);
      return;
    }
    loadQueue();
  }, [authLoading, user, isStaff, loadQueue]);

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
          Sign in with an examiner or admin account to review submitted descriptive answers.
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

  if (!isStaff) {
    return (
      <Alert tone="error" title="Access restricted">
        Only examiner and admin accounts can access the descriptive review queue.
      </Alert>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-slate-900">Descriptive Review Queue</h2>
          <p className="text-sm text-slate-500">
            Evaluate submitted descriptive responses, award validated marks, and publish final scores.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Link
            href="/examiner/results"
            className="inline-flex items-center justify-center rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            View All Results
          </Link>
          <Button variant="secondary" size="sm" disabled={loading} onClick={loadQueue}>
            {loading ? 'Refreshing...' : 'Refresh'}
          </Button>
        </div>
      </div>

      {/* Stats */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <p className="text-xs font-medium uppercase tracking-wide text-slate-500">Total Attempts</p>
          <p className="mt-1 text-2xl font-bold text-slate-900">{stats.total}</p>
        </Card>
        <Card>
          <p className="text-xs font-medium uppercase tracking-wide text-amber-700">Pending Review</p>
          <p className="mt-1 text-2xl font-bold text-amber-700">{stats.pendingReview}</p>
        </Card>
        <Card>
          <p className="text-xs font-medium uppercase tracking-wide text-blue-700">Ready to Publish</p>
          <p className="mt-1 text-2xl font-bold text-blue-700">{stats.readyToPublish}</p>
        </Card>
        <Card>
          <p className="text-xs font-medium uppercase tracking-wide text-emerald-700">Published</p>
          <p className="mt-1 text-2xl font-bold text-emerald-700">{stats.published}</p>
        </Card>
      </div>

      {/* Filters */}
      <Card>
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap gap-2" role="group" aria-label="Filter review status">
            {STATUS_FILTERS.map((opt) => {
              const active = statusFilter === opt.key;
              return (
                <button
                  key={opt.key || 'all'}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setStatusFilter(opt.key)}
                  className={`rounded-full border px-3.5 py-1.5 text-xs font-medium transition-colors ${
                    active
                      ? 'border-brand-600 bg-brand-600 text-white'
                      : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search candidate or exam..."
            aria-label="Search review queue"
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-900 placeholder-slate-400 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20 sm:w-64"
          />
        </div>
      </Card>

      {error && (
        <Alert tone="error" title="Could not load review queue">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span>{error}</span>
            <Button size="sm" variant="secondary" onClick={loadQueue}>
              Retry
            </Button>
          </div>
        </Alert>
      )}

      {loading ? (
        <div className="flex justify-center rounded-xl border border-slate-200 bg-white py-12">
          <LoadingSpinner label="Loading submitted attempts..." />
        </div>
      ) : items.length === 0 ? (
        <EmptyState
          title="No descriptive submissions found"
          description="Submitted attempts containing descriptive questions for your exams will appear here for manual grading."
          action={
            statusFilter || search ? (
              <Button
                size="sm"
                variant="secondary"
                onClick={() => {
                  setStatusFilter('');
                  setSearch('');
                }}
              >
                Clear Filters
              </Button>
            ) : null
          }
        />
      ) : (
        <Card title="Submissions Queue" subtitle={`Showing ${items.length} attempt(s)`}>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[720px] text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-xs font-semibold uppercase tracking-wider text-slate-500">
                  <th className="py-2.5 pr-4">Candidate</th>
                  <th className="px-4 py-2.5">Exam</th>
                  <th className="px-4 py-2.5">Descriptive Progress</th>
                  <th className="px-4 py-2.5">Score</th>
                  <th className="px-4 py-2.5">Status</th>
                  <th className="px-4 py-2.5">Submitted</th>
                  <th className="py-2.5 pl-4 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {items.map((item) => {
                  const badge = SCORE_STATUS_BADGES[item.reviewStatus] || SCORE_STATUS_BADGES.pending_review;
                  return (
                    <tr key={item.attemptId} className="hover:bg-slate-50/70">
                      <td className="py-3 pr-4">
                        <p className="font-medium text-slate-900">
                          {item.candidate?.name || 'Candidate'}
                        </p>
                        <p className="text-xs text-slate-500">{item.candidate?.email || '—'}</p>
                      </td>
                      <td className="px-4 py-3">
                        <p className="font-medium text-slate-900">{item.exam?.title || 'Exam'}</p>
                        <p className="text-xs text-slate-500">{item.exam?.subject || 'General'}</p>
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-700">
                        <span className="font-semibold">
                          {item.descriptiveReviewedCount} / {item.descriptiveTotalCount}
                        </span>{' '}
                        reviewed
                        {item.manualPendingCount > 0 && (
                          <span className="block text-amber-700">
                            {item.manualPendingCount} pending
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-700">
                        <span className="font-semibold text-slate-900">
                          {item.obtainedMarks} / {item.totalMarks}
                        </span>
                        <span className="block text-slate-500">
                          Obj: {item.objectiveMarks} • Desc: {item.descriptiveMarks}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <Badge tone={badge.tone}>{badge.label}</Badge>
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-600">
                        {formatTimestamp(item.submittedAt)}
                      </td>
                      <td className="py-3 pl-4 text-right">
                        <Link
                          href={`/examiner/reviews/${item.attemptId}`}
                          className={`inline-flex items-center justify-center rounded-lg px-3 py-1.5 text-xs font-medium ${
                            item.manualPendingCount > 0
                              ? 'bg-brand-600 text-white hover:bg-brand-700'
                              : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                          }`}
                        >
                          {item.manualPendingCount > 0 ? 'Grade Answers' : 'View / Publish'}
                        </Link>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Card>
      )}
    </div>
  );
}
