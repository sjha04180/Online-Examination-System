'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { Card } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Alert } from '@/components/common/Alert';
import { LoadingSpinner } from '@/components/common/LoadingSpinner';
import { BackendStatusCard } from '@/components/common/BackendStatusCard';
import { useAuth } from '@/hooks/useAuth';
import { fetchAdminStats } from '@/services/adminService';
import { formatTimestamp } from '@/lib/examHelpers';

export default function AdminDashboardPage() {
  const { user, loading: authLoading } = useAuth();
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const isAdmin = user?.role === 'admin';

  const loadStats = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await fetchAdminStats();
      setStats(res?.data || null);
    } catch (err) {
      setError(err?.message || 'Unable to load platform statistics.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (authLoading) return;
    if (!user || !isAdmin) {
      setLoading(false);
      return;
    }
    loadStats();
  }, [authLoading, user, isAdmin, loadStats]);

  if (authLoading) {
    return (
      <div className="flex justify-center py-12">
        <LoadingSpinner label="Verifying administrator session..." />
      </div>
    );
  }

  if (!user) {
    return (
      <Card title="Administrator Sign-In Required">
        <p className="text-sm text-slate-600">
          Please sign in with an administrator account to view live platform metrics and governance controls.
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

  if (!isAdmin) {
    return (
      <Alert tone="error" title="Access restricted">
        You are signed in as <strong>{user.role}</strong>. Administrator privileges are required to access the Admin Control Center.
      </Alert>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-slate-600">
          Live operational metrics aggregated directly from MongoDB collections.
        </p>
        <Button variant="secondary" size="sm" onClick={loadStats} disabled={loading}>
          {loading ? 'Refreshing...' : 'Refresh Metrics'}
        </Button>
      </div>

      {error && <Alert tone="error">{error}</Alert>}

      {loading && !stats ? (
        <div className="flex justify-center rounded-xl border border-slate-200 bg-white py-12">
          <LoadingSpinner label="Loading platform analytics..." />
        </div>
      ) : (
        stats && (
          <>
            {/* Top KPI Cards */}
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <Card>
                <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                  Registered Users
                </p>
                <p className="mt-1 text-2xl font-bold text-slate-900">{stats.users.total}</p>
                <p className="mt-1 text-xs text-slate-500">
                  {stats.users.byRole.admin} Admin · {stats.users.byRole.examiner} Examiner ·{' '}
                  {stats.users.byRole.candidate} Candidate
                </p>
              </Card>

              <Card>
                <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                  Examinations
                </p>
                <p className="mt-1 text-2xl font-bold text-slate-900">{stats.exams.total}</p>
                <p className="mt-1 text-xs text-slate-500">
                  {stats.exams.published} Published · {stats.exams.draft} Draft ·{' '}
                  {stats.exams.upcoming} Upcoming
                </p>
              </Card>

              <Card>
                <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                  Attempts &amp; Reviews
                </p>
                <p className="mt-1 text-2xl font-bold text-slate-900">{stats.attempts.total}</p>
                <p className="mt-1 text-xs text-slate-500">
                  {stats.attempts.inProgress} Active · {stats.results.pendingReview} Pending Review
                </p>
              </Card>

              <Card>
                <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                  Results &amp; Appeals
                </p>
                <p className="mt-1 text-2xl font-bold text-slate-900">
                  {stats.results.passRate}% Pass Rate
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  {stats.results.published} Published · {stats.appeals.open} Open Appeals
                </p>
              </Card>
            </div>

            {/* Quick Navigation Cards */}
            <div className="grid gap-4 md:grid-cols-3">
              <Card
                title="User & Role Management"
                subtitle={`${stats.users.active} active / ${stats.users.inactive} inactive accounts`}
                action={<Badge tone="info">Users</Badge>}
              >
                <p className="text-sm text-slate-600">
                  Create accounts, update roles, and activate or deactivate examiners and candidates.
                </p>
                <Link
                  href="/admin/users"
                  className="mt-4 inline-block text-sm font-semibold text-brand-600 hover:underline"
                >
                  Open User Directory →
                </Link>
              </Card>

              <Card
                title="Examination Oversight"
                subtitle={`${stats.questions.total} questions across ${stats.exams.total} exams`}
                action={<Badge tone="success">Exams</Badge>}
              >
                <p className="text-sm text-slate-600">
                  Inspect all exams across examiners, publish drafts, or archive cancelled exams.
                </p>
                <Link
                  href="/admin/exams"
                  className="mt-4 inline-block text-sm font-semibold text-brand-600 hover:underline"
                >
                  Manage Exams →
                </Link>
              </Card>

              <Card
                title="Security Audit Logs"
                subtitle="Auth, user changes, exam lifecycle & grading events"
                action={<Badge tone="warning">Audit</Badge>}
              >
                <p className="text-sm text-slate-600">
                  Review timestamped actions with actor roles and IP metadata.
                </p>
                <Link
                  href="/admin/audit-logs"
                  className="mt-4 inline-block text-sm font-semibold text-brand-600 hover:underline"
                >
                  View Audit Trail →
                </Link>
              </Card>
            </div>

            {/* Recent Audit Events */}
            <Card
              title="Recent Platform Activity"
              subtitle="Latest recorded security and operational events"
              action={
                <Link href="/admin/audit-logs" className="text-xs font-semibold text-brand-600 hover:underline">
                  View all →
                </Link>
              }
            >
              {stats.recentAuditLogs?.length ? (
                <div className="divide-y divide-slate-100">
                  {stats.recentAuditLogs.map((log) => (
                    <div
                      key={log._id}
                      className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-sm"
                    >
                      <div>
                        <span className="mr-2 rounded bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-700">
                          {log.action}
                        </span>
                        <span className="text-slate-800">{log.summary}</span>
                      </div>
                      <span className="text-xs text-slate-500">
                        {formatTimestamp(log.createdAt)}
                      </span>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-sm text-slate-500">No audit events recorded yet.</p>
              )}
            </Card>
          </>
        )
      )}

      <BackendStatusCard />
    </div>
  );
}
