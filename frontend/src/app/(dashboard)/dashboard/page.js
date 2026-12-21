'use client';

import Link from 'next/link';
import { Card } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { BackendStatusCard } from '@/components/common/BackendStatusCard';
import { useAuth } from '@/hooks/useAuth';
import { ROLE_DASHBOARD_CONFIG } from '@/lib/constants';

const DASHBOARDS = [
  {
    roleKey: 'admin',
    name: 'Admin Control Center',
    href: '/admin',
    tone: 'danger',
    modules: ['User & Role Directory', 'Exam Oversight', 'Platform Analytics & Audit Logs'],
  },
  {
    roleKey: 'examiner',
    name: 'Examiner Workspace',
    href: '/examiner',
    tone: 'info',
    modules: ['Question Bank & Exam Builder', 'Descriptive Review Queue', 'Results & Appeals'],
  },
  {
    roleKey: 'candidate',
    name: 'Candidate Portal',
    href: '/candidate',
    tone: 'success',
    modules: ['Assigned & Scheduled Exams', 'Timed Attempt Runner', 'Published Results & Appeals'],
  },
];

export default function DashboardHubPage() {
  const { user, isAuthenticated } = useAuth();
  const activeRoleMeta = user?.role ? ROLE_DASHBOARD_CONFIG[user.role] : null;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Workspaces Hub</h1>
          <p className="mt-1 text-sm text-slate-600">
            Access your role-specific workspace or inspect system connectivity.
          </p>
        </div>
        {isAuthenticated && activeRoleMeta && (
          <Link
            href={activeRoleMeta.basePath}
            className="rounded-lg bg-brand-600 px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-brand-700"
          >
            Go to My {activeRoleMeta.label} Dashboard →
          </Link>
        )}
      </div>

      <BackendStatusCard />

      <div className="grid gap-5 md:grid-cols-3">
        {DASHBOARDS.map((item) => {
          const isCurrent = user?.role === item.roleKey;
          return (
            <Card
              key={item.href}
              title={item.name}
              action={
                <Badge tone={isCurrent ? 'success' : item.tone}>
                  {isCurrent ? 'Your Role' : item.roleKey.toUpperCase()}
                </Badge>
              }
            >
              <ul className="space-y-2 text-sm text-slate-600">
                {item.modules.map((mod) => (
                  <li key={mod} className="flex items-center gap-2">
                    <span className="h-1.5 w-1.5 rounded-full bg-brand-500" />
                    <span>{mod}</span>
                  </li>
                ))}
              </ul>
              <div className="mt-5">
                <Link
                  href={item.href}
                  className="inline-flex items-center text-sm font-semibold text-brand-600 hover:text-brand-700"
                >
                  Open {item.name} →
                </Link>
              </div>
            </Card>
          );
        })}
      </div>
    </div>
  );
}
