'use client';

import { useCallback, useEffect, useRef, useState } from 'react';

const LOW_TIME_SECONDS = 5 * 60;
const CRITICAL_TIME_SECONDS = 60;

function formatCountdown(totalSeconds) {
  const safe = Math.max(0, Math.floor(totalSeconds || 0));
  const hours = Math.floor(safe / 3600);
  const minutes = Math.floor((safe % 3600) / 60);
  const seconds = safe % 60;

  const pad = (n) => String(n).padStart(2, '0');
  if (hours > 0) {
    return `${pad(hours)}:${pad(minutes)}:${pad(seconds)}`;
  }
  return `${pad(minutes)}:${pad(seconds)}`;
}

function getMonotonicNow() {
  if (typeof performance !== 'undefined' && typeof performance.now === 'function') {
    return performance.now();
  }
  return Date.now();
}

/**
 * Server-anchored countdown timer.
 * Uses the server-provided remaining duration anchored to a monotonic clock
 * so modifying the browser's wall-clock cannot extend the displayed deadline.
 */
export function useExamTimer({
  expiresAt,
  serverTime,
  remainingMs,
  active = false,
  onExpire,
}) {
  const deadlineMonotonicRef = useRef(null);
  const expiredNotifiedRef = useRef(false);
  const onExpireRef = useRef(onExpire);
  const [secondsLeft, setSecondsLeft] = useState(null);

  useEffect(() => {
    onExpireRef.current = onExpire;
  }, [onExpire]);

  const syncWithServer = useCallback((nextServerTime, nextExpiresAt, nextRemainingMs) => {
    let computedRemainingMs = null;

    if (typeof nextRemainingMs === 'number' && Number.isFinite(nextRemainingMs)) {
      computedRemainingMs = Math.max(0, nextRemainingMs);
    } else if (nextExpiresAt && nextServerTime) {
      const expiresMs = new Date(nextExpiresAt).getTime();
      const serverMs = new Date(nextServerTime).getTime();
      if (Number.isFinite(expiresMs) && Number.isFinite(serverMs)) {
        computedRemainingMs = Math.max(0, expiresMs - serverMs);
      }
    }

    if (computedRemainingMs === null) {
      return;
    }

    deadlineMonotonicRef.current = getMonotonicNow() + computedRemainingMs;
    const nextSeconds = Math.ceil(computedRemainingMs / 1000);
    setSecondsLeft(nextSeconds);

    if (nextSeconds > 0) {
      expiredNotifiedRef.current = false;
    }
  }, []);

  useEffect(() => {
    if (!active) {
      return;
    }
    syncWithServer(serverTime, expiresAt, remainingMs);
  }, [active, serverTime, expiresAt, remainingMs, syncWithServer]);

  useEffect(() => {
    if (!active || deadlineMonotonicRef.current === null) {
      return undefined;
    }

    const tick = () => {
      const remaining = Math.max(0, deadlineMonotonicRef.current - getMonotonicNow());
      const nextSeconds = Math.ceil(remaining / 1000);
      setSecondsLeft(nextSeconds);

      if (nextSeconds <= 0 && !expiredNotifiedRef.current) {
        expiredNotifiedRef.current = true;
        if (typeof onExpireRef.current === 'function') {
          onExpireRef.current();
        }
      }
    };

    tick();
    const timerId = window.setInterval(tick, 500);
    return () => window.clearInterval(timerId);
  }, [active, serverTime, expiresAt, remainingMs]);

  const isExpired = active && secondsLeft !== null && secondsLeft <= 0;
  const isCriticalTime =
    active && secondsLeft !== null && secondsLeft > 0 && secondsLeft <= CRITICAL_TIME_SECONDS;
  const isLowTime =
    active &&
    secondsLeft !== null &&
    secondsLeft > 0 &&
    secondsLeft <= LOW_TIME_SECONDS;

  return {
    remainingSeconds: secondsLeft,
    formattedTime: secondsLeft === null ? '--:--' : formatCountdown(secondsLeft),
    isLowTime,
    isCriticalTime,
    isExpired,
    syncWithServer,
  };
}
