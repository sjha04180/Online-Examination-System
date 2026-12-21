'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { Alert } from '@/components/common/Alert';
import { LoadingSpinner } from '@/components/common/LoadingSpinner';
import { ThemeToggle } from '@/components/common/ThemeToggle';
import { ExamTimer } from '@/components/candidate/ExamTimer';
import { SaveStatusIndicator } from '@/components/candidate/SaveStatusIndicator';
import { QuestionRenderer } from '@/components/candidate/QuestionRenderer';
import { QuestionPalette } from '@/components/candidate/QuestionPalette';
import { SubmitConfirmModal } from '@/components/candidate/SubmitConfirmModal';
import { SubmissionSummary } from '@/components/candidate/SubmissionSummary';
import { useAuth } from '@/hooks/useAuth';
import { useExamTimer } from '@/hooks/useExamTimer';
import { useAnswerAutosave } from '@/hooks/useAnswerAutosave';
import {
  fetchAttemptById,
  submitExamAttempt,
  getApiErrorCode,
} from '@/services/attemptService';
import {
  clearReviewFlags,
  hasAnswerValue,
  loadReviewFlags,
  saveReviewFlags,
} from '@/lib/examHelpers';

export default function ExamAttemptPage() {
  const params = useParams();
  const attemptId = typeof params?.attemptId === 'string' ? params.attemptId : '';
  const { user, loading: authLoading } = useAuth();

  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [loadStatus, setLoadStatus] = useState(0);

  const [attempt, setAttempt] = useState(null);
  const [exam, setExam] = useState(null);
  const [questions, setQuestions] = useState([]);
  const [summary, setSummary] = useState({ totalQuestions: 0, answeredCount: 0, unansweredCount: 0 });
  const [answersMap, setAnswersMap] = useState({});
  const [reviewFlags, setReviewFlags] = useState(() => new Set());
  const [currentIndex, setCurrentIndex] = useState(0);
  const [paletteOpenMobile, setPaletteOpenMobile] = useState(false);

  const [autoSubmitted, setAutoSubmitted] = useState(false);
  const [lockNotice, setLockNotice] = useState('');
  const [sessionExpired, setSessionExpired] = useState(false);

  const [submitModalOpen, setSubmitModalOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');

  const [instructionsOpen, setInstructionsOpen] = useState(false);
  const autoSubmitTriggeredRef = useRef(false);
  const submittingRef = useRef(false);

  const isActive = attempt?.status === 'in_progress' && !sessionExpired;

  const finalizeFromServer = useCallback(
    (payload, { wasAuto = false } = {}) => {
      if (!payload) return;
      setAttempt(payload.attempt);
      if (payload.exam) setExam(payload.exam);
      if (payload.summary) setSummary(payload.summary);
      setAutoSubmitted(Boolean(wasAuto || payload.autoSubmitted || payload.attempt?.status === 'auto_submitted'));
      setSubmitModalOpen(false);
      setSubmitError('');
      clearReviewFlags(attemptId);
    },
    [attemptId]
  );

  const handleServerClockSync = useCallback((syncData) => {
    if (!syncData?.serverTime) return;
    setAttempt((prev) =>
      prev
        ? {
            ...prev,
            serverTime: syncData.serverTime,
            expiresAt: syncData.expiresAt ?? prev.expiresAt,
            remainingMs: syncData.remainingMs ?? prev.remainingMs,
            remainingSeconds: syncData.remainingSeconds ?? prev.remainingSeconds,
          }
        : prev
    );
  }, []);

  const handleAttemptLocked = useCallback(
    async (code, message) => {
      setLockNotice(message || 'This attempt is no longer accepting edits.');
      try {
        const res = await fetchAttemptById(attemptId);
        if (res?.data) {
          finalizeFromServer(res.data, { wasAuto: code === 'ATTEMPT_EXPIRED' });
        }
      } catch {
        setAttempt((prev) =>
          prev
            ? {
                ...prev,
                status: code === 'ATTEMPT_EXPIRED' ? 'auto_submitted' : 'submitted',
              }
            : prev
        );
      }
    },
    [attemptId, finalizeFromServer]
  );

  const handleAuthError = useCallback(() => {
    setSessionExpired(true);
  }, []);

  const autosave = useAnswerAutosave({
    attemptId,
    enabled: isActive,
    onServerSync: handleServerClockSync,
    onAttemptLocked: handleAttemptLocked,
    onAuthError: handleAuthError,
  });

  const performSubmit = useCallback(
    async ({ triggeredByTimer = false } = {}) => {
      if (submittingRef.current || submitting || !attemptId) return;
      submittingRef.current = true;
      setSubmitting(true);
      setSubmitError('');

      try {
        // Always flush pending edits before asking the server to lock the attempt.
        const flushResult = await autosave.flushAll();
        if (flushResult.locked) {
          const lockCode = flushResult.lockCode || 'ATTEMPT_NOT_EDITABLE';
          const lockMessage =
            lockCode === 'ATTEMPT_EXPIRED'
              ? 'Time expired while saving your latest answers.'
              : 'This attempt was already submitted and can no longer be edited.';
          await handleAttemptLocked(lockCode, lockMessage);
          return;
        }
        if (!flushResult.ok && !triggeredByTimer) {
          setSubmitError(
            `${flushResult.failedCount} answer${flushResult.failedCount === 1 ? '' : 's'} could not be saved due to a network error. Please check your connection and retry before submitting.`
          );
          return;
        }

        const res = await submitExamAttempt(attemptId);
        if (res?.data) {
          finalizeFromServer(res.data, { wasAuto: triggeredByTimer });
        }
      } catch (err) {
        const code = getApiErrorCode(err);
        if (err?.status === 401) {
          setSessionExpired(true);
          setSubmitError('Your session expired. Please sign in again to finish submitting.');
        } else if (code === 'ATTEMPT_EXPIRED' || code === 'ATTEMPT_NOT_EDITABLE') {
          await handleAttemptLocked(code, err.message);
        } else {
          setSubmitError(err?.message || 'Unable to submit your exam right now. Please try again.');
        }
      } finally {
        submittingRef.current = false;
        setSubmitting(false);
      }
    },
    [submitting, attemptId, autosave, finalizeFromServer, handleAttemptLocked]
  );

  const handleTimerExpire = useCallback(() => {
    if (autoSubmitTriggeredRef.current || !isActive) return;
    autoSubmitTriggeredRef.current = true;
    setLockNotice('Time has expired. Finalizing and submitting your exam...');
    performSubmit({ triggeredByTimer: true });
  }, [isActive, performSubmit]);

  const timer = useExamTimer({
    expiresAt: attempt?.expiresAt,
    serverTime: attempt?.serverTime,
    remainingMs: attempt?.remainingMs,
    active: isActive,
    onExpire: handleTimerExpire,
  });

  const loadAttempt = useCallback(async () => {
    if (!attemptId) return;
    setLoading(true);
    setLoadError('');
    setLoadStatus(0);

    try {
      const res = await fetchAttemptById(attemptId);
      const data = res?.data;
      if (!data?.attempt) {
        throw new Error('Attempt data could not be loaded.');
      }

      setAttempt(data.attempt);
      setExam(data.exam || null);
      setQuestions(data.questions || []);
      setSummary(
        data.summary || {
          totalQuestions: (data.questions || []).length,
          answeredCount: 0,
          unansweredCount: (data.questions || []).length,
        }
      );
      setAutoSubmitted(Boolean(data.autoSubmitted || data.attempt.status === 'auto_submitted'));

      if (data.attempt.status === 'in_progress') {
        const nextAnswers = {};
        for (const ans of data.answers || []) {
          nextAnswers[ans.question] = {
            selectedOptionIndexes: ans.selectedOptionIndexes || [],
            textResponse: ans.textResponse || '',
          };
        }
        setAnswersMap(nextAnswers);
        autosave.seedSavedAnswers(data.answers || []);
        setReviewFlags(loadReviewFlags(attemptId));
      } else {
        clearReviewFlags(attemptId);
      }
    } catch (err) {
      setLoadStatus(err?.status || 0);
      setLoadError(err?.message || 'Unable to load this exam attempt.');
    } finally {
      setLoading(false);
    }
  }, [attemptId, autosave.seedSavedAnswers]);

  useEffect(() => {
    if (authLoading) return;
    if (!user || user.role !== 'candidate') {
      setLoading(false);
      return;
    }
    loadAttempt();
  }, [authLoading, user, loadAttempt]);

  const currentQuestion = questions[currentIndex] || null;

  const handleChangeAnswer = useCallback(
    (nextValue) => {
      if (!currentQuestion || !isActive) return;
      const qId = currentQuestion.question;
      setAnswersMap((prev) => ({ ...prev, [qId]: nextValue }));
      autosave.scheduleSave(qId, nextValue, { questionType: currentQuestion.type });
    },
    [currentQuestion, isActive, autosave]
  );

  const handleClearAnswer = useCallback(() => {
    if (!currentQuestion || !isActive) return;
    const empty = { selectedOptionIndexes: [], textResponse: '' };
    const qId = currentQuestion.question;
    setAnswersMap((prev) => ({ ...prev, [qId]: empty }));
    autosave.scheduleSave(qId, empty, {
      questionType: currentQuestion.type,
      immediate: true,
    });
  }, [currentQuestion, isActive, autosave]);

  const handleToggleReview = useCallback(() => {
    if (!currentQuestion || !isActive) return;
    const qId = currentQuestion.question;
    setReviewFlags((prev) => {
      const next = new Set(prev);
      if (next.has(qId)) next.delete(qId);
      else next.add(qId);
      saveReviewFlags(attemptId, next);
      return next;
    });
  }, [currentQuestion, isActive, attemptId]);

  const handleRetryCurrentQuestion = useCallback(() => {
    if (!currentQuestion || !isActive) return;
    const qId = currentQuestion.question;
    const currentValue = answersMap[qId] || {
      selectedOptionIndexes: [],
      textResponse: '',
    };
    autosave.scheduleSave(qId, currentValue, {
      questionType: currentQuestion.type,
      immediate: true,
    });
  }, [currentQuestion, isActive, answersMap, autosave]);

  // Keyboard navigation: Alt+ArrowLeft / Alt+ArrowRight moves between questions safely
  // without interfering with typing inside text inputs or textareas.
  useEffect(() => {
    if (!isActive || submitModalOpen || instructionsOpen) return undefined;
    const handleKeyDown = (event) => {
      if (!event.altKey) return;
      if (event.key === 'ArrowRight' && currentIndex < questions.length - 1) {
        event.preventDefault();
        setCurrentIndex((i) => Math.min(questions.length - 1, i + 1));
      } else if (event.key === 'ArrowLeft' && currentIndex > 0) {
        event.preventDefault();
        setCurrentIndex((i) => Math.max(0, i - 1));
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isActive, submitModalOpen, instructionsOpen, currentIndex, questions.length]);

  const liveCounts = useMemo(() => {
    const total = questions.length;
    const answered = questions.filter((q) => hasAnswerValue(answersMap[q.question])).length;
    const marked = questions.filter((q) => reviewFlags.has(q.question)).length;
    return {
      total,
      answered,
      unanswered: Math.max(0, total - answered),
      marked,
    };
  }, [questions, answersMap, reviewFlags]);

  // Auth / Loading / Error states
  if (authLoading || loading) {
    return (
      <div className="flex min-h-screen items-center justify-center px-4">
        <LoadingSpinner label="Loading your exam session..." />
      </div>
    );
  }

  if (!user) {
    return (
      <div className="mx-auto max-w-lg px-4 py-16">
        <Alert tone="warning" title="Sign in required">
          Please sign in with your candidate account to resume your exam attempt.
        </Alert>
        <div className="mt-4">
          <Link
            href="/login"
            className="inline-flex items-center justify-center rounded-lg bg-brand-600 px-4 py-2 text-sm font-medium text-white hover:bg-brand-700"
          >
            Sign In
          </Link>
        </div>
      </div>
    );
  }

  if (user.role !== 'candidate') {
    return (
      <div className="mx-auto max-w-lg px-4 py-16">
        <Alert tone="error" title="Access restricted">
          Only candidate accounts can access examination attempts.
        </Alert>
        <div className="mt-4">
          <Link href="/dashboard" className="text-sm font-medium text-brand-700 hover:underline">
            ← Return to Dashboard
          </Link>
        </div>
      </div>
    );
  }

  if (loadError) {
    return (
      <div className="mx-auto max-w-lg px-4 py-16 space-y-4">
        <Alert tone="error" title={loadStatus === 403 ? 'Access denied' : 'Could not open attempt'}>
          {loadError}
        </Alert>
        <div className="flex flex-wrap gap-3">
          {loadStatus !== 403 && loadStatus !== 404 && (
            <Button variant="secondary" onClick={loadAttempt}>
              Retry
            </Button>
          )}
          <Link
            href="/candidate"
            className="inline-flex items-center justify-center rounded-lg bg-brand-600 px-4 py-2 text-sm font-medium text-white hover:bg-brand-700"
          >
            Back to Candidate Portal
          </Link>
        </div>
      </div>
    );
  }

  if (!attempt) {
    return null;
  }

  // Locked / submitted view
  if (attempt.status !== 'in_progress') {
    return (
      <SubmissionSummary
        exam={exam}
        attempt={attempt}
        summary={summary}
        autoSubmitted={autoSubmitted}
      />
    );
  }

  const editingLocked = timer.isExpired || submitting || sessionExpired;

  return (
    <div className="flex min-h-screen flex-col bg-slate-50">
      {/* Sticky Exam Header */}
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="truncate text-base font-bold text-slate-900 sm:text-lg">
                {exam?.title || 'Examination'}
              </h1>
              {exam?.subject && <Badge tone="info">{exam.subject}</Badge>}
            </div>
            <div className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500">
              <span>
                {liveCounts.answered} / {liveCounts.total} answered
              </span>
              {exam?.totalMarks !== undefined && <span>{exam.totalMarks} total marks</span>}
              <button
                type="button"
                onClick={() => setInstructionsOpen((v) => !v)}
                className="font-medium text-brand-700 hover:underline"
              >
                {instructionsOpen ? 'Hide Instructions' : 'View Instructions'}
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 sm:gap-3">
            <ThemeToggle compact />
            <SaveStatusIndicator
              summary={autosave.summary}
              isOffline={autosave.isOffline}
              onRetry={autosave.retryFailed}
            />
            <ExamTimer
              formattedTime={timer.formattedTime}
              isLowTime={timer.isLowTime}
              isCriticalTime={timer.isCriticalTime}
              isExpired={timer.isExpired}
            />
            <Button
              variant="danger"
              size="sm"
              disabled={submitting || sessionExpired}
              onClick={() => {
                setSubmitError('');
                setSubmitModalOpen(true);
              }}
            >
              Submit Exam
            </Button>
          </div>
        </div>

        {instructionsOpen && (
          <div className="border-t border-slate-200 bg-slate-50 px-4 py-3 text-xs text-slate-700 sm:px-6">
            <div className="mx-auto max-w-7xl space-y-1">
              {exam?.description && <p className="font-medium text-slate-900">{exam.description}</p>}
              <p>
                Answers save automatically as you work. Use Previous / Next (or{' '}
                <kbd className="rounded border border-slate-300 bg-white px-1">Alt</kbd>+
                <kbd className="rounded border border-slate-300 bg-white px-1">←</kbd>/
                <kbd className="rounded border border-slate-300 bg-white px-1">→</kbd>) or the question palette to navigate. The timer is enforced by the server.
              </p>
            </div>
          </div>
        )}
      </header>

      {/* Banners */}
      <div className="mx-auto w-full max-w-7xl space-y-3 px-4 pt-4 sm:px-6">
        {sessionExpired && (
          <Alert tone="error" title="Session expired">
            Your authentication session expired. Please keep this tab open if possible, sign in again in a new tab, and return to save your latest changes.{' '}
            <Link href="/login" target="_blank" className="font-semibold underline">
              Open Sign In
            </Link>
          </Alert>
        )}

        {lockNotice && (
          <Alert tone="warning" title="Attempt update">
            {lockNotice}
          </Alert>
        )}

        {!submitModalOpen && submitError && (
          <Alert tone="error" title="Submission error">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span>{submitError}</span>
              <Button
                size="sm"
                variant="danger"
                disabled={submitting || sessionExpired}
                onClick={() => performSubmit({ triggeredByTimer: timer.isExpired })}
              >
                {submitting ? 'Retrying...' : 'Retry Submit'}
              </Button>
            </div>
          </Alert>
        )}

        {timer.isCriticalTime && (
          <Alert tone="error" title="Less than 1 minute remaining">
            Please finish up. Your attempt will be submitted automatically when the server timer reaches 00:00.
          </Alert>
        )}

        {!timer.isCriticalTime && timer.isLowTime && (
          <Alert tone="warning" title="Less than 5 minutes remaining">
            Review your unanswered and marked questions before time runs out.
          </Alert>
        )}
      </div>

      {/* Main Content */}
      <main className="mx-auto flex w-full max-w-7xl flex-1 flex-col gap-6 px-4 py-5 sm:px-6 lg:flex-row lg:items-start">
        {/* Question Area */}
        <div className="min-w-0 flex-1 space-y-5">
          {/* Mobile Palette Toggle */}
          <div className="flex items-center justify-between rounded-xl border border-slate-200 bg-white px-4 py-2.5 lg:hidden">
            <span className="text-xs font-medium text-slate-600">
              Question {currentIndex + 1} of {questions.length} • {liveCounts.answered} answered
            </span>
            <button
              type="button"
              onClick={() => setPaletteOpenMobile((open) => !open)}
              className="rounded-lg border border-slate-200 px-3 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              {paletteOpenMobile ? 'Hide Questions' : 'All Questions'}
            </button>
          </div>

          {paletteOpenMobile && (
            <div className="lg:hidden">
              <QuestionPalette
                questions={questions}
                answersMap={answersMap}
                reviewFlags={reviewFlags}
                saveStates={autosave.saveStates}
                currentIndex={currentIndex}
                onSelectIndex={(idx) => {
                  setCurrentIndex(idx);
                  setPaletteOpenMobile(false);
                }}
              />
            </div>
          )}

          {questions.length === 0 ? (
            <Alert tone="warning" title="No questions available">
              This attempt does not currently contain any questions.
            </Alert>
          ) : (
            <>
              <QuestionRenderer
                question={currentQuestion}
                index={currentIndex}
                total={questions.length}
                answer={currentQuestion ? answersMap[currentQuestion.question] : null}
                saveState={currentQuestion ? autosave.saveStates[currentQuestion.question] : null}
                markedForReview={Boolean(
                  currentQuestion && reviewFlags.has(currentQuestion.question)
                )}
                disabled={editingLocked}
                onChangeAnswer={handleChangeAnswer}
                onToggleReview={handleToggleReview}
                onClearAnswer={handleClearAnswer}
                onRetrySave={handleRetryCurrentQuestion}
              />

              {/* Navigation Footer */}
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
                <Button
                  variant="secondary"
                  disabled={currentIndex === 0}
                  onClick={() => setCurrentIndex((i) => Math.max(0, i - 1))}
                >
                  ← Previous
                </Button>

                <span className="hidden text-xs text-slate-500 sm:inline">
                  Tip: Use <kbd className="rounded border border-slate-200 px-1">Alt</kbd> +{' '}
                  <kbd className="rounded border border-slate-200 px-1">←</kbd> /{' '}
                  <kbd className="rounded border border-slate-200 px-1">→</kbd> to switch questions
                </span>

                {currentIndex < questions.length - 1 ? (
                  <Button
                    onClick={() =>
                      setCurrentIndex((i) => Math.min(questions.length - 1, i + 1))
                    }
                  >
                    Next →
                  </Button>
                ) : (
                  <Button
                    variant="danger"
                    disabled={submitting || sessionExpired}
                    onClick={() => {
                      setSubmitError('');
                      setSubmitModalOpen(true);
                    }}
                  >
                    Review &amp; Submit
                  </Button>
                )}
              </div>
            </>
          )}
        </div>

        {/* Desktop Sidebar Palette */}
        <div className="hidden w-72 shrink-0 lg:sticky lg:top-24 lg:block">
          <QuestionPalette
            questions={questions}
            answersMap={answersMap}
            reviewFlags={reviewFlags}
            saveStates={autosave.saveStates}
            currentIndex={currentIndex}
            onSelectIndex={setCurrentIndex}
          />
          <div className="mt-3 text-center">
            <Link
              href="/candidate"
              className="text-xs font-medium text-slate-500 hover:text-slate-800 hover:underline"
            >
              ← Save &amp; return to portal (timer continues)
            </Link>
          </div>
        </div>
      </main>

      <SubmitConfirmModal
        open={submitModalOpen}
        totalQuestions={liveCounts.total}
        answeredCount={liveCounts.answered}
        unansweredCount={liveCounts.unanswered}
        markedCount={liveCounts.marked}
        unsavedCount={autosave.summary.unsavedCount}
        submitting={submitting}
        error={submitError}
        onCancel={() => {
          if (!submitting) {
            setSubmitModalOpen(false);
            setSubmitError('');
          }
        }}
        onConfirm={() => performSubmit({ triggeredByTimer: false })}
      />
    </div>
  );
}
