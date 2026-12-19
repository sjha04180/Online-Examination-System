'use client';

export function ExamTimer({ formattedTime, isLowTime, isCriticalTime, isExpired }) {
  let containerClass = 'border-slate-200 bg-slate-50 text-slate-900';
  let label = 'Time Remaining';

  if (isExpired) {
    containerClass = 'border-rose-300 bg-rose-100 text-rose-900';
    label = 'Time Expired';
  } else if (isCriticalTime) {
    containerClass = 'border-rose-300 bg-rose-50 text-rose-800 animate-pulse';
    label = 'Hurry Up';
  } else if (isLowTime) {
    containerClass = 'border-amber-300 bg-amber-50 text-amber-900';
    label = 'Low Time';
  }

  return (
    <div
      className={`flex items-center gap-2.5 rounded-lg border px-3 py-1.5 ${containerClass}`}
      role="timer"
      aria-live={isCriticalTime ? 'assertive' : 'polite'}
      aria-label={`${label}: ${formattedTime}`}
    >
      <span
        aria-hidden="true"
        className={`h-2 w-2 rounded-full ${
          isExpired || isCriticalTime
            ? 'bg-rose-600'
            : isLowTime
              ? 'bg-amber-500'
              : 'bg-emerald-500'
        }`}
      />
      <div className="leading-tight">
        <p className="text-[10px] font-semibold uppercase tracking-wider opacity-75">
          {label}
        </p>
        <p className="font-mono text-sm font-bold tabular-nums sm:text-base">
          {formattedTime}
        </p>
      </div>
    </div>
  );
}
