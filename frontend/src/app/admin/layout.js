import { DashboardShell } from '@/components/layout/DashboardShell';

export default function AdminLayout({ children }) {
  return (
    <DashboardShell role="admin" title="Admin Control Center">
      {children}
    </DashboardShell>
  );
}
