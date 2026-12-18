import Link from 'next/link';
import { Card } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { BackendStatusCard } from '@/components/common/BackendStatusCard';

const DASHBOARDS = [
  {
    name: 'Admin Dashboard',
    href: '/admin',
    tone: 'danger',
    modules: ['User & Role Management', 'Exam Oversight', 'System Analytics'],
  },
  {
    name: 'Examiner Dashboard',
    href: '/examiner',
    tone: 'info',
    modules: ['Question Bank', 'Exam Builder', 'Grading & Appeals'],
  },
  {
    name: 'Candidate Dashboard',
    href: '/candidate',
    tone: 'success',
    modules: ['Assigned Exams', 'Exam Attempts', 'Scores & Appeals'],
  },
];

export default function DashboardHubPage() {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">
          Role Dashboards Hub
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Select a role workspace to preview its dedicated layout and placeholder
          modules.
        </p>
      </div>

      <BackendStatusCard />

      <div className="grid gap-5 md:grid-cols-3">
        {DASHBOARDS.map((item) => (
          <Card
            key={item.href}
            title={item.name}
            action={<Badge tone={item.tone}>Placeholder</Badge>}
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
                Enter {item.name} →
              </Link>
            </div>
          </Card>
        ))}
      </div>
    </div>
  );
}
