'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { Card } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Alert } from '@/components/common/Alert';
import { LoadingSpinner } from '@/components/common/LoadingSpinner';
import { useAuth } from '@/hooks/useAuth';
import api from '@/services/api';
import { formatTimestamp } from '@/lib/examHelpers';

export default function ExaminerDashboardPage() {
  const { user, loading: authLoading } = useAuth();
  const [overview, setOverview] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const isStaff = user?.role === 'examiner' || user?.role === 'admin';

  const loadOverview = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await api.get('/authoring/overview');
      setOverview(res?.data || null);
    } catch (err) {
      setError(err?.message || 'Unable to load examiner overview.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (authLoading) return;
    if (!user || !isStaff) {
      setLoading(false);
      return;
    }
    loadOverview();
  }, [authLoading, user, isStaff, loadOverview]);

  if (authLoading) {
    return (
      <div className="flex justify-center py-12">
        <LoadingSpinner label="Loading examiner workspace..." />
      </div>
    );
  }

  if (!user) {
    return (
      <Card title="Examiner Sign-In Required">
        <p className="text-sm text-slate-600">
          Please sign in with an examiner or administrator account to author exams, review submissions, and publish results.
        </p>
        <div className="mt-4">
          <Link
            href="/login"
            className="inline-flex items-center rounded-lg bg-brand-600 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-700"
          >
            Sign In
          </Link>
        </div>
      </Card>
    );
  }

  if (!isStaff) {
    return (
      <Alert tone="error" title="Examiner access required">
        You are signed in as <strong>{user.role}</strong>. Examiner or Admin permissions are required.
      </Alert>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-slate-600">
          Real-time summary of your authored question bank, scheduled exams, pending evaluations, and appeals.
        </p>
        <div className="flex gap-2">
          <Link
            href="/examiner/authoring"
            className="rounded-lg bg-brand-600 px-3.5 py-1.5 text-xs font-semibold text-white shadow-sm hover:bg-brand-700"
          >
            + Create New Exam
          </Link>
          <Button variant="secondary" size="sm" onClick={loadOverview} disabled={loading}>
            {loading ? 'Refreshing...' : 'Refresh'}
          </Button>
        </div>
      </div>

      {error && <Alert tone="error">{error}</Alert>}

      {loading && !overview ? (
        <div className="flex justify-center rounded-xl border border-slate-200 bg-white py-12">
          <LoadingSpinner label="Loading examiner statistics..." />
        </div>
      ) : (
        overview && (
          <>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <Card>
                <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                  Question Bank
                </p>
                <p className="mt-1 text-2xl font-bold text-slate-900">
                  {overview.questionsCount}
                </p>
                <p className="mt-1 text-xs text-slate-500">Active authored questions</p>
              </Card>

              <Card>
                <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                  Exams Authored
                </p>
                <p className="mt-1 text-2xl font-bold text-slate-900">{overview.examsCount}</p>
                <p className="mt-1 text-xs text-slate-500">
                  {overview.publishedExams} Published · {overview.draftExams} Draft ·{' '}
                  {overview.upcomingExams} Upcoming
                </p>
              </Card>

              <Card>
                <p className="text-xs font-semibold uppercase tracking-wide text-amber-700">
                  Pending Reviews
                </p>
                <p className="mt-1 text-2xl font-bold text-amber-700">
                  {overview.pendingReviewCount}
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  {overview.readyToPublishCount} Ready to Publish
                </p>
              </Card>

              <Card>
                <p className="text-xs font-semibold uppercase tracking-wide text-blue-700">
                  Open Appeals
                </p>
                <p className="mt-1 text-2xl font-bold text-blue-700">
                  {overview.openAppealsCount}
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  {overview.publishedScoreCount} Published Results
                </p>
              </Card>
            </div>

            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              <Card
                title="Question Bank & Exam Builder"
                action={<Badge tone="success">Active</Badge>}
              >
                <p className="text-sm text-slate-600">
                  Author inline questions &amp; answers, configure schedules, assign candidates, and publish exams.
                </p>
                <Link
                  href="/examiner/authoring"
                  className="mt-3 inline-block text-sm font-semibold text-brand-700 hover:underline"
                >
                  Open Exam Builder →
                </Link>
              </Card>

              <Card
                title="Descriptive Review Queue"
                action={
                  <Badge tone={overview.pendingReviewCount > 0 ? 'warning' : 'success'}>
                    {overview.pendingReviewCount} Pending
                  </Badge>
                }
              >
                <p className="text-sm text-slate-600">
                  Evaluate submitted descriptive responses, record feedback, and finalize candidate scores.
                </p>
                <Link
                  href="/examiner/reviews"
                  className="mt-3 inline-block text-sm font-semibold text-brand-700 hover:underline"
                >
                  Open Review Queue →
                </Link>
              </Card>

              <Card
                title="Results & Grade Appeals"
                action={
                  <Badge tone={overview.openAppealsCount > 0 ? 'warning' : 'info'}>
                    {overview.openAppealsCount} Appeals
                  </Badge>
                }
              >
                <p className="text-sm text-slate-600">
                  Publish ready results to candidates and resolve post-result re-evaluation requests.
                </p>
                <div className="mt-3 flex gap-4 text-sm font-semibold">
                  <Link href="/examiner/results" className="text-brand-700 hover:underline">
                    Results →
                  </Link>
                  <Link href="/examiner/appeals" className="text-brand-700 hover:underline">
                    Appeals →
                  </Link>
                </div>
              </Card>
            </div>

            <Card
              title="Recent Examinations"
              subtitle="Latest drafts, published assessments, and schedules"
              action={
                <Link href="/examiner/authoring" className="text-xs font-semibold text-brand-600 hover:underline">
                  Manage all →
                </Link>
              }
            >
              {overview.recentExams?.length ? (
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[600px] text-left text-sm">
                    <thead>
                      <tr className="border-b border-slate-200 text-xs font-semibold uppercase tracking-wider text-slate-500">
                        <th className="py-2 pr-4">Exam</th>
                        <th className="px-4 py-2">Status</th>
                        <th className="px-4 py-2">Marks / Duration</th>
                        <th className="px-4 py-2">Scheduled Window</th>
                        <th className="py-2 pl-4 text-right">Candidates</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {overview.recentExams.map((ex) => (
                        <tr key={ex._id} className="hover:bg-slate-50/70">
                          <td className="py-2.5 pr-4">
                            <p className="font-semibold text-slate-900">{ex.title}</p>
                            <p className="text-xs text-slate-500">{ex.subject || 'General'}</p>
                          </td>
                          <td className="px-4 py-2.5">
                            <Badge
                              tone={
                                ex.status === 'published'
                                  ? 'success'
                                  : ex.status === 'archived'
                                    ? 'neutral'
                                    : 'warning'
                              }
                            >
                              {ex.status}
                            </Badge>
                          </td>
                          <td className="px-4 py-2.5 text-xs text-slate-600">
                            {ex.totalMarks} marks · {ex.durationMinutes} min
                          </td>
                          <td className="px-4 py-2.5 text-xs text-slate-600">
                            {ex.scheduledStart ? formatTimestamp(ex.scheduledStart) : 'Immediate'}
                          </td>
                          <td className="py-2.5 pl-4 text-right text-xs font-medium text-slate-700">
                            {(ex.allowedCandidates || []).length}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <p className="text-sm text-slate-500">
                  No examinations yet. Click <strong>Create New Exam</strong> to author your first assessment.
                </p>
              )}
            </Card>
          </>
        )
      )}
    </div>
  );
}
