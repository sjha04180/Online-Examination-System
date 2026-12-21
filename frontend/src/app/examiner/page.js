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
    description: 'Evaluate descriptive answers, publish scores, and resolve appeals.',
    status: 'Ready',
    href: '/examiner/reviews',
    links: [
      { label: 'Review Queue', href: '/examiner/reviews' },
      { label: 'Results', href: '/examiner/results' },
      { label: 'Appeals', href: '/examiner/appeals' },
    ],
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
            action={
              <Badge tone={mod.status === 'Ready' ? 'success' : 'info'}>
                {mod.status}
              </Badge>
            }
          >
            <p className="text-sm text-slate-600">{mod.description}</p>
            {mod.links ? (
              <div className="mt-3 flex flex-wrap gap-3 text-sm font-semibold">
                {mod.links.map((l) => (
                  <Link key={l.href} className="text-brand-700 hover:underline" href={l.href}>
                    {l.label}
                  </Link>
                ))}
              </div>
            ) : (
              mod.href && (
                <Link className="mt-3 inline-block text-sm font-semibold text-brand-700 hover:underline" href={mod.href}>
                  Open workspace
                </Link>
              )
            )}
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
