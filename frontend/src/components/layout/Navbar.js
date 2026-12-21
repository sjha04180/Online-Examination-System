'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { APP_CONFIG, ROLE_DASHBOARD_CONFIG } from '@/lib/constants';
import { useAuth } from '@/hooks/useAuth';
import { ThemeToggle } from '@/components/common/ThemeToggle';

const NAV_LINKS = [
  { label: 'Home', href: '/' },
  { label: 'Capabilities', href: '/#capabilities' },
  { label: 'Workflow', href: '/#workflow' },
  { label: 'Security', href: '/#security' },
  { label: 'Portals', href: '/#portals' },
];

export function Navbar() {
  const router = useRouter();
  const [mobileOpen, setMobileOpen] = useState(false);
  const { user, isAuthenticated, logout } = useAuth();

  const roleConfig = user?.role ? ROLE_DASHBOARD_CONFIG[user.role] : null;
  const portalHref = roleConfig?.basePath || '/dashboard';

  async function handleLogout() {
    await logout();
    setMobileOpen(false);
    router.push('/login');
  }

  return (
    <header className="sticky top-0 z-40 border-b border-slate-800 bg-obsidian-900 text-white shadow-sm">
      {/* Top enterprise utility strip */}
      <div className="border-b border-slate-800/80 bg-obsidian-950">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-1.5 text-[11px] text-slate-300 sm:px-6 lg:px-8">
          <div className="flex items-center gap-3">
            <span className="font-semibold tracking-wide text-slate-200">
              {APP_CONFIG.organization}
            </span>
            <span className="hidden text-slate-500 sm:inline">|</span>
            <span className="hidden text-slate-400 sm:inline">
              Digital Assessment Suite ({APP_CONFIG.projectId})
            </span>
          </div>
          <div className="flex items-center gap-3">
            <span className="inline-flex items-center gap-1.5 text-emerald-400">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
              Enterprise Platform
            </span>
            <span className="hidden rounded border border-slate-700 bg-slate-900 px-2 py-0.5 text-[10px] font-medium text-slate-300 sm:inline-block">
              {APP_CONFIG.teamId}
            </span>
          </div>
        </div>
      </div>

      {/* Main header bar */}
      <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-3 sm:px-6 lg:px-8">
        <Link href="/" className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-brand-600 shadow-sm ring-1 ring-brand-400/30">
            <svg
              className="h-5 w-5 text-white"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M12 2L3 7v10l9 5 9-5V7l-9-5z" />
              <path d="M9 12l2 2 4-4" />
            </svg>
          </div>
          <div>
            <span className="block text-sm font-bold tracking-tight text-white sm:text-base">
              {APP_CONFIG.name}
            </span>
            <span className="block text-[11px] text-slate-400">
              Assessment Delivery &amp; Evaluation Platform
            </span>
          </div>
        </Link>

        {/* Desktop navigation */}
        <nav className="hidden items-center gap-1 lg:flex" aria-label="Primary">
          {NAV_LINKS.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className="rounded-lg px-3 py-2 text-sm font-medium text-slate-300 transition-colors hover:bg-slate-800 hover:text-white"
            >
              {item.label}
            </Link>
          ))}
        </nav>

        {/* Auth actions + Theme toggle */}
        <div className="hidden items-center gap-2.5 lg:flex">
          <ThemeToggle variant="navbar" />
          {isAuthenticated ? (
            <>
              <Link
                href={portalHref}
                className="rounded-lg border border-slate-700 bg-slate-800 px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-slate-700"
              >
                {roleConfig?.label || 'Dashboard'} Portal
              </Link>
              <Link
                href="/profile"
                className="rounded-lg px-3 py-2 text-xs font-medium text-slate-300 hover:bg-slate-800 hover:text-white"
              >
                {user?.name?.split(' ')[0] || 'Profile'}
              </Link>
              <button
                type="button"
                onClick={handleLogout}
                className="rounded-lg bg-rose-600/90 px-3 py-2 text-xs font-semibold text-white transition-colors hover:bg-rose-600"
              >
                Sign Out
              </button>
            </>
          ) : (
            <>
              <Link
                href="/login"
                className="rounded-lg border border-slate-700 px-3.5 py-2 text-sm font-medium text-slate-200 transition-colors hover:bg-slate-800 hover:text-white"
              >
                Sign In
              </Link>
              <Link
                href="/register"
                className="rounded-lg bg-brand-600 px-4 py-2 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-brand-500"
              >
                Create Account
              </Link>
            </>
          )}
        </div>

        {/* Mobile menu trigger + Theme toggle */}
        <div className="flex items-center gap-2 lg:hidden">
          <ThemeToggle variant="navbar" compact />
          <button
            type="button"
            onClick={() => setMobileOpen((prev) => !prev)}
            aria-label="Toggle navigation menu"
            aria-expanded={mobileOpen}
            className="inline-flex items-center rounded-lg border border-slate-700 bg-slate-800 px-3 py-1.5 text-sm font-medium text-slate-200 hover:bg-slate-700"
          >
            {mobileOpen ? 'Close' : 'Menu'}
          </button>
        </div>
      </div>

      {/* Mobile navigation drawer */}
      {mobileOpen && (
        <nav className="border-t border-slate-800 bg-obsidian-950 px-4 py-4 lg:hidden" aria-label="Mobile navigation">
          <div className="flex flex-col gap-1">
            {NAV_LINKS.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setMobileOpen(false)}
                className="rounded-lg px-3 py-2 text-sm font-medium text-slate-300 hover:bg-slate-800 hover:text-white"
              >
                {item.label}
              </Link>
            ))}

            <div className="mt-3 flex flex-col gap-2 border-t border-slate-800 pt-3">
              {isAuthenticated ? (
                <>
                  <Link
                    href={portalHref}
                    onClick={() => setMobileOpen(false)}
                    className="rounded-lg bg-brand-600 px-3 py-2 text-center text-sm font-semibold text-white"
                  >
                    Open {roleConfig?.label || 'User'} Portal
                  </Link>
                  <Link
                    href="/profile"
                    onClick={() => setMobileOpen(false)}
                    className="rounded-lg border border-slate-700 px-3 py-2 text-center text-sm font-medium text-slate-200"
                  >
                    Profile &amp; Security ({user?.name})
                  </Link>
                  <button
                    type="button"
                    onClick={handleLogout}
                    className="rounded-lg border border-rose-500/40 bg-rose-950/50 px-3 py-2 text-sm font-medium text-rose-200"
                  >
                    Sign Out
                  </button>
                </>
              ) : (
                <>
                  <Link
                    href="/login"
                    onClick={() => setMobileOpen(false)}
                    className="rounded-lg border border-slate-700 px-3 py-2 text-center text-sm font-medium text-slate-200"
                  >
                    Sign In
                  </Link>
                  <Link
                    href="/register"
                    onClick={() => setMobileOpen(false)}
                    className="rounded-lg bg-brand-600 px-3 py-2 text-center text-sm font-semibold text-white"
                  >
                    Create Account
                  </Link>
                </>
              )}
            </div>
          </div>
        </nav>
      )}
    </header>
  );
}
