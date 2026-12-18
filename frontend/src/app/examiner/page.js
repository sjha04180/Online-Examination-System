import Link from 'next/link';
import { Card } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { EmptyState } from '@/components/common/EmptyState';

const EXAMINER_MODULES = [
  {
    title: 'Question Bank',
    description: 'Author MCQ, true/false, short-answer, and descriptive questions.',
    status: 'Ready',
    href: '/examiner/authoring',
  },
  {
    title: 'Exam Scheduling',
    description: 'Assemble exams, assign marks, and configure test windows.',
    status: 'Schema Ready',
  },
  {
    title: 'Grading & Appeals',
    description: 'Evaluate subjective answers, publish scores, and review appeals.',
    status: 'Schema Ready',
  },
];

export default function ExaminerDashboardPage() {
  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {EXAMINER_MODULES.map((mod) => (
          <Card
            key={mod.title}
            title={mod.title}
            action={<Badge tone="info">{mod.status}</Badge>}
          >
            <p className="text-sm text-slate-600">{mod.description}</p>
            {mod.href && <Link className="mt-2 inline-block text-sm font-semibold underline" href={mod.href}>Open workspace</Link>}
          </Card>
        ))}
      </div>

      <EmptyState
        title="Examiner workspace"
        description="Question, Exam, Answer, Score, and Appeal Mongoose models are ready in backend/models for Examiner feature endpoints."
      />
    </div>
  );
}
