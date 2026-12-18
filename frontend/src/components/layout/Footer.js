import { APP_CONFIG } from '@/lib/constants';

export function Footer() {
  return (
    <footer className="border-t border-slate-200 bg-white">
      <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-2 px-4 py-5 text-xs text-slate-500 sm:flex-row sm:px-6 lg:px-8">
        <p>
          {APP_CONFIG.name} — {APP_CONFIG.organization} ({APP_CONFIG.projectId})
        </p>
        <p>Team {APP_CONFIG.teamId} • Development Foundation</p>
      </div>
    </footer>
  );
}
