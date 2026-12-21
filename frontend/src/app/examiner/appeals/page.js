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
import { fetchStaffAppeals, reviewAppeal } from '@/services/appealService';
import { APPEAL_STATUS_BADGES, formatTimestamp } from '@/lib/examHelpers';

function AppealResolutionPanel({ appeal, onUpdated }) {
  const [status, setStatus] = useState(
    appeal.status === 'pending' ? 'under_review' : 'approved'
  );
  const [notes, setNotes] = useState('');
  const [adjustedMarks, setAdjustedMarks] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const isResolved = appeal.status === 'approved' || appeal.status === 'rejected';
  if (isResolved) {
    return (
      <div className="mt-3 rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs text-slate-700">
        <p className="font-semibold text-slate-900">
          Resolved as {appeal.status} by {appeal.reviewedBy?.name || 'Staff'} •{' '}
          {formatTimestamp(appeal.reviewedAt)}
        </p>
        <p className="mt-1">{appeal.resolutionNotes}</p>
        {appeal.adjustedMarks !== null && appeal.adjustedMarks !== undefined && (
          <p className="mt-1 font-medium text-emerald-700">
            Adjusted Marks: {appeal.adjustedMarks}
          </p>
        )}
      </div>
    );
  }

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    const payload = { status, resolutionNotes: notes.trim() };
    if (status === 'approved' && adjustedMarks.trim() !== '') {
      const parsed = Number(adjustedMarks);
      if (!Number.isFinite(parsed)) {
        setError('Adjusted marks must be a valid number.');
        return;
      }
      payload.adjustedMarks = parsed;
    }

    setSubmitting(true);
    try {
      await reviewAppeal(appeal.id, payload);
      setNotes('');
      setAdjustedMarks('');
      await onUpdated();
    } catch (err) {
      setError(err?.message || 'Unable to update appeal.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="mt-4 space-y-3 rounded-lg border border-slate-200 bg-slate-50 p-4">
      <p className="text-xs font-semibold uppercase tracking-wide text-slate-600">
        Update / Resolve Appeal
      </p>
      {error && <Alert tone="error">{error}</Alert>}
      <div className="grid gap-3 sm:grid-cols-3">
        <div>
          <label htmlFor={`status-${appeal.id}`} className="block text-xs font-medium text-slate-700">
            Decision / Status
          </label>
          <select
            id={`status-${appeal.id}`}
            value={status}
            onChange={(e) => setStatus(e.target.value)}
            className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20"
          >
            {appeal.status === 'pending' && <option value="under_review">Mark Under Review</option>}
            <option value="approved">Approve Appeal</option>
            <option value="rejected">Reject Appeal</option>
          </select>
        </div>

        {status === 'approved' && (
          <div>
            <label htmlFor={`adj-${appeal.id}`} className="block text-xs font-medium text-slate-700">
              {appeal.answer
                ? 'New Answer Marks (Optional)'
                : `New Total Marks (0–${appeal.scoreDetails?.totalMarks ?? 0})`}
            </label>
            <input
              id={`adj-${appeal.id}`}
              type="number"
              step="0.01"
              value={adjustedMarks}
              onChange={(e) => setAdjustedMarks(e.target.value)}
              placeholder="Leave blank if unchanged"
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20"
            />
          </div>
        )}

        <div className={status === 'approved' ? 'sm:col-span-3' : 'sm:col-span-2'}>
          <label htmlFor={`notes-${appeal.id}`} className="block text-xs font-medium text-slate-700">
            Resolution Notes {status !== 'under_review' ? '(Required)' : '(Optional)'}
          </label>
          <textarea
            id={`notes-${appeal.id}`}
            rows={2}
            maxLength={2000}
            required={status !== 'under_review'}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Record review explanation and decision rationale..."
            className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20"
          />
        </div>
      </div>

      <Button type="submit" size="sm" disabled={submitting}>
        {submitting ? 'Saving...' : 'Update Appeal'}
      </Button>
    </form>
  );
}

export default function ExaminerAppealsPage() {
  const { user, loading: authLoading } = useAuth();
  const [appeals, setAppeals] = useState([]);
  const [stats, setStats] = useState({ total: 0, pending: 0, under_review: 0, approved: 0, rejected: 0 });
  const [statusFilter, setStatusFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const isStaff = user?.role === 'examiner' || user?.role === 'admin';

  const loadAppeals = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const params = statusFilter ? { status: statusFilter } : {};
      const res = await fetchStaffAppeals(params);
      setAppeals(res?.data?.appeals || []);
      setStats(
        res?.data?.stats || { total: 0, pending: 0, under_review: 0, approved: 0, rejected: 0 }
      );
    } catch (err) {
      setError(err?.message || 'Unable to load appeals.');
    } finally {
      setLoading(false);
    }
  }, [statusFilter]);

  useEffect(() => {
    if (authLoading) return;
    if (!user || !isStaff) {
      setLoading(false);
      return;
    }
    loadAppeals();
  }, [authLoading, user, isStaff, loadAppeals]);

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
        Only examiner and admin accounts can review and resolve appeals.
      </Alert>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-slate-900">Appeals Queue</h2>
          <p className="text-sm text-slate-500">
            Review candidate score appeals, adjust marks when justified, and record resolution history.
          </p>
        </div>
        <Button variant="secondary" size="sm" disabled={loading} onClick={loadAppeals}>
          {loading ? 'Refreshing...' : 'Refresh'}
        </Button>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
        {[
          { label: 'Total', value: stats.total, color: 'text-slate-900' },
          { label: 'Pending', value: stats.pending, color: 'text-amber-700' },
          { label: 'Under Review', value: stats.under_review, color: 'text-blue-700' },
          { label: 'Approved', value: stats.approved, color: 'text-emerald-700' },
          { label: 'Rejected', value: stats.rejected, color: 'text-rose-700' },
        ].map((item) => (
          <Card key={item.label}>
            <p className="text-xs font-medium uppercase tracking-wide text-slate-500">{item.label}</p>
            <p className={`mt-1 text-2xl font-bold ${item.color}`}>{item.value}</p>
          </Card>
        ))}
      </div>

      <div className="flex flex-wrap gap-2">
        {[
          { key: '', label: 'All Appeals' },
          { key: 'pending', label: 'Pending' },
          { key: 'under_review', label: 'Under Review' },
          { key: 'approved', label: 'Approved' },
          { key: 'rejected', label: 'Rejected' },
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

      {error && <Alert tone="error">{error}</Alert>}

      {loading ? (
        <div className="flex justify-center rounded-xl border border-slate-200 bg-white py-12">
          <LoadingSpinner label="Loading appeals..." />
        </div>
      ) : appeals.length === 0 ? (
        <EmptyState
          title="No appeals found"
          description="Appeals submitted by candidates for published results will appear here."
        />
      ) : (
        <div className="space-y-4">
          {appeals.map((appeal) => {
            const meta = APPEAL_STATUS_BADGES[appeal.status] || APPEAL_STATUS_BADGES.pending;
            return (
              <Card
                key={appeal.id}
                title={appeal.examDetails?.title || 'Examination Appeal'}
                subtitle={`${appeal.candidateDetails?.name || 'Candidate'} (${appeal.candidateDetails?.email || ''}) • Submitted ${formatTimestamp(appeal.createdAt)}`}
                action={<Badge tone={meta.tone}>{meta.label}</Badge>}
              >
                <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-xs text-slate-600">
                  <span>
                    Current Score:{' '}
                    <strong className="text-slate-900">
                      {appeal.scoreDetails?.obtainedMarks ?? 0} / {appeal.scoreDetails?.totalMarks ?? 0} ({appeal.scoreDetails?.percentage ?? 0}%)
                    </strong>
                  </span>
                  <Link
                    href={`/examiner/reviews/${appeal.attempt}`}
                    className="font-medium text-brand-700 hover:underline"
                  >
                    Open Attempt Breakdown →
                  </Link>
                </div>

                <div className="mt-3 rounded-lg border border-slate-200 bg-white p-3">
                  <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                    Candidate Reason
                  </p>
                  <p className="mt-1 whitespace-pre-wrap text-sm text-slate-800">{appeal.reason}</p>
                </div>

                <AppealResolutionPanel appeal={appeal} onUpdated={loadAppeals} />

                {appeal.statusHistory?.length > 0 && (
                  <div className="mt-3 border-t border-slate-200 pt-3">
                    <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">
                      Status History
                    </p>
                    <ul className="mt-1.5 space-y-1 text-xs text-slate-600">
                      {appeal.statusHistory.map((h, idx) => (
                        <li key={idx}>
                          <span className="font-medium capitalize text-slate-800">
                            {h.status.replace('_', ' ')}
                          </span>{' '}
                          • {formatTimestamp(h.changedAt)}
                          {h.changedBy?.name ? ` • ${h.changedBy.name}` : ''}
                          {h.note ? ` — ${h.note}` : ''}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
