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
import { fetchStaffScores, publishScore } from '@/services/scoreService';
import { SCORE_STATUS_BADGES, formatTimestamp } from '@/lib/examHelpers';

export default function ExaminerResultsPage() {
  const { user, loading: authLoading } = useAuth();
  const [scores, setScores] = useState([]);
  const [stats, setStats] = useState({ total: 0, published: 0, readyToPublish: 0, pendingReview: 0, passed: 0, failed: 0 });
  const [statusFilter, setStatusFilter] = useState('');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [publishingId, setPublishingId] = useState(null);
  const [notice, setNotice] = useState('');

  const isStaff = user?.role === 'examiner' || user?.role === 'admin';

  const loadScores = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const params = {};
      if (statusFilter) params.status = statusFilter;
      if (search.trim()) params.q = search.trim();
      const res = await fetchStaffScores(params);
      setScores(res?.data?.scores || []);
      setStats(res?.data?.stats || { total: 0, published: 0, readyToPublish: 0, pendingReview: 0, passed: 0, failed: 0 });
    } catch (err) {
      setError(err?.message || 'Unable to load results.');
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
    loadScores();
  }, [authLoading, user, isStaff, loadScores]);

  const handleQuickPublish = async (scoreId) => {
    setPublishingId(scoreId);
    setNotice('');
    setError('');
    try {
      await publishScore(scoreId);
      setNotice('Score published successfully.');
      await loadScores();
    } catch (err) {
      setError(err?.message || 'Could not publish result.');
    } finally {
      setPublishingId(null);
    }
  };

  if (authLoading) {
    return (
      <div className="flex justify-center py-12">
        <LoadingSpinner label="Checking your session..." />
      </div>
    );
  }

  if (!user || !isStaff) {
    return (
      <Alert tone="error" title="Access restricted">
        Only examiner and admin accounts can view platform results oversight.
      </Alert>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-slate-900">
            {user.role === 'admin' ? 'All Exam Results (Admin Oversight)' : 'Exam Results'}
          </h2>
          <p className="text-sm text-slate-500">
            Track graded scores, pass/fail outcomes, and publish finalized results.
          </p>
        </div>
        <Button variant="secondary" size="sm" disabled={loading} onClick={loadScores}>
          {loading ? 'Refreshing...' : 'Refresh'}
        </Button>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <p className="text-xs font-medium uppercase tracking-wide text-slate-500">Total Scores</p>
          <p className="mt-1 text-2xl font-bold text-slate-900">{stats.total}</p>
        </Card>
        <Card>
          <p className="text-xs font-medium uppercase tracking-wide text-emerald-700">Published</p>
          <p className="mt-1 text-2xl font-bold text-emerald-700">{stats.published}</p>
        </Card>
        <Card>
          <p className="text-xs font-medium uppercase tracking-wide text-blue-700">Ready to Publish</p>
          <p className="mt-1 text-2xl font-bold text-blue-700">{stats.readyToPublish}</p>
        </Card>
        <Card>
          <p className="text-xs font-medium uppercase tracking-wide text-slate-500">Pass / Fail</p>
          <p className="mt-1 text-2xl font-bold text-slate-900">
            {stats.passed} / {stats.failed}
          </p>
        </Card>
      </div>

      <Card>
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap gap-2">
            {[
              { key: '', label: 'All' },
              { key: 'pending_review', label: 'Pending Review' },
              { key: 'ready_to_publish', label: 'Ready to Publish' },
              { key: 'published', label: 'Published' },
            ].map((opt) => (
              <button
                key={opt.key || 'all'}
                type="button"
                onClick={() => setStatusFilter(opt.key)}
                className={`rounded-full border px-3.5 py-1.5 text-xs font-medium transition-colors ${
                  statusFilter === opt.key
                    ? 'border-brand-600 bg-brand-600 text-white'
                    : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search candidate or exam..."
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-900 placeholder-slate-400 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20 sm:w-64"
          />
        </div>
      </Card>

      {notice && <Alert tone="success">{notice}</Alert>}
      {error && <Alert tone="error">{error}</Alert>}

      {loading ? (
        <div className="flex justify-center rounded-xl border border-slate-200 bg-white py-12">
          <LoadingSpinner label="Loading scores..." />
        </div>
      ) : scores.length === 0 ? (
        <EmptyState
          title="No scores recorded yet"
          description="Scores are generated automatically once attempts are graded or descriptive reviews are saved."
        />
      ) : (
        <Card title="Scores Directory" subtitle={`Showing ${scores.length} record(s)`}>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[740px] text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-xs font-semibold uppercase tracking-wider text-slate-500">
                  <th className="py-2.5 pr-4">Candidate</th>
                  <th className="px-4 py-2.5">Exam</th>
                  <th className="px-4 py-2.5">Marks</th>
                  <th className="px-4 py-2.5">Result</th>
                  <th className="px-4 py-2.5">Status</th>
                  <th className="px-4 py-2.5">Published</th>
                  <th className="py-2.5 pl-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {scores.map((s) => {
                  const statusMeta = SCORE_STATUS_BADGES[s.status] || SCORE_STATUS_BADGES.pending_review;
                  return (
                    <tr key={s.id} className="hover:bg-slate-50/70">
                      <td className="py-3 pr-4">
                        <p className="font-medium text-slate-900">{s.candidateDetails?.name || 'Candidate'}</p>
                        <p className="text-xs text-slate-500">{s.candidateDetails?.email || '—'}</p>
                      </td>
                      <td className="px-4 py-3">
                        <p className="font-medium text-slate-900">{s.examDetails?.title || 'Exam'}</p>
                        <p className="text-xs text-slate-500">{s.examDetails?.subject || 'General'}</p>
                      </td>
                      <td className="px-4 py-3 text-xs">
                        <span className="font-semibold text-slate-900">
                          {s.obtainedMarks} / {s.totalMarks}
                        </span>
                        <span className="block text-slate-500">{s.percentage}%</span>
                      </td>
                      <td className="px-4 py-3">
                        {s.manualPendingCount > 0 ? (
                          <Badge tone="warning">Pending</Badge>
                        ) : (
                          <Badge tone={s.passed ? 'success' : 'danger'}>
                            {s.passed ? 'Passed' : 'Failed'}
                          </Badge>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <Badge tone={statusMeta.tone}>{statusMeta.label}</Badge>
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-600">
                        {s.publishedAt ? formatTimestamp(s.publishedAt) : '—'}
                      </td>
                      <td className="py-3 pl-4 text-right">
                        <div className="inline-flex items-center gap-2">
                          <Link
                            href={`/examiner/reviews/${s.attempt}`}
                            className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                          >
                            Review
                          </Link>
                          {s.status === 'ready_to_publish' && (
                            <Button
                              size="sm"
                              disabled={publishingId === s.id}
                              onClick={() => handleQuickPublish(s.id)}
                            >
                              {publishingId === s.id ? 'Publishing...' : 'Publish'}
                            </Button>
                          )}
                        </div>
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
