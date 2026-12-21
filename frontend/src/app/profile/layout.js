'use client';

import { DashboardShell } from '@/components/layout/DashboardShell';
import { useAuth } from '@/hooks/useAuth';

export default function ProfileLayout({ children }) {
  const { user } = useAuth();
  return (
    <DashboardShell role={user?.role || 'candidate'} title="Profile & Account Security">
      {children}
    </DashboardShell>
  );
}
