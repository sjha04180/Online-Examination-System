'use client';

import { useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { ROLE_DASHBOARD_CONFIG, APP_CONFIG } from '@/lib/constants';
import { Badge } from '@/components/ui/Badge';
import { ThemeToggle } from '@/components/common/ThemeToggle';
import { useAuth } from '@/hooks/useAuth';

export function DashboardShell({ role = 'candidate', title, children }) {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const pathname = usePathname();
  const router = useRouter();
  const { user, isAuthenticated, logout } = useAuth();

  const effectiveRole =
    user?.role && ROLE_DASHBOARD_CONFIG[user.role] ? user.role : role;
  const config = ROLE_DASHBOARD_CONFIG[effectiveRole] || ROLE_DASHBOARD_CONFIG.candidate;
  const isAdmin = user?.role === 'admin';

  async function handleLogout() {
    await logout();
    router.push('/login');
  }

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      {/* Mobile top bar */}
      <div className="flex items-center justify-between border-b border-slate-800 bg-obsidian-900 px-4 py-3 text-white lg:hidden">
        <Link href="/" className="flex items-center gap-2 text-sm font-bold text-white">
          <span className="flex h-7 w-7 items-center justify-center rounded-md bg-brand-600 text-xs font-bold">
            OE
          </span>
          <span>{APP_CONFIG.name}</span>
        </Link>
        <div className="flex items-center gap-2">
          <ThemeToggle variant="navbar" compact />
          <Badge tone={config.badgeTone}>{config.label}</Badge>
          <button
            type="button"
            onClick={() => setSidebarOpen((prev) => !prev)}
            className="rounded-lg border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs font-medium text-slate-200"
          >
            {sidebarOpen ? 'Close' : 'Menu'}
          </button>
        </div>
      </div>

      <div className="mx-auto flex max-w-7xl flex-col lg:flex-row">
        {/* Sidebar */}
        <aside
          className={`${
            sidebarOpen ? 'block' : 'hidden'
          } w-full border-b border-slate-200 bg-white lg:block lg:min-h-screen lg:w-64 lg:shrink-0 lg:border-b-0 lg:border-r`}
        >
          {/* Dark enterprise brand header */}
          <div className="hidden bg-obsidian-900 p-5 text-white lg:block">
            <Link href="/" className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-brand-600 text-xs font-bold text-white">
                OE
              </div>
              <div>
                <span className="block text-sm font-bold leading-tight text-white">
                  {APP_CONFIG.name}
                </span>
                <span className="block text-[11px] text-slate-400">
                  {APP_CONFIG.organization} • {APP_CONFIG.projectId}
                </span>
              </div>
            </Link>
          </div>

          <div className="p-5">
            {/* User / Role Context Card */}
            <div className="mb-5 rounded-xl border border-slate-200 bg-slate-50 p-3.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  {isAuthenticated ? 'Signed In As' : 'Workspace'}
                </span>
                <Badge tone={config.badgeTone}>{config.label}</Badge>
              </div>
              {isAuthenticated ? (
                <div className="mt-2">
                  <p className="truncate text-sm font-semibold text-slate-900">
                    {user?.name}
                  </p>
                  <p className="truncate text-xs text-slate-500">{user?.email}</p>
                </div>
              ) : (
                <p className="mt-1.5 text-xs text-slate-600">{config.description}</p>
              )}
            </div>

            <nav className="space-y-1" aria-label="Dashboard navigation">
              {config.navItems.map((item) => {
                const active =
                  pathname === item.href ||
                  (item.href !== config.basePath &&
                    item.href !== '/profile' &&
                    pathname.startsWith(item.href + '/'));
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={() => setSidebarOpen(false)}
                    className={`block rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
                      active
                        ? 'bg-brand-600 text-white shadow-sm'
                        : 'text-slate-700 hover:bg-slate-100 hover:text-slate-900'
                    }`}
                  >
                    {item.label}
                  </Link>
                );
              })}
            </nav>

            {isAdmin && (
              <div className="mt-6 border-t border-slate-200 pt-4">
                <p className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  Admin Portal Links
                </p>
                <div className="flex flex-col gap-1 text-xs">
                  <Link href="/admin" className="rounded px-2 py-1 text-slate-600 hover:bg-slate-100 hover:text-brand-600">
                    Admin Control Center
                  </Link>
                  <Link href="/examiner" className="rounded px-2 py-1 text-slate-600 hover:bg-slate-100 hover:text-brand-600">
                    Examiner Workspace
                  </Link>
                  <Link href="/examiner/authoring" className="rounded px-2 py-1 text-slate-600 hover:bg-slate-100 hover:text-brand-600">
                    Question Bank &amp; Exams
                  </Link>
                </div>
              </div>
            )}

            <div className="mt-6 border-t border-slate-200 pt-4">
              <div className="flex flex-col gap-2">
                <Link
                  href="/"
                  className="rounded-lg border border-slate-200 px-3 py-2 text-center text-xs font-medium text-slate-600 hover:bg-slate-50 hover:text-slate-900"
                >
                  ← Platform Home
                </Link>
                {isAuthenticated ? (
                  <button
                    type="button"
                    onClick={handleLogout}
                    className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-100"
                  >
                    Sign Out
                  </button>
                ) : (
                  <Link
                    href="/login"
                    className="rounded-lg bg-brand-600 px-3 py-2 text-center text-xs font-semibold text-white hover:bg-brand-700"
                  >
                    Sign In
                  </Link>
                )}
              </div>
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
              <ThemeToggle />
              {isAuthenticated ? (
                <Link
                  href="/profile"
                  className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  Account Settings
                </Link>
              ) : (
                <Link
                  href="/login"
                  className="rounded-lg bg-brand-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-brand-700"
                >
                  Sign In
                </Link>
              )}
            </div>
          </div>

          {children}
        </main>
      </div>
    </div>
  );
}
