import { Card } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { EmptyState } from '@/components/common/EmptyState';
import { BackendStatusCard } from '@/components/common/BackendStatusCard';

const ADMIN_MODULES = [
  {
    title: 'User Directory & Roles',
    description: 'Manage Admin, Examiner, and Candidate accounts and permissions.',
    status: 'Planned',
  },
  {
    title: 'Exam Governance',
    description: 'Monitor published exams, active sessions, and compliance.',
    status: 'Planned',
  },
  {
    title: 'Appeal Escalations',
    description: 'Audit score appeals and examiner resolution history.',
    status: 'Planned',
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
            action={<Badge tone="neutral">{mod.status}</Badge>}
          >
            <p className="text-sm text-slate-600">{mod.description}</p>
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
