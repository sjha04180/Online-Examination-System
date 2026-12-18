import { DashboardShell } from '@/components/layout/DashboardShell';

export default function ExaminerLayout({ children }) {
  return (
    <DashboardShell role="examiner" title="Examiner Workspace">
      {children}
    </DashboardShell>
  );
}
