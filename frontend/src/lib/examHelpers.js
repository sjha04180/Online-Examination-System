export const QUESTION_TYPE_LABELS = {
  mcq: 'Multiple Choice',
  true_false: 'True / False',
  short_answer: 'Short Answer',
  descriptive: 'Descriptive',
};

export const AVAILABILITY_BADGES = {
  available: { label: 'Available', tone: 'success' },
  upcoming: { label: 'Upcoming', tone: 'info' },
  closed: { label: 'Closed', tone: 'neutral' },
  not_ready: { label: 'Not Ready', tone: 'warning' },
};

export const ATTEMPT_STATUS_BADGES = {
  in_progress: { label: 'In Progress', tone: 'warning' },
  submitted: { label: 'Submitted', tone: 'success' },
  auto_submitted: { label: 'Auto-Submitted', tone: 'info' },
  evaluated: { label: 'Evaluated', tone: 'success' },
};

export const SCORE_STATUS_BADGES = {
  pending_review: { label: 'Pending Review', tone: 'warning' },
  ready_to_publish: { label: 'Ready to Publish', tone: 'info' },
  published: { label: 'Published', tone: 'success' },
};

export const REVIEW_STATUS_BADGES = {
  auto_graded: { label: 'Auto-Graded', tone: 'info' },
  pending_review: { label: 'Pending Review', tone: 'warning' },
  reviewed: { label: 'Reviewed', tone: 'success' },
};

export const APPEAL_STATUS_BADGES = {
  pending: { label: 'Pending', tone: 'warning' },
  under_review: { label: 'Under Review', tone: 'info' },
  approved: { label: 'Approved', tone: 'success' },
  rejected: { label: 'Rejected', tone: 'danger' },
};

export function hasAnswerValue(answer) {
  if (!answer) return false;
  if (Array.isArray(answer.selectedOptionIndexes) && answer.selectedOptionIndexes.length > 0) {
    return true;
  }
  if (typeof answer.textResponse === 'string' && answer.textResponse.trim().length > 0) {
    return true;
  }
  return false;
}

export function formatScheduleWindow(startIso, endIso) {
  const fmt = (iso) => {
    if (!iso) return null;
    const date = new Date(iso);
    if (Number.isNaN(date.getTime())) return null;
    return date.toLocaleString(undefined, {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  const start = fmt(startIso);
  const end = fmt(endIso);
  if (start && end) return `${start} – ${end}`;
  if (start) return `Opens ${start}`;
  if (end) return `Closes ${end}`;
  return 'Open anytime';
}

export function formatDuration(minutes) {
  const total = Number(minutes);
  if (!Number.isFinite(total) || total <= 0) return '—';
  const hrs = Math.floor(total / 60);
  const mins = total % 60;
  if (hrs > 0 && mins > 0) return `${hrs}h ${mins}m`;
  if (hrs > 0) return `${hrs}h`;
  return `${mins} min`;
}

export function formatTimestamp(iso) {
  if (!iso) return '—';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

export function getReviewStorageKey(attemptId) {
  return `oes_review_flags_${attemptId}`;
}

export function loadReviewFlags(attemptId) {
  if (typeof window === 'undefined' || !attemptId) return new Set();
  try {
    const raw = window.localStorage.getItem(getReviewStorageKey(attemptId));
    if (!raw) return new Set();
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? new Set(parsed) : new Set();
  } catch {
    return new Set();
  }
}

export function saveReviewFlags(attemptId, flagsSet) {
  if (typeof window === 'undefined' || !attemptId) return;
  try {
    window.localStorage.setItem(
      getReviewStorageKey(attemptId),
      JSON.stringify([...flagsSet])
    );
  } catch {
    // Ignore storage quota errors
  }
}

export function clearReviewFlags(attemptId) {
  if (typeof window === 'undefined' || !attemptId) return;
  try {
    window.localStorage.removeItem(getReviewStorageKey(attemptId));
  } catch {
    // Ignore storage errors
  }
}
