'use client';

import { useHealth } from '@/hooks/useHealth';
import { Card } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { LoadingSpinner } from './LoadingSpinner';
import { Alert } from './Alert';

export function BackendStatusCard() {
  const { health, loading, error, refresh } = useHealth();

  const isHealthy = health?.status === 'healthy';

  return (
    <Card
      title="Backend & Database Connectivity"
      subtitle="Live verification against Express GET /api/health"
      action={
        <Button variant="secondary" size="sm" onClick={refresh} disabled={loading}>
          {loading ? 'Checking...' : 'Re-check'}
        </Button>
      }
    >
      {loading ? (
        <LoadingSpinner label="Contacting Express API..." />
      ) : error ? (
        <Alert tone="error" title="Backend Unreachable">
          {error}. Verify that the Express server is running and{' '}
          <code>NEXT_PUBLIC_API_URL</code> is configured.
        </Alert>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
            <p className="text-xs font-medium text-slate-500">API Status</p>
            <div className="mt-1.5">
              <Badge tone={isHealthy ? 'success' : 'warning'}>
                {health?.status || 'unknown'}
              </Badge>
            </div>
          </div>

          <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
            <p className="text-xs font-medium text-slate-500">MongoDB State</p>
            <div className="mt-1.5">
              <Badge
                tone={
                  health?.database?.state === 'connected' ? 'success' : 'danger'
                }
              >
                {health?.database?.state || 'disconnected'}
              </Badge>
            </div>
          </div>

          <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
            <p className="text-xs font-medium text-slate-500">Database Name</p>
            <p className="mt-1.5 truncate text-sm font-semibold text-slate-800">
              {health?.database?.name || 'N/A'}
            </p>
          </div>

          <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
            <p className="text-xs font-medium text-slate-500">Environment</p>
            <p className="mt-1.5 text-sm font-semibold text-slate-800">
              {health?.environment || 'development'}
            </p>
          </div>
        </div>
      )}
    </Card>
  );
}
