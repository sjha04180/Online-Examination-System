'use client';

import { useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { ROLE_DASHBOARD_CONFIG, APP_CONFIG } from '@/lib/constants';
import { Badge } from '@/components/ui/Badge';

export function DashboardShell({ role = 'candidate', title, children }) {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const pathname = usePathname();
  const config = ROLE_DASHBOARD_CONFIG[role] || ROLE_DASHBOARD_CONFIG.candidate;

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      {/* Mobile top bar */}
      <div className="flex items-center justify-between border-b border-slate-200 bg-white px-4 py-3 lg:hidden">
        <Link href="/" className="text-sm font-bold text-slate-900">
          {APP_CONFIG.name}
        </Link>
        <div className="flex items-center gap-2">
          <Badge tone={config.badgeTone}>{config.label}</Badge>
          <button
            type="button"
            onClick={() => setSidebarOpen((prev) => !prev)}
            className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700"
          >
            {sidebarOpen ? 'Close' : 'Navigation'}
          </button>
        </div>
      </div>

      <div className="mx-auto flex max-w-7xl flex-col lg:flex-row">
        {/* Sidebar */}
        <aside
          className={`${
            sidebarOpen ? 'block' : 'hidden'
          } w-full border-b border-slate-200 bg-white p-5 lg:block lg:min-h-screen lg:w-64 lg:shrink-0 lg:border-b-0 lg:border-r`}
        >
          <div className="mb-6 hidden lg:block">
            <Link href="/" className="text-sm font-bold text-slate-900">
              {APP_CONFIG.name}
            </Link>
            <p className="mt-1 text-xs text-slate-500">
              {APP_CONFIG.organization} • {APP_CONFIG.teamId}
            </p>
          </div>

          <div className="mb-5 rounded-lg border border-slate-200 bg-slate-50 p-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-slate-500">
                Active Role
              </span>
              <Badge tone={config.badgeTone}>{config.label}</Badge>
            </div>
            <p className="mt-1.5 text-xs text-slate-600">{config.description}</p>
          </div>

          <nav className="space-y-1">
            {config.navItems.map((item) => {
              const active = pathname === item.href;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() => setSidebarOpen(false)}
                  className={`block rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
                    active
                      ? 'bg-brand-50 text-brand-700'
                      : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                  }`}
                >
                  {item.label}
                </Link>
              );
            })}
          </nav>

          <div className="mt-8 border-t border-slate-200 pt-4">
            <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-400">
              Quick Switch
            </p>
            <div className="flex flex-col gap-1 text-xs">
              <Link href="/admin" className="text-slate-600 hover:text-brand-600">
                Admin Dashboard
              </Link>
              <Link href="/examiner" className="text-slate-600 hover:text-brand-600">
                Examiner Dashboard
              </Link>
              <Link href="/candidate" className="text-slate-600 hover:text-brand-600">
                Candidate Dashboard
              </Link>
              <Link href="/" className="mt-1 text-slate-500 hover:text-slate-900">
                ← Back to Home
              </Link>
            </div>
          </div>
        </aside>

        {/* Main workspace */}
        <main className="flex-1 p-4 sm:p-6 lg:p-8">
          <div className="mb-6 flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-4">
            <div>
              <h1 className="text-xl font-bold text-slate-900 sm:text-2xl">
                {title || `${config.label} Dashboard`}
              </h1>
              <p className="mt-0.5 text-sm text-slate-500">
                {config.description}
              </p>
            </div>
            <div className="flex items-center gap-2">
              <Link
                href="/login"
                className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                Auth Portal
              </Link>
            </div>
          </div>

          {children}
        </main>
      </div>
    </div>
  );
}
