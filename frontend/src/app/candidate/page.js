'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Card } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Alert } from '@/components/common/Alert';
import { EmptyState } from '@/components/common/EmptyState';
import { LoadingSpinner } from '@/components/common/LoadingSpinner';
import { ExamCard } from '@/components/candidate/ExamCard';
import { ExamInstructionsModal } from '@/components/candidate/ExamInstructionsModal';
import { useAuth } from '@/hooks/useAuth';
import {
  fetchEligibleExams,
  fetchEligibleExamDetails,
  fetchMyAttempts,
  startOrResumeExamAttempt,
} from '@/services/attemptService';
import {
  ATTEMPT_STATUS_BADGES,
  formatDuration,
  formatTimestamp,
} from '@/lib/examHelpers';

const FILTER_OPTIONS = [
  { key: 'all', label: 'All Exams' },
  { key: 'available', label: 'Available' },
  { key: 'in_progress', label: 'In Progress' },
  { key: 'upcoming', label: 'Upcoming' },
  { key: 'completed', label: 'Completed' },
];

export default function CandidateDashboardPage() {
  const router = useRouter();
  const { user, loading: authLoading } = useAuth();

  const [exams, setExams] = useState([]);
  const [attempts, setAttempts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [actionError, setActionError] = useState('');
  const [activeFilter, setActiveFilter] = useState('all');
  const [startingExamId, setStartingExamId] = useState(null);

  const [modalOpen, setModalOpen] = useState(false);
  const [modalExam, setModalExam] = useState(null);
  const [modalLoading, setModalLoading] = useState(false);
  const [modalError, setModalError] = useState('');

  const isCandidate = user?.role === 'candidate';

  const loadData = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [examsRes, attemptsRes] = await Promise.all([
        fetchEligibleExams(),
        fetchMyAttempts(),
      ]);
      setExams(examsRes?.data?.exams || []);
      setAttempts(attemptsRes?.data?.attempts || []);
    } catch (err) {
      setError(err?.message || 'Unable to load your exams right now.');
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
    loadData();
  }, [authLoading, user, isCandidate, loadData]);

  const handleViewInstructions = useCallback(async (exam) => {
    setModalOpen(true);
    setModalExam(exam);
    setModalError('');
    setModalLoading(true);
    try {
      const res = await fetchEligibleExamDetails(exam.id);
      if (res?.data?.exam) {
        setModalExam({
          ...res.data.exam,
          latestAttempt: res.data.latestAttempt || null,
        });
      }
    } catch (err) {
      setModalError(err?.message || 'Failed to load full exam instructions.');
    } finally {
      setModalLoading(false);
    }
  }, []);

  const handleCloseModal = useCallback(() => {
    if (startingExamId) return;
    setModalOpen(false);
  }, [startingExamId]);

  const handleStartExam = useCallback(
    async (examId) => {
      setActionError('');
      setModalError('');
      setStartingExamId(examId);
      try {
        const res = await startOrResumeExamAttempt(examId);
        const attemptId = res?.data?.attempt?.id;
        if (!attemptId) {
          throw new Error('Server did not return an attempt identifier.');
        }
        router.push(`/candidate/attempts/${attemptId}`);
      } catch (err) {
        const msg = err?.message || 'Unable to start this exam.';
        if (modalOpen) setModalError(msg);
        else setActionError(msg);
        await loadData();
      } finally {
        setStartingExamId(null);
      }
    },
    [router, modalOpen, loadData]
  );

  const stats = useMemo(() => {
    const inProgress = exams.filter((e) => e.canResume).length;
    const available = exams.filter((e) => e.canStart).length;
    const completed = exams.filter((e) => e.actionState === 'completed').length;
    return {
      total: exams.length,
      available,
      inProgress,
      completed,
    };
  }, [exams]);

  const filteredExams = useMemo(() => {
    if (activeFilter === 'all') return exams;
    if (activeFilter === 'available') return exams.filter((e) => e.canStart);
    if (activeFilter === 'in_progress') return exams.filter((e) => e.canResume);
    if (activeFilter === 'upcoming') {
      return exams.filter((e) => !e.latestAttempt && e.availability === 'upcoming');
    }
    if (activeFilter === 'completed') {
      return exams.filter((e) => e.actionState === 'completed');
    }
    return exams;
  }, [exams, activeFilter]);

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
          Please sign in with your candidate account to view assigned exams and active attempts.
        </p>
        <div className="mt-4">
          <Link
            href="/login"
            className="inline-flex items-center justify-center rounded-lg bg-brand-600 px-4 py-2 text-sm font-medium text-white shadow-sm hover:bg-brand-700"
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
        You are currently signed in as <strong>{user.role}</strong>. Candidate exams and attempts can only be accessed with a candidate account.
      </Alert>
    );
  }

  return (
    <div className="space-y-6">
      {/* Stats Row */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <p className="text-xs font-medium uppercase tracking-wide text-slate-500">
            Assigned Exams
          </p>
          <p className="mt-1 text-2xl font-bold text-slate-900">{stats.total}</p>
        </Card>
        <Card>
          <p className="text-xs font-medium uppercase tracking-wide text-emerald-700">
            Ready to Start
          </p>
          <p className="mt-1 text-2xl font-bold text-emerald-700">{stats.available}</p>
        </Card>
        <Card>
          <p className="text-xs font-medium uppercase tracking-wide text-amber-700">
            In Progress
          </p>
          <p className="mt-1 text-2xl font-bold text-amber-700">{stats.inProgress}</p>
        </Card>
        <Card>
          <p className="text-xs font-medium uppercase tracking-wide text-slate-500">
            Completed
          </p>
          <p className="mt-1 text-2xl font-bold text-slate-900">{stats.completed}</p>
        </Card>
      </div>

      {/* Feedback Alerts */}
      {error && (
        <Alert tone="error" title="Could not load exams">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span>{error}</span>
            <Button size="sm" variant="secondary" onClick={loadData}>
              Retry
            </Button>
          </div>
        </Alert>
      )}
      {actionError && (
        <Alert tone="error" title="Action unavailable">
          {actionError}
        </Alert>
      )}

      {/* Assigned Exams Section */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold text-slate-900">Your Examinations</h2>
            <p className="text-sm text-slate-500">
              Published exams assigned to {user.name || user.email}.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Link
              href="/candidate/results"
              className="inline-flex items-center justify-center rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              View Results
            </Link>
            <Link
              href="/candidate/appeals"
              className="inline-flex items-center justify-center rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              My Appeals
            </Link>
            <Button variant="secondary" size="sm" disabled={loading} onClick={loadData}>
              {loading ? 'Refreshing...' : 'Refresh'}
            </Button>
          </div>
        </div>

        <div className="flex flex-wrap gap-2" role="group" aria-label="Filter exams">
          {FILTER_OPTIONS.map((opt) => {
            const active = activeFilter === opt.key;
            return (
              <button
                key={opt.key}
                type="button"
                aria-pressed={active}
                onClick={() => setActiveFilter(opt.key)}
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

        {loading ? (
          <div className="flex justify-center rounded-xl border border-slate-200 bg-white py-12">
            <LoadingSpinner label="Loading assigned exams..." />
          </div>
        ) : filteredExams.length === 0 ? (
          <EmptyState
            title={
              exams.length === 0
                ? 'No exams assigned yet'
                : 'No exams match this filter'
            }
            description={
              exams.length === 0
                ? 'When an examiner publishes an exam and assigns it to you, it will appear here.'
                : 'Try switching to another filter to view all your exams.'
            }
            action={
              exams.length > 0 ? (
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => setActiveFilter('all')}
                >
                  Show All Exams
                </Button>
              ) : null
            }
          />
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            {filteredExams.map((exam) => (
              <ExamCard
                key={exam.id}
                exam={exam}
                startingId={startingExamId}
                onViewInstructions={handleViewInstructions}
                onStartExam={handleStartExam}
              />
            ))}
          </div>
        )}
      </section>

      {/* Attempt History */}
      {!loading && attempts.length > 0 && (
        <Card
          title="Attempt History"
          subtitle="Track your active and submitted examination attempts."
        >
          <div className="overflow-x-auto">
            <table className="w-full min-w-[600px] text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-xs font-semibold uppercase tracking-wider text-slate-500">
                  <th className="py-2.5 pr-4">Exam</th>
                  <th className="px-4 py-2.5">Status</th>
                  <th className="px-4 py-2.5">Started</th>
                  <th className="px-4 py-2.5">Submitted</th>
                  <th className="py-2.5 pl-4 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {attempts.map((attempt) => {
                  const statusMeta =
                    ATTEMPT_STATUS_BADGES[attempt.status] || ATTEMPT_STATUS_BADGES.submitted;
                  const isActive = attempt.status === 'in_progress';
                  return (
                    <tr key={attempt.id} className="hover:bg-slate-50/70">
                      <td className="py-3 pr-4">
                        <p className="font-medium text-slate-900">
                          {attempt.examDetails?.title || 'Examination'}
                        </p>
                        <p className="text-xs text-slate-500">
                          {attempt.examDetails?.subject || 'General'}
                          {attempt.examDetails?.durationMinutes
                            ? ` • ${formatDuration(attempt.examDetails.durationMinutes)}`
                            : ''}
                        </p>
                      </td>
                      <td className="px-4 py-3">
                        <Badge tone={statusMeta.tone}>{statusMeta.label}</Badge>
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-600">
                        {formatTimestamp(attempt.startedAt)}
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-600">
                        {attempt.submittedAt ? formatTimestamp(attempt.submittedAt) : '—'}
                      </td>
                      <td className="py-3 pl-4 text-right">
                        <Link
                          href={`/candidate/attempts/${attempt.id}`}
                          className={`inline-flex items-center justify-center rounded-lg px-3 py-1.5 text-xs font-medium ${
                            isActive
                              ? 'bg-amber-600 text-white hover:bg-amber-700'
                              : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                          }`}
                        >
                          {isActive ? 'Resume' : 'View'}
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

      <ExamInstructionsModal
        open={modalOpen}
        exam={modalExam}
        loading={modalLoading}
        error={modalError}
        starting={Boolean(modalExam && startingExamId === modalExam.id)}
        onClose={handleCloseModal}
        onStart={handleStartExam}
      />
    </div>
  );
}
