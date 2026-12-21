'use client';

import { useCallback, useEffect, useState } from 'react';
import { Card } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Alert } from '@/components/common/Alert';
import { LoadingSpinner } from '@/components/common/LoadingSpinner';
import { useAuth } from '@/hooks/useAuth';
import { fetchAdminExams, updateAdminExamStatus } from '@/services/adminService';
import { formatTimestamp } from '@/lib/examHelpers';

const EXAM_STATUS_TONES = {
  draft: 'warning',
  published: 'success',
  archived: 'neutral',
};

export default function AdminExamsPage() {
  const { user, loading: authLoading } = useAuth();
  const [exams, setExams] = useState([]);
  const [pagination, setPagination] = useState({ page: 1, total: 0, hasNext: false });
  const [statusFilter, setStatusFilter] = useState('');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const isAdmin = user?.role === 'admin';

  const loadExams = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const params = { page, limit: 15 };
      if (statusFilter) params.status = statusFilter;
      if (search.trim()) params.q = search.trim();
      const res = await fetchAdminExams(params);
      setExams(res?.data?.exams || []);
      setPagination(res?.pagination || { page: 1, total: 0, hasNext: false });
    } catch (err) {
      setError(err?.message || 'Unable to load exams.');
    } finally {
      setLoading(false);
    }
  }, [page, statusFilter, search]);

  useEffect(() => {
    if (authLoading) return;
    if (!user || !isAdmin) {
      setLoading(false);
      return;
    }
    loadExams();
  }, [authLoading, user, isAdmin, loadExams]);

  async function handleStatusChange(examId, nextStatus) {
    setError('');
    setNotice('');
    try {
      await updateAdminExamStatus(examId, nextStatus);
      setNotice(`Exam status updated to ${nextStatus}.`);
      await loadExams();
    } catch (err) {
      setError(err?.message || 'Unable to change exam status.');
    }
  }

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
        Only administrators can manage platform-wide examinations.
      </Alert>
    );
  }

  return (
    <div className="space-y-6">
      {notice && <Alert tone="success">{notice}</Alert>}
      {error && <Alert tone="error">{error}</Alert>}

      <Card
        title={`Exam Oversight (${pagination.total || exams.length})`}
        subtitle="Inspect all authored examinations across examiners and control publication state"
        action={
          <Button variant="secondary" size="sm" onClick={loadExams} disabled={loading}>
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
            placeholder="Search exam title or subject..."
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-900 sm:w-64"
          />

          <select
            aria-label="Filter by status"
            value={statusFilter}
            onChange={(e) => {
              setPage(1);
              setStatusFilter(e.target.value);
            }}
            className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-700"
          >
            <option value="">All Statuses</option>
            <option value="draft">Draft</option>
            <option value="published">Published</option>
            <option value="archived">Archived</option>
          </select>
        </div>

        {loading ? (
          <div className="flex justify-center py-10">
            <LoadingSpinner label="Loading exams..." />
          </div>
        ) : exams.length === 0 ? (
          <p className="py-6 text-center text-sm text-slate-500">No examinations found.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[780px] text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-xs font-semibold uppercase tracking-wider text-slate-500">
                  <th className="py-2.5 pr-4">Exam</th>
                  <th className="px-4 py-2.5">Author</th>
                  <th className="px-4 py-2.5">Metrics</th>
                  <th className="px-4 py-2.5">Schedule</th>
                  <th className="px-4 py-2.5">Status</th>
                  <th className="py-2.5 pl-4 text-right">Governance</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {exams.map((ex) => (
                  <tr key={ex._id} className="hover:bg-slate-50/70">
                    <td className="py-3 pr-4">
                      <p className="font-semibold text-slate-900">{ex.title}</p>
                      <p className="text-xs text-slate-500">{ex.subject}</p>
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-600">
                      <p className="font-medium text-slate-800">{ex.creator?.name || 'Unknown'}</p>
                      <p>{ex.creator?.email || ''}</p>
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-600">
                      {ex.questionCount} Qs · {ex.totalMarks} marks · {ex.durationMinutes} min ·{' '}
                      {ex.attemptsCount} attempts
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-600">
                      {ex.scheduledStart ? formatTimestamp(ex.scheduledStart) : 'Open immediately'}
                    </td>
                    <td className="px-4 py-3">
                      <Badge tone={EXAM_STATUS_TONES[ex.status] || 'neutral'}>{ex.status}</Badge>
                    </td>
                    <td className="py-3 pl-4 text-right">
                      <div className="flex justify-end gap-1.5">
                        {ex.status !== 'published' && ex.status !== 'archived' && (
                          <Button
                            size="sm"
                            onClick={() => handleStatusChange(ex._id, 'published')}
                          >
                            Publish
                          </Button>
                        )}
                        {ex.status === 'published' && (
                          <Button
                            size="sm"
                            variant="secondary"
                            onClick={() => handleStatusChange(ex._id, 'draft')}
                          >
                            Unpublish
                          </Button>
                        )}
                        {ex.status !== 'archived' && (
                          <Button
                            size="sm"
                            variant="danger"
                            onClick={() => handleStatusChange(ex._id, 'archived')}
                          >
                            Archive
                          </Button>
                        )}
                      </div>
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
