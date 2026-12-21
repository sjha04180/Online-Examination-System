'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { APP_CONFIG, ROLE_DASHBOARD_CONFIG } from '@/lib/constants';
import { useAuth } from '@/hooks/useAuth';
import { getPublicStats } from '@/services/healthService';
import { BackendStatusCard } from '@/components/common/BackendStatusCard';

const CAPABILITIES = [
  {
    title: 'Structured Question Bank',
    description:
      'Author MCQ, True/False, Short Answer, and Descriptive items with categories, difficulty tags, positive marks, and negative marking.',
    tag: 'Authoring',
  },
  {
    title: 'Scheduled Assessment Delivery',
    description:
      'Publish immutable exam blueprints with start/end windows, candidate eligibility lists, and server-enforced countdown deadlines.',
    tag: 'Delivery',
  },
  {
    title: 'Reliable Autosave & Recovery',
    description:
      'Debounced answer synchronization with offline resilience, page-refresh restoration, mark-for-review palette, and idempotent submission.',
    tag: 'Reliability',
  },
  {
    title: 'Evaluation, Results & Appeals',
    description:
      'Instant objective scoring, rubric-guided manual review for descriptive responses, controlled result publication, and formal grade appeals.',
    tag: 'Governance',
  },
];

const WORKFLOW_PHASES = [
  {
    step: '01',
    phase: 'Pre-Examination',
    title: 'Author & Schedule',
    points: [
      'Build reusable question banks or author questions directly inside exam blueprints.',
      'Set passing marks, exam duration, and active scheduling windows.',
      'Assign eligible candidates and lock an immutable grading snapshot on publish.',
    ],
  },
  {
    step: '02',
    phase: 'During Examination',
    title: 'Deliver & Protect',
    points: [
      'Distraction-free high-contrast candidate runner with live server-anchored timer.',
      'Continuous answer autosave and state recovery across browser refreshes.',
      'Answer keys remain stripped from all candidate APIs throughout the attempt.',
    ],
  },
  {
    step: '03',
    phase: 'Post-Examination',
    title: 'Evaluate & Publish',
    points: [
      'Automatic objective grading with exact-set multi-select and negative marking support.',
      'Examiner review queue for descriptive answers with conflict-safe marks & feedback.',
      'Result publication with auditable appeal submission and resolution workflow.',
    ],
  },
];

const PORTALS = [
  {
    role: 'Admin Control Center',
    href: '/admin',
    badge: 'Governance',
    summary:
      'Manage user accounts, role assignments, platform-wide exam oversight, real-time analytics, and security audit logs.',
    highlights: ['User & Role Directory', 'Exam Status Oversight', 'Centralized Audit Trail'],
  },
  {
    role: 'Examiner Workspace',
    href: '/examiner',
    badge: 'Assessment Ops',
    summary:
      'Create exams with inline Q&A builders, schedule test windows, review descriptive responses, publish results, and resolve appeals.',
    highlights: ['Question Bank & Exam Builder', 'Descriptive Review Queue', 'Results & Appeals Handling'],
  },
  {
    role: 'Candidate Portal',
    href: '/candidate',
    badge: 'Test Taker',
    summary:
      'View assigned and upcoming examinations, launch timed attempts with autosave recovery, inspect published scores, and raise appeals.',
    highlights: ['Timed Exam Runner', 'Published Scorecards', 'Grade Appeal Tracking'],
  },
];

const SECURITY_PILLARS = [
  {
    title: 'Zero Answer Key Leakage',
    detail:
      'Exam blueprints use Mongoose select:false and strict response sanitizers so correct answers and flags are never returned to candidates.',
  },
  {
    title: 'Server-Enforced Deadlines',
    detail:
      'Every attempt start, answer autosave, and submission is validated against trusted server UTC timestamps with automatic expiry finalization.',
  },
  {
    title: 'Hardened API Surface',
    detail:
      'Helmet security headers, rate-limited authentication & autosave routes, NoSQL operator sanitization, bcrypt hashing, and RBAC guards.',
  },
  {
    title: 'End-to-End Auditability',
    detail:
      'Authentication events, admin user updates, exam lifecycle transitions, score publications, and appeal status histories are recorded in MongoDB.',
  },
];

