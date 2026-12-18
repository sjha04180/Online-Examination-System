import Link from 'next/link';
import { Navbar } from '@/components/layout/Navbar';
import { Footer } from '@/components/layout/Footer';
import { Card } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { BackendStatusCard } from '@/components/common/BackendStatusCard';

const ROLE_PORTALS = [
  {
    role: 'Admin Portal',
    href: '/admin',
    tone: 'danger',
    summary:
      'Manage system-wide users, examiner approvals, audit logs, and platform settings.',
  },
  {
    role: 'Examiner Portal',
    href: '/examiner',
    tone: 'info',
    summary:
      'Create question banks, schedule exams, evaluate submissions, and review score appeals.',
  },
  {
    role: 'Candidate Portal',
    href: '/candidate',
    tone: 'success',
    summary:
      'View scheduled exams, launch timed attempts, check published scores, and raise appeals.',
  },
];

export default function HomePage() {
  return (
    <div className="flex min-h-screen flex-col">
      <Navbar />

      <main className="mx-auto w-full max-w-7xl flex-1 space-y-8 px-4 py-10 sm:px-6 lg:px-8">
        {/* Hero */}
        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-10">
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone="info">Creare Mind • CM-PROJ-021</Badge>
            <Badge tone="neutral">Team ID: TEAM-41479</Badge>
            <Badge tone="success">Foundation Ready</Badge>
          </div>

          <h1 className="mt-4 text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl">
            Online Examination System
          </h1>
          <p className="mt-3 max-w-2xl text-base text-slate-600">
            Modular Next.js App Router + Express + MongoDB development foundation
            built for collaborative delivery across Admin, Examiner, and Candidate
            workflows.
          </p>

          <div className="mt-6 flex flex-wrap gap-3">
            <Link
              href="/login"
              className="rounded-lg bg-brand-600 px-4 py-2.5 text-sm font-medium text-white shadow-sm hover:bg-brand-700"
            >
              Sign In
            </Link>
            <Link
              href="/register"
              className="rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Create Account
            </Link>
            <Link
              href="/dashboard"
              className="rounded-lg border border-slate-200 bg-slate-100 px-4 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-200"
            >
              Role Dashboards
            </Link>
          </div>
        </section>

        {/* Live Backend Health Check */}
        <BackendStatusCard />

        {/* Role Portals */}
        <section className="grid gap-5 md:grid-cols-3">
          {ROLE_PORTALS.map((portal) => (
            <Card
              key={portal.href}
              title={portal.role}
              action={<Badge tone={portal.tone}>Role Workspace</Badge>}
            >
              <p className="text-sm text-slate-600">{portal.summary}</p>
              <div className="mt-4">
                <Link
                  href={portal.href}
                  className="text-sm font-semibold text-brand-600 hover:text-brand-700"
                >
                  Open {portal.role} →
                </Link>
              </div>
            </Card>
          ))}
        </section>
      </main>

      <Footer />
    </div>
  );
}
