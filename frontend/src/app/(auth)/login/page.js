'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Card } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';
import { Button } from '@/components/ui/Button';
import { Alert } from '@/components/common/Alert';
import { loginAccount } from '@/services/authService';
import { ROLE_DASHBOARD_CONFIG } from '@/lib/constants';

export default function LoginPage() {
  const router = useRouter();
  const [form, setForm] = useState({ email: '', password: '' });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  async function handleSubmit(event) {
    event.preventDefault();
    setLoading(true);
    setError('');

    try {
      const response = await loginAccount(form);
      const role = response?.data?.user?.role || 'candidate';
      const targetPath =
        ROLE_DASHBOARD_CONFIG[role]?.basePath || '/candidate';
      router.push(targetPath);
    } catch (err) {
      setError(err?.message || 'Login failed');
    } finally {
      setLoading(false);
    }
  }

  return (
    <Card
      title="Sign in to your account"
      subtitle="Access your Admin, Examiner, or Candidate workspace"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && <Alert tone="error">{error}</Alert>}

        <Input
          id="email"
          label="Email address"
          type="email"
          required
          placeholder="you@crearemind.com"
          value={form.email}
          onChange={(e) => setForm({ ...form, email: e.target.value })}
        />

        <Input
          id="password"
          label="Password"
          type="password"
          required
          placeholder="Enter your password"
          value={form.password}
          onChange={(e) => setForm({ ...form, password: e.target.value })}
        />

        <Button type="submit" className="w-full" disabled={loading}>
          {loading ? 'Signing in...' : 'Sign In'}
        </Button>

        <p className="text-center text-sm text-slate-600">
          Need an account?{' '}
          <Link
            href="/register"
            className="font-semibold text-brand-600 hover:text-brand-700"
          >
            Register here
          </Link>
        </p>
      </form>
    </Card>
  );
}
