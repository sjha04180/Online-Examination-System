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
import { fetchMyAppeals } from '@/services/appealService';
import { APPEAL_STATUS_BADGES, formatTimestamp } from '@/lib/examHelpers';

export default function CandidateAppealsPage() {
  const { user, loading: authLoading } = useAuth();
  const [appeals, setAppeals] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const isCandidate = user?.role === 'candidate';

  const loadAppeals = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await fetchMyAppeals();
      setAppeals(res?.data?.appeals || []);
    } catch (err) {
      setError(err?.message || 'Unable to load your appeals.');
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
    loadAppeals();
  }, [authLoading, user, isCandidate, loadAppeals]);

  if (authLoading) {
    return (
      <div className="flex justify-center py-12">
        <LoadingSpinner label="Checking your session..." />
      </div>
    );
  }

  if (!user || !isCandidate) {
    return (
      <Alert tone="warning" title="Candidate account required">
        Please sign in with your candidate account to view your appeals.
      </Alert>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-slate-900">My Appeals</h2>
          <p className="text-sm text-slate-500">
            Track the status and examiner resolution notes for appeals you have submitted.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Link
            href="/candidate/results"
            className="inline-flex items-center justify-center rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            View My Results
          </Link>
          <Button variant="secondary" size="sm" disabled={loading} onClick={loadAppeals}>
            {loading ? 'Refreshing...' : 'Refresh'}
          </Button>
        </div>
      </div>

      {error && <Alert tone="error">{error}</Alert>}

      {loading ? (
        <div className="flex justify-center rounded-xl border border-slate-200 bg-white py-12">
          <LoadingSpinner label="Loading your appeals..." />
        </div>
      ) : appeals.length === 0 ? (
        <EmptyState
          title="No appeals submitted"
          description="You can submit an appeal from any published result breakdown page."
          action={
            <Link
              href="/candidate/results"
              className="inline-flex items-center justify-center rounded-lg bg-brand-600 px-4 py-2 text-sm font-medium text-white hover:bg-brand-700"
            >
              Go to My Results
            </Link>
          }
        />
      ) : (
        <div className="space-y-4">
          {appeals.map((appeal) => {
            const meta = APPEAL_STATUS_BADGES[appeal.status] || APPEAL_STATUS_BADGES.pending;
            return (
              <Card
                key={appeal.id}
                title={appeal.examDetails?.title || 'Examination Appeal'}
                subtitle={`Submitted ${formatTimestamp(appeal.createdAt)}`}
                action={<Badge tone={meta.tone}>{meta.label}</Badge>}
              >
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
                  <span>
                    Score:{' '}
                    <strong className="text-slate-900">
                      {appeal.scoreDetails?.obtainedMarks ?? 0} / {appeal.scoreDetails?.totalMarks ?? 0} ({appeal.scoreDetails?.percentage ?? 0}%)
                    </strong>
                  </span>
                  <Link
                    href={`/candidate/results/${appeal.attempt}`}
                    className="font-medium text-brand-700 hover:underline"
                  >
                    Open Result Breakdown →
                  </Link>
                </div>

                <div className="mt-3 rounded-lg border border-slate-200 bg-slate-50 p-3 text-sm">
                  <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                    Your Reason
                  </p>
                  <p className="mt-1 whitespace-pre-wrap text-slate-800">{appeal.reason}</p>
                </div>

                {appeal.resolutionNotes && (
                  <div className="mt-3 rounded-lg border border-blue-100 bg-blue-50 p-3 text-xs text-blue-900">
                    <p className="font-semibold">
                      Resolution Notes {appeal.reviewedAt ? `• ${formatTimestamp(appeal.reviewedAt)}` : ''}
                    </p>
                    <p className="mt-1 whitespace-pre-wrap">{appeal.resolutionNotes}</p>
                    {appeal.adjustedMarks !== null && appeal.adjustedMarks !== undefined && (
                      <p className="mt-1 font-semibold">Adjusted Marks: {appeal.adjustedMarks}</p>
                    )}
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
