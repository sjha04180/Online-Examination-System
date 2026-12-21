import Link from 'next/link';
import { APP_CONFIG } from '@/lib/constants';

export function Footer() {
  return (
    <footer className="border-t border-slate-800 bg-obsidian-950 text-slate-300">
      <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
        <div className="grid gap-8 md:grid-cols-4">
          <div className="space-y-3 md:col-span-2">
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-brand-600 text-xs font-bold text-white">
                OE
              </div>
              <div>
                <p className="text-sm font-bold text-white">{APP_CONFIG.name}</p>
                <p className="text-xs text-slate-400">
                  {APP_CONFIG.organization} • {APP_CONFIG.projectId}
                </p>
              </div>
            </div>
            <p className="max-w-md text-xs leading-relaxed text-slate-400">
              Enterprise-ready digital examination platform supporting structured question banks,
              scheduled timed assessments, real-time autosave, objective &amp; descriptive
              evaluation, score publication, and transparent grade appeals.
            </p>
          </div>

          <div>
            <h3 className="text-xs font-semibold uppercase tracking-wider text-white">
              Role Workspaces
            </h3>
            <ul className="mt-3 space-y-2 text-xs text-slate-400">
              <li>
                <Link href="/admin" className="hover:text-white">
                  Admin Control Center
                </Link>
              </li>
              <li>
                <Link href="/examiner" className="hover:text-white">
                  Examiner Workspace
                </Link>
              </li>
              <li>
                <Link href="/candidate" className="hover:text-white">
                  Candidate Exam Portal
                </Link>
              </li>
              <li>
                <Link href="/profile" className="hover:text-white">
                  Profile &amp; Account Security
                </Link>
              </li>
            </ul>
          </div>

          <div>
            <h3 className="text-xs font-semibold uppercase tracking-wider text-white">
              Platform Access
            </h3>
            <ul className="mt-3 space-y-2 text-xs text-slate-400">
              <li>
                <Link href="/login" className="hover:text-white">
                  Sign In
                </Link>
              </li>
              <li>
                <Link href="/register" className="hover:text-white">
                  Candidate / Examiner Registration
                </Link>
              </li>
              <li>
                <Link href="/#security" className="hover:text-white">
                  Security Architecture
                </Link>
              </li>
              <li>
                <Link href="/#workflow" className="hover:text-white">
                  Assessment Lifecycle
                </Link>
              </li>
            </ul>
          </div>
        </div>

        <div className="mt-10 flex flex-col items-center justify-between gap-2 border-t border-slate-800 pt-6 text-xs text-slate-500 sm:flex-row">
          <p>
            © {new Date().getFullYear()} {APP_CONFIG.organization} — {APP_CONFIG.name}
          </p>
          <p>
            Team {APP_CONFIG.teamId} • {APP_CONFIG.projectId} • Production Platform
          </p>
        </div>
      </div>
    </footer>
  );
}
