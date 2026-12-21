'use client';

import { useCallback, useEffect, useState } from 'react';
import { Card } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Alert } from '@/components/common/Alert';
import { LoadingSpinner } from '@/components/common/LoadingSpinner';
import { useAuth } from '@/hooks/useAuth';
import { fetchAdminAuditLogs } from '@/services/adminService';
import { formatTimestamp } from '@/lib/examHelpers';

export default function AdminAuditLogsPage() {
  const { user, loading: authLoading } = useAuth();
  const [logs, setLogs] = useState([]);
  const [pagination, setPagination] = useState({ page: 1, total: 0, hasNext: false });
  const [actorRole, setActorRole] = useState('');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const isAdmin = user?.role === 'admin';

  const loadLogs = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const params = { page, limit: 20 };
      if (actorRole) params.actorRole = actorRole;
      if (search.trim()) params.q = search.trim();
      const res = await fetchAdminAuditLogs(params);
      setLogs(res?.data?.logs || []);
      setPagination(res?.pagination || { page: 1, total: 0, hasNext: false });
    } catch (err) {
      setError(err?.message || 'Unable to load audit logs.');
    } finally {
      setLoading(false);
    }
  }, [page, actorRole, search]);

  useEffect(() => {
    if (authLoading) return;
    if (!user || !isAdmin) {
      setLoading(false);
      return;
    }
    loadLogs();
  }, [authLoading, user, isAdmin, loadLogs]);

  if (authLoading) {
    return (
      <div className="flex justify-center py-12">
        <LoadingSpinner label="Checking permissions..." />
      </div>
    );
  }

  if (!user || !isAdmin) {
    return (
      <Alert tone="error" title="Administrator access required">
        Only administrators can view the security audit log.
      </Alert>
    );
  }

  return (
    <div className="space-y-6">
      {error && <Alert tone="error">{error}</Alert>}

      <Card
        title={`Security & Activity Audit Trail (${pagination.total || logs.length})`}
        subtitle="Immutable log of authentication, user governance, and exam lifecycle events"
        action={
          <Button variant="secondary" size="sm" onClick={loadLogs} disabled={loading}>
            {loading ? 'Refreshing...' : 'Refresh'}
          </Button>
        }
      >
        <div className="mb-4 flex flex-wrap items-center gap-3">
          <input
            type="search"
            value={search}
            onChange={(e) => {
              setPage(1);
              setSearch(e.target.value);
            }}
            placeholder="Search action, email, or summary..."
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-900 sm:w-64"
          />

          <select
            aria-label="Filter by actor role"
            value={actorRole}
            onChange={(e) => {
              setPage(1);
              setActorRole(e.target.value);
            }}
            className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-700"
          >
            <option value="">All Roles</option>
            <option value="admin">Admin</option>
            <option value="examiner">Examiner</option>
            <option value="candidate">Candidate</option>
          </select>
        </div>

        {loading ? (
          <div className="flex justify-center py-10">
            <LoadingSpinner label="Loading audit trail..." />
          </div>
        ) : logs.length === 0 ? (
          <p className="py-6 text-center text-sm text-slate-500">No audit events recorded yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[720px] text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-xs font-semibold uppercase tracking-wider text-slate-500">
                  <th className="py-2.5 pr-4">Timestamp</th>
                  <th className="px-4 py-2.5">Action</th>
                  <th className="px-4 py-2.5">Actor</th>
                  <th className="px-4 py-2.5">Summary</th>
                  <th className="py-2.5 pl-4 text-right">IP</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {logs.map((log) => (
                  <tr key={log._id} className="hover:bg-slate-50/70">
                    <td className="py-3 pr-4 text-xs text-slate-600">
                      {formatTimestamp(log.createdAt)}
                    </td>
                    <td className="px-4 py-3">
                      <Badge tone="neutral">{log.action}</Badge>
                    </td>
                    <td className="px-4 py-3 text-xs">
                      <p className="font-medium text-slate-800">{log.actorEmail || 'system'}</p>
                      <p className="text-slate-500">{log.actorRole}</p>
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-700">{log.summary}</td>
                    <td className="py-3 pl-4 text-right text-xs text-slate-500">
                      {log.ipAddress || '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {(page > 1 || pagination.hasNext) && (
          <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3 text-xs text-slate-600">
            <span>Page {page}</span>
            <div className="flex gap-2">
              <Button
                size="sm"
                variant="secondary"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
              >
                Previous
              </Button>
              <Button
                size="sm"
                variant="secondary"
                disabled={!pagination.hasNext}
                onClick={() => setPage((p) => p + 1)}
              >
                Next
              </Button>
            </div>
          </div>
        )}
      </Card>
    </div>
  );
}
