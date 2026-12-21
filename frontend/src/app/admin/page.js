import Link from 'next/link';
import { Card } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { EmptyState } from '@/components/common/EmptyState';
import { BackendStatusCard } from '@/components/common/BackendStatusCard';

const ADMIN_MODULES = [
  {
    title: 'User Directory & Roles',
    description: 'Manage Admin, Examiner, and Candidate accounts and permissions.',
    status: 'API Ready',
  },
  {
    title: 'Results & Review Oversight',
    description: 'Monitor descriptive review progress, published scores, and pass rates.',
    status: 'Ready',
    href: '/examiner/results',
  },
  {
    title: 'Appeal Escalations',
    description: 'Audit score appeals and examiner resolution history.',
    status: 'Ready',
    href: '/examiner/appeals',
  },
];

export default function AdminDashboardPage() {
  return (
    <div className="space-y-6">
      <BackendStatusCard />

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {ADMIN_MODULES.map((mod) => (
          <Card
            key={mod.title}
            title={mod.title}
            action={
              <Badge tone={mod.status === 'Ready' ? 'success' : 'neutral'}>
                {mod.status}
              </Badge>
            }
          >
            <p className="text-sm text-slate-600">{mod.description}</p>
            {mod.href && (
              <Link
                href={mod.href}
                className="mt-3 inline-block text-sm font-semibold text-brand-700 hover:underline"
              >
                Open workspace →
              </Link>
            )}
          </Card>
        ))}
      </div>

      <EmptyState
        title="Admin modules are ready for feature implementation"
        description="Connect backend user management, audit logs, and analytics routes here as the team builds out Admin workflows."
      />
    </div>
  );
}