export function PlatformLanding() {
  const { user, isAuthenticated } = useAuth();
  const [stats, setStats] = useState(null);

  useEffect(() => {
    let active = true;
    getPublicStats()
      .then((res) => {
        if (active && res?.data) setStats(res.data);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const primaryPortalHref =
    user?.role && ROLE_DASHBOARD_CONFIG[user.role]
      ? ROLE_DASHBOARD_CONFIG[user.role].basePath
      : '/register';

  return (
    <div className="bg-slate-50">
      {/* Dark Enterprise Hero */}
      <section className="relative overflow-hidden bg-gradient-to-br from-obsidian-950 via-obsidian-900 to-slate-900 text-white">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 opacity-20"
          style={{
            backgroundImage:
              'radial-gradient(circle at 20% 20%, #2563eb 0, transparent 45%), radial-gradient(circle at 80% 70%, #0ea5e9 0, transparent 40%)',
          }}
        />
        <div className="relative mx-auto grid max-w-7xl items-center gap-10 px-4 py-14 sm:px-6 lg:grid-cols-12 lg:px-8 lg:py-20">
          <div className="space-y-6 lg:col-span-7">
            <div className="inline-flex flex-wrap items-center gap-2 rounded-full border border-slate-700 bg-slate-900/80 px-3.5 py-1 text-xs font-medium text-slate-300">
              <span className="h-2 w-2 rounded-full bg-brand-500" />
              <span>{APP_CONFIG.organization} Digital Assessment Platform</span>
              <span className="text-slate-600">•</span>
              <span className="text-brand-200">{APP_CONFIG.projectId}</span>
            </div>

            <h1 className="text-3xl font-extrabold tracking-tight text-white sm:text-5xl lg:leading-[1.12]">
              Smarter Assessments. Seamless Examination Experiences.
            </h1>

            <p className="max-w-2xl text-base leading-relaxed text-slate-300 sm:text-lg">
              A secure and reliable digital examination platform designed to simplify
              assessment creation, examination delivery, evaluation and results management.
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              {isAuthenticated ? (
                <Link
                  href={primaryPortalHref}
                  className="rounded-lg bg-brand-600 px-5 py-3 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-brand-500"
                >
                  Open My {ROLE_DASHBOARD_CONFIG[user?.role]?.label || ''} Portal →
                </Link>
              ) : (
                <Link
                  href="/register"
                  className="rounded-lg bg-brand-600 px-5 py-3 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-brand-500"
                >
                  Get Started Free
                </Link>
              )}

              <Link
                href={isAuthenticated ? '/profile' : '/login'}
                className="rounded-lg border border-slate-600 bg-slate-800/70 px-5 py-3 text-sm font-semibold text-slate-100 transition-colors hover:bg-slate-800"
              >
                {isAuthenticated ? 'Account Settings' : 'Sign In to Portal'}
              </Link>

              <Link
                href="/#workflow"
                className="px-3 py-2 text-sm font-medium text-slate-300 hover:text-white"
              >
                Explore Workflow →
              </Link>
            </div>

            <div className="grid grid-cols-3 gap-4 border-t border-slate-800 pt-6 text-xs text-slate-300 sm:max-w-lg">
              <div>
                <p className="font-semibold text-white">Server Deadlines</p>
                <p className="mt-0.5 text-slate-400">UTC-anchored enforcement</p>
              </div>
              <div>
                <p className="font-semibold text-white">Live Autosave</p>
                <p className="mt-0.5 text-slate-400">Refresh-safe recovery</p>
              </div>
              <div>
                <p className="font-semibold text-white">RBAC &amp; Audit</p>
                <p className="mt-0.5 text-slate-400">Admin, Examiner, Candidate</p>
              </div>
            </div>
          </div>

          {/* Original Vector Enterprise Digital Assessment Illustration */}
          <div className="lg:col-span-5">
            <div className="rounded-2xl border border-slate-700/80 bg-slate-900/90 p-5 shadow-2xl">
              <div className="flex items-center justify-between border-b border-slate-800 pb-3">
                <div className="flex items-center gap-2">
                  <span className="h-2.5 w-2.5 rounded-full bg-rose-500" />
                  <span className="h-2.5 w-2.5 rounded-full bg-amber-400" />
                  <span className="h-2.5 w-2.5 rounded-full bg-emerald-400" />
                </div>
                <span className="rounded bg-brand-600/20 px-2 py-0.5 text-[11px] font-medium text-brand-200">
                  Live Assessment Console
                </span>
              </div>

              <svg
                viewBox="0 0 420 260"
                className="mt-4 w-full"
                role="img"
                aria-label="Illustration of digital assessment interface with timer, question palette, and automated scoring"
              >
                <rect x="8" y="8" width="404" height="244" rx="12" fill="#0f172a" stroke="#334155" />
                {/* Header bar inside illustration */}
                <rect x="20" y="20" width="380" height="32" rx="6" fill="#1e293b" />
                <rect x="32" y="30" width="120" height="12" rx="4" fill="#3b82f6" opacity="0.85" />
                <rect x="310" y="28" width="78" height="16" rx="8" fill="#10b981" opacity="0.22" />
                <text x="349" y="39" textAnchor="middle" fill="#34d399" fontSize="9" fontWeight="bold">
                  44:18 LEFT
                </text>

                {/* Question card */}
                <rect x="20" y="64" width="252" height="174" rx="8" fill="#111827" stroke="#1e293b" />
                <rect x="34" y="78" width="84" height="8" rx="4" fill="#64748b" />
                <rect x="34" y="96" width="218" height="10" rx="4" fill="#e2e8f0" />
                <rect x="34" y="112" width="180" height="10" rx="4" fill="#94a3b8" />

                {/* Options */}
                <rect x="34" y="136" width="224" height="24" rx="6" fill="#1e293b" stroke="#334155" />
                <circle cx="48" cy="148" r="5" fill="none" stroke="#64748b" strokeWidth="1.5" />
                <rect x="62" y="144" width="110" height="7" rx="3" fill="#cbd5e1" />

                <rect x="34" y="168" width="224" height="24" rx="6" fill="#1d4ed8" fillOpacity="0.22" stroke="#3b82f6" />
                <circle cx="48" cy="180" r="5" fill="#3b82f6" />
                <rect x="62" y="176" width="136" height="7" rx="3" fill="#ffffff" />

                <rect x="34" y="200" width="224" height="24" rx="6" fill="#1e293b" stroke="#334155" />
                <circle cx="48" cy="212" r="5" fill="none" stroke="#64748b" strokeWidth="1.5" />
                <rect x="62" y="208" width="95" height="7" rx="3" fill="#cbd5e1" />

                {/* Palette panel */}
                <rect x="284" y="64" width="116" height="174" rx="8" fill="#111827" stroke="#1e293b" />
                <rect x="296" y="78" width="76" height="8" rx="4" fill="#94a3b8" />
                {[0, 1, 2, 3].map((col) =>
                  [0, 1, 2].map((row) => {
                    const idx = row * 4 + col;
                    const fill =
                      idx < 5 ? '#10b981' : idx === 5 ? '#3b82f6' : idx === 6 ? '#f59e0b' : '#334155';
                    return (
                      <rect
                        key={`${col}-${row}`}
                        x={296 + col * 24}
                        y={98 + row * 24}
                        width="18"
                        height="18"
                        rx="4"
                        fill={fill}
                      />
                    );
                  })
                )}
                <rect x="296" y="182" width="92" height="10" rx="4" fill="#1e293b" />
                <rect x="296" y="204" width="92" height="22" rx="6" fill="#2563eb" />
                <text x="342" y="218" textAnchor="middle" fill="#ffffff" fontSize="9" fontWeight="bold">
                  AUTOSAVED
                </text>
              </svg>
            </div>
          </div>
        </div>
      </section>

      {/* Live Database Metrics Band */}
      <section className="border-b border-slate-200 bg-white">
        <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4">
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                Published Exams
              </p>
              <p className="mt-1 text-2xl font-bold text-slate-900">
                {stats ? stats.publishedExams : '—'}
              </p>
              <p className="mt-0.5 text-xs text-slate-500">Live in MongoDB</p>
            </div>

            <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4">
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                Question Bank Items
              </p>
              <p className="mt-1 text-2xl font-bold text-slate-900">
                {stats ? stats.activeQuestions : '—'}
              </p>
              <p className="mt-0.5 text-xs text-slate-500">Active authored items</p>
            </div>

            <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4">
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                Submitted Attempts
              </p>
              <p className="mt-1 text-2xl font-bold text-slate-900">
                {stats ? stats.submittedAttempts : '—'}
              </p>
              <p className="mt-0.5 text-xs text-slate-500">Evaluated &amp; queued</p>
            </div>

            <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4">
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                Active Accounts
              </p>
              <p className="mt-1 text-2xl font-bold text-slate-900">
                {stats ? stats.registeredUsers : '—'}
              </p>
              <p className="mt-0.5 text-xs text-slate-500">Admin, Examiner &amp; Candidate</p>
            </div>
          </div>
        </div>
      </section>

      {/* Capabilities */}
      <section id="capabilities" className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8">
        <div className="max-w-2xl">
          <p className="text-xs font-semibold uppercase tracking-wider text-brand-600">
            Platform Capabilities
          </p>
          <h2 className="mt-1 text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
            Built for End-to-End Digital Assessment Operations
          </h2>
          <p className="mt-2 text-sm text-slate-600 sm:text-base">
            Unified tools for question authoring, scheduled delivery, automated grading,
            descriptive evaluation, and grade appeals.
          </p>
        </div>

        <div className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {CAPABILITIES.map((cap) => (
            <div
              key={cap.title}
              className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-6 shadow-sm transition-shadow hover:shadow-md"
            >
              <div>
                <span className="inline-block rounded-md bg-brand-50 px-2.5 py-1 text-xs font-semibold text-brand-700">
                  {cap.tag}
                </span>
                <h3 className="mt-4 text-base font-bold text-slate-900">{cap.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-slate-600">
                  {cap.description}
                </p>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* 3-Phase Lifecycle Workflow */}
      <section id="workflow" className="border-y border-slate-200 bg-white py-14">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="max-w-2xl">
            <p className="text-xs font-semibold uppercase tracking-wider text-brand-600">
              How It Works
            </p>
            <h2 className="mt-1 text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
              Three-Stage Examination Lifecycle
            </h2>
          </div>

          <div className="mt-8 grid gap-6 lg:grid-cols-3">
            {WORKFLOW_PHASES.map((item) => (
              <div
                key={item.step}
                className="rounded-xl border border-slate-200 bg-slate-50/60 p-6"
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold uppercase tracking-wider text-brand-600">
                    {item.phase}
                  </span>
                  <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-obsidian-900 text-xs font-bold text-white">
                    {item.step}
                  </span>
                </div>
                <h3 className="mt-3 text-lg font-bold text-slate-900">{item.title}</h3>
                <ul className="mt-4 space-y-2.5 text-sm text-slate-600">
                  {item.points.map((pt) => (
                    <li key={pt} className="flex items-start gap-2">
                      <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-brand-600" />
                      <span>{pt}</span>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Role Portals */}
      <section id="portals" className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8">
        <div className="max-w-2xl">
          <p className="text-xs font-semibold uppercase tracking-wider text-brand-600">
            Role-Based Workspaces
          </p>
          <h2 className="mt-1 text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
            Dedicated Portals for Every Stakeholder
          </h2>
        </div>

        <div className="mt-8 grid gap-6 md:grid-cols-3">
          {PORTALS.map((portal) => (
            <div
              key={portal.href}
              className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-6 shadow-sm"
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-lg font-bold text-slate-900">{portal.role}</h3>
                  <span className="rounded-full border border-slate-200 bg-slate-50 px-2.5 py-0.5 text-xs font-semibold text-slate-700">
                    {portal.badge}
                  </span>
                </div>
                <p className="mt-3 text-sm text-slate-600">{portal.summary}</p>
                <ul className="mt-4 space-y-1.5 border-t border-slate-100 pt-4 text-xs font-medium text-slate-700">
                  {portal.highlights.map((h) => (
                    <li key={h}>✓ {h}</li>
                  ))}
                </ul>
              </div>

              <div className="mt-6">
                <Link
                  href={portal.href}
                  className="inline-flex w-full items-center justify-center rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-800 transition-colors hover:border-brand-600 hover:bg-brand-50 hover:text-brand-700"
                >
                  Enter {portal.role} →
                </Link>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Security & Live Connectivity */}
      <section id="security" className="border-t border-slate-200 bg-white py-14">
        <div className="mx-auto max-w-7xl space-y-8 px-4 sm:px-6 lg:px-8">
          <div className="max-w-2xl">
            <p className="text-xs font-semibold uppercase tracking-wider text-brand-600">
              Security &amp; Reliability
            </p>
            <h2 className="mt-1 text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
              Production Controls Built Into Every Layer
            </h2>
          </div>

          <div className="grid gap-5 md:grid-cols-2">
            {SECURITY_PILLARS.map((sec) => (
              <div
                key={sec.title}
                className="rounded-xl border border-slate-200 bg-slate-50 p-5"
              >
                <h3 className="text-base font-bold text-slate-900">{sec.title}</h3>
                <p className="mt-1.5 text-sm leading-relaxed text-slate-600">
                  {sec.detail}
                </p>
              </div>
            ))}
          </div>

          <BackendStatusCard />
        </div>
      </section>
    </div>
  );
}
