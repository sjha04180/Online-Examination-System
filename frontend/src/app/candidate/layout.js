'use client';

import { usePathname } from 'next/navigation';
import { DashboardShell } from '@/components/layout/DashboardShell';

export default function CandidateLayout({ children }) {
  const pathname = usePathname();
  const isExamRunner = pathname?.startsWith('/candidate/attempts/');

  // Keep the exam-taking interface distraction-free while preserving the standard
  // candidate portal shell on /candidate.
  if (isExamRunner) {
    return <div className="min-h-screen bg-slate-50 text-slate-900">{children}</div>;
  }

  return (
    <DashboardShell role="candidate" title="Candidate Portal">
      {children}
    </DashboardShell>
  );
}
