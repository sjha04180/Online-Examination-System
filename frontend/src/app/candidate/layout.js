import { DashboardShell } from '@/components/layout/DashboardShell';

export default function CandidateLayout({ children }) {
  return (
    <DashboardShell role="candidate" title="Candidate Portal">
      {children}
    </DashboardShell>
  );
}
