'use client';

import { Button } from '@/components/ui/Button';

export function SaveStatusIndicator({ summary, isOffline, onRetry }) {
  const { overallStatus, errorCount, lastSavedAt } = summary;

  const formattedTime = lastSavedAt
    ? new Date(lastSavedAt).toLocaleTimeString(undefined, {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      })
    : null;

  if (isOffline) {
    return (
      <div className="flex items-center gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-medium text-rose-800">
        <span aria-hidden="true" className="h-2 w-2 rounded-full bg-rose-600" />
        <span>Offline — changes kept locally until reconnected</span>
      </div>
    );
  }

  if (overallStatus === 'error') {
    return (
      <div
        role="alert"
        className="flex flex-wrap items-center gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-medium text-rose-800"
      >
        <span aria-hidden="true" className="h-2 w-2 rounded-full bg-rose-600" />
        <span>
          Save failed ({errorCount} {errorCount === 1 ? 'answer' : 'answers'})
        </span>
        {onRetry && (
          <Button size="sm" variant="secondary" onClick={onRetry} className="px-2 py-0.5 text-[11px]">
            Retry
          </Button>
        )}
      </div>
    );
  }

  if (overallStatus === 'saving') {
    return (
      <div
        role="status"
        className="flex items-center gap-2 rounded-lg border border-blue-200 bg-blue-50 px-3 py-1.5 text-xs font-medium text-blue-800"
      >
        <span
          aria-hidden="true"
          className="h-3 w-3 animate-spin rounded-full border-2 border-blue-300 border-t-blue-700"
        />
        <span>Saving...</span>
      </div>
    );
  }

  if (overallStatus === 'dirty') {
    return (
      <div
        role="status"
        className="flex items-center gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-1.5 text-xs font-medium text-amber-800"
      >
        <span aria-hidden="true" className="h-2 w-2 rounded-full bg-amber-500" />
        <span>Unsaved changes...</span>
      </div>
    );
  }

  if (overallStatus === 'saved') {
    return (
      <div
        role="status"
        className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-medium text-emerald-800"
      >
        <span aria-hidden="true" className="h-2 w-2 rounded-full bg-emerald-600" />
        <span>Saved{formattedTime ? ` at ${formattedTime}` : ''}</span>
      </div>
    );
  }

  return (
    <div className="flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-600">
      <span>Autosave ready</span>
    </div>
  );
}
