'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { saveAnswer, getApiErrorCode } from '@/services/attemptService';

const OBJECTIVE_DEBOUNCE_MS = 350;
const TEXT_DEBOUNCE_MS = 800;
const LOCK_ERROR_CODES = new Set(['ATTEMPT_EXPIRED', 'ATTEMPT_NOT_EDITABLE']);

function answersEqual(a, b) {
  if (!a || !b) return false;
  const aSel = [...(a.selectedOptionIndexes || [])].sort((x, y) => x - y);
  const bSel = [...(b.selectedOptionIndexes || [])].sort((x, y) => x - y);
  if (aSel.length !== bSel.length) return false;
  for (let i = 0; i < aSel.length; i += 1) {
    if (aSel[i] !== bSel[i]) return false;
  }
  return (a.textResponse || '').trim() === (b.textResponse || '').trim();
}

/**
 * Debounced, single-flight, latest-wins autosave manager for exam answers.
 * Never silently discards unsaved edits on network failure.
 */
export function useAnswerAutosave({
  attemptId,
  enabled = false,
  onServerSync,
  onAttemptLocked,
  onAuthError,
}) {
  const [saveStates, setSaveStates] = useState({});
  const [isOffline, setIsOffline] = useState(
    typeof navigator !== 'undefined' ? !navigator.onLine : false
  );

  const timersRef = useRef(new Map());
  const inFlightRef = useRef(new Set());
  const pendingPayloadRef = useRef(new Map());
  const lastSavedRef = useRef(new Map());
  const mountedRef = useRef(true);
  const enabledRef = useRef(enabled);
  const attemptIdRef = useRef(attemptId);
  const onServerSyncRef = useRef(onServerSync);
  const onAttemptLockedRef = useRef(onAttemptLocked);
  const onAuthErrorRef = useRef(onAuthError);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      for (const timerId of timersRef.current.values()) {
        window.clearTimeout(timerId);
      }
      timersRef.current.clear();
    };
  }, []);

  useEffect(() => {
    enabledRef.current = enabled;
  }, [enabled]);

  useEffect(() => {
    attemptIdRef.current = attemptId;
  }, [attemptId]);

  useEffect(() => {
    onServerSyncRef.current = onServerSync;
    onAttemptLockedRef.current = onAttemptLocked;
    onAuthErrorRef.current = onAuthError;
  }, [onServerSync, onAttemptLocked, onAuthError]);

  const setQuestionState = useCallback((questionId, patch) => {
    if (!mountedRef.current) return;
    setSaveStates((prev) => ({
      ...prev,
      [questionId]: {
        status: 'idle',
        error: null,
        lastSavedAt: null,
        ...prev[questionId],
        ...patch,
      },
    }));
  }, []);

  const seedSavedAnswers = useCallback((answersArray = []) => {
    const nextStates = {};
    lastSavedRef.current.clear();
    pendingPayloadRef.current.clear();
    for (const timerId of timersRef.current.values()) {
      window.clearTimeout(timerId);
    }
    timersRef.current.clear();

    for (const ans of answersArray) {
      const normalized = {
        selectedOptionIndexes: Array.isArray(ans.selectedOptionIndexes)
          ? [...ans.selectedOptionIndexes]
          : [],
        textResponse: typeof ans.textResponse === 'string' ? ans.textResponse : '',
      };
      lastSavedRef.current.set(ans.question, normalized);
      nextStates[ans.question] = {
        status: 'saved',
        error: null,
        lastSavedAt: ans.updatedAt || new Date().toISOString(),
      };
    }

    if (mountedRef.current) {
      setSaveStates(nextStates);
    }
  }, []);

  const persistQuestion = useCallback(
    async (questionId) => {
      if (!attemptIdRef.current || !enabledRef.current) {
        return { ok: true };
      }

      if (inFlightRef.current.has(questionId)) {
        // The active request will immediately re-send the latest pending payload.
        return { ok: false, inFlight: true };
      }

      const payload = pendingPayloadRef.current.get(questionId);
      if (!payload) {
        return { ok: true };
      }

      const lastSaved = lastSavedRef.current.get(questionId);
      if (lastSaved && answersEqual(payload, lastSaved)) {
        pendingPayloadRef.current.delete(questionId);
        setQuestionState(questionId, { status: 'saved', error: null });
        return { ok: true };
      }

      inFlightRef.current.add(questionId);
      setQuestionState(questionId, { status: 'saving', error: null });

      try {
        const res = await saveAnswer({
          attemptId: attemptIdRef.current,
          questionId,
          selectedOptionIndexes: payload.selectedOptionIndexes,
          textResponse: payload.textResponse,
        });

        const serverData = res?.data;
        if (serverData && typeof onServerSyncRef.current === 'function') {
          onServerSyncRef.current(serverData);
        }

        const confirmed = serverData?.answer
          ? {
              selectedOptionIndexes: serverData.answer.selectedOptionIndexes || [],
              textResponse: serverData.answer.textResponse || '',
            }
          : payload;
        lastSavedRef.current.set(questionId, confirmed);

        // If user edited again while this request was in flight, keep it queued!
        const latestPending = pendingPayloadRef.current.get(questionId);
        if (latestPending && !answersEqual(latestPending, payload)) {
          inFlightRef.current.delete(questionId);
          return persistQuestion(questionId);
        }

        pendingPayloadRef.current.delete(questionId);
        inFlightRef.current.delete(questionId);
        setQuestionState(questionId, {
          status: 'saved',
          error: null,
          lastSavedAt: serverData?.answer?.updatedAt || new Date().toISOString(),
        });
        return { ok: true };
      } catch (error) {
        inFlightRef.current.delete(questionId);
        const code = getApiErrorCode(error);

        if (error?.status === 401 && typeof onAuthErrorRef.current === 'function') {
          setQuestionState(questionId, {
            status: 'error',
            error: 'Your session expired. Please sign in again to continue saving.',
          });
          onAuthErrorRef.current(error);
          return { ok: false, error };
        }

        if (LOCK_ERROR_CODES.has(code)) {
          pendingPayloadRef.current.delete(questionId);
          if (typeof onAttemptLockedRef.current === 'function') {
            onAttemptLockedRef.current(code, error.message);
          }
          return { ok: false, locked: true, lockCode: code, error };
        }

        const message =
          error?.status === 0
            ? 'Network error — answer not saved yet. It will stay here so you can retry.'
            : error?.message || 'Failed to save answer.';

        setQuestionState(questionId, { status: 'error', error: message });
        return { ok: false, error };
      }
    },
    [setQuestionState]
  );

  const scheduleSave = useCallback(
    (questionId, answerValue, { questionType = 'mcq', immediate = false } = {}) => {
      if (!enabledRef.current || !attemptIdRef.current) return;

      const normalized = {
        selectedOptionIndexes: Array.isArray(answerValue?.selectedOptionIndexes)
          ? [...answerValue.selectedOptionIndexes]
          : [],
        textResponse:
          typeof answerValue?.textResponse === 'string' ? answerValue.textResponse : '',
      };

      pendingPayloadRef.current.set(questionId, normalized);
      setQuestionState(questionId, { status: 'dirty', error: null });

      const existingTimer = timersRef.current.get(questionId);
      if (existingTimer) {
        window.clearTimeout(existingTimer);
        timersRef.current.delete(questionId);
      }

      const isText = questionType === 'short_answer' || questionType === 'descriptive';
      const delay = immediate ? 0 : isText ? TEXT_DEBOUNCE_MS : OBJECTIVE_DEBOUNCE_MS;

      if (delay === 0) {
        persistQuestion(questionId);
        return;
      }

      const timerId = window.setTimeout(() => {
        timersRef.current.delete(questionId);
        persistQuestion(questionId);
      }, delay);
      timersRef.current.set(questionId, timerId);
    },
    [persistQuestion, setQuestionState]
  );

  const retryFailed = useCallback(async () => {
    const failedIds = [...pendingPayloadRef.current.keys()].filter(
      (qId) => !inFlightRef.current.has(qId)
    );
    if (failedIds.length === 0) return { ok: true, failedCount: 0 };

    const results = await Promise.all(failedIds.map((qId) => persistQuestion(qId)));
    const failedCount = results.filter((r) => !r.ok && !r.locked).length;
    return { ok: failedCount === 0, failedCount };
  }, [persistQuestion]);

  const flushAll = useCallback(async () => {
    for (const timerId of timersRef.current.values()) {
      window.clearTimeout(timerId);
    }
    timersRef.current.clear();

    // Wait briefly if any request is already in flight, then flush all pending payloads.
    for (let attempt = 0; attempt < 3; attempt += 1) {
      while (inFlightRef.current.size > 0) {
        await new Promise((resolve) => window.setTimeout(resolve, 100));
      }

      const pendingIds = [...pendingPayloadRef.current.keys()];
      if (pendingIds.length === 0) {
        return { ok: true, failedCount: 0, locked: false };
      }

      const results = await Promise.all(pendingIds.map((qId) => persistQuestion(qId)));
      const lockedResult = results.find((r) => r.locked);
      if (lockedResult) {
        return {
          ok: false,
          failedCount: 0,
          locked: true,
          lockCode: lockedResult.lockCode || 'ATTEMPT_NOT_EDITABLE',
        };
      }
      if (pendingPayloadRef.current.size === 0) {
        return { ok: true, failedCount: 0, locked: false };
      }

      const anySucceeded = results.some((r) => r.ok);
      if (!anySucceeded) {
        return {
          ok: false,
          failedCount: pendingPayloadRef.current.size,
          locked: false,
        };
      }
    }

    return {
      ok: pendingPayloadRef.current.size === 0,
      failedCount: pendingPayloadRef.current.size,
      locked: false,
    };
  }, [persistQuestion]);

  // Monitor online/offline state and retry pending saves when reconnected
  useEffect(() => {
    const handleOnline = () => {
      setIsOffline(false);
      if (enabledRef.current && pendingPayloadRef.current.size > 0) {
        retryFailed();
      }
    };
    const handleOffline = () => {
      setIsOffline(true);
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, [retryFailed]);

  const summary = useMemo(() => {
    const entries = Object.values(saveStates);
    const savingCount = entries.filter((s) => s.status === 'saving').length;
    const dirtyCount = entries.filter((s) => s.status === 'dirty').length;
    const errorCount = entries.filter((s) => s.status === 'error').length;
    const savedTimestamps = entries
      .map((s) => s.lastSavedAt)
      .filter(Boolean)
      .sort();
    const lastSavedAt = savedTimestamps.length
      ? savedTimestamps[savedTimestamps.length - 1]
      : null;

    let overallStatus = 'idle';
    if (errorCount > 0) overallStatus = 'error';
    else if (savingCount > 0) overallStatus = 'saving';
    else if (dirtyCount > 0) overallStatus = 'dirty';
    else if (lastSavedAt) overallStatus = 'saved';

    return {
      overallStatus,
      savingCount,
      dirtyCount,
      errorCount,
      unsavedCount: dirtyCount + errorCount + savingCount,
      lastSavedAt,
    };
  }, [saveStates]);

  // Warn user before closing/reloading if unsaved or failed changes exist
  useEffect(() => {
    if (!enabled || summary.unsavedCount === 0) return undefined;
    const handleBeforeUnload = (event) => {
      event.preventDefault();
      event.returnValue = '';
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [enabled, summary.unsavedCount]);

  return {
    saveStates,
    summary,
    isOffline,
    seedSavedAnswers,
    scheduleSave,
    retryFailed,
    flushAll,
  };
}
