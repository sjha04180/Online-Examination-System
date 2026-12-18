import { Card } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { EmptyState } from '@/components/common/EmptyState';

const CANDIDATE_MODULES = [
  {
    title: 'Available Exams',
    description: 'Browse upcoming and active examinations assigned to you.',
    status: 'Placeholder',
  },
  {
    title: 'My Attempts',
    description: 'Resume active timed attempts and view submission history.',
    status: 'Placeholder',
  },
  {
    title: 'Scores & Appeals',
    description: 'Check evaluated results and submit re-evaluation appeals.',
    status: 'Placeholder',
  },
];

export default function CandidateDashboardPage() {
  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {CANDIDATE_MODULES.map((mod) => (
          <Card
            key={mod.title}
            title={mod.title}
            action={<Badge tone="success">{mod.status}</Badge>}
          >
            <p className="text-sm text-slate-600">{mod.description}</p>
          </Card>
        ))}
      </div>

      <EmptyState
        title="No active exams assigned yet"
        description="Once the team connects the Attempt, Answer, and Score APIs, candidates will launch and review exams from this portal."
      />
    </div>
  );
}
