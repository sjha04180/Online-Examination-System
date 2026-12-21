'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Card } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { Alert } from '@/components/common/Alert';
import { LoadingSpinner } from '@/components/common/LoadingSpinner';
import { useAuth } from '@/hooks/useAuth';
import { updateOwnProfile, changeOwnPassword } from '@/services/authService';
import { ROLE_DASHBOARD_CONFIG } from '@/lib/constants';
import { formatTimestamp } from '@/lib/examHelpers';

export default function ProfilePage() {
  const { user, loading, refreshAuth } = useAuth();

  const [name, setName] = useState('');
  const [profileBusy, setProfileBusy] = useState(false);
  const [profileMsg, setProfileMsg] = useState('');
  const [profileErr, setProfileErr] = useState('');

  const [passwords, setPasswords] = useState({
    currentPassword: '',
    newPassword: '',
    confirmPassword: '',
  });
  const [pwBusy, setPwBusy] = useState(false);
  const [pwMsg, setPwMsg] = useState('');
  const [pwErr, setPwErr] = useState('');

  useEffect(() => {
    if (user?.name) {
      setName(user.name);
    }
  }, [user]);

  async function handleProfileSubmit(e) {
    e.preventDefault();
    setProfileMsg('');
    setProfileErr('');
    if (!name.trim()) {
      setProfileErr('Display name is required.');
      return;
    }
    setProfileBusy(true);
    try {
      await updateOwnProfile({ name: name.trim() });
      await refreshAuth();
      setProfileMsg('Profile updated successfully.');
    } catch (err) {
      setProfileErr(err?.message || 'Unable to update profile.');
    } finally {
      setProfileBusy(false);
    }
  }

  async function handlePasswordSubmit(e) {
    e.preventDefault();
    setPwMsg('');
    setPwErr('');

    if (passwords.newPassword.length < 6) {
      setPwErr('New password must be at least 6 characters.');
      return;
    }
    if (passwords.newPassword !== passwords.confirmPassword) {
      setPwErr('New password and confirmation do not match.');
      return;
    }

    setPwBusy(true);
    try {
      await changeOwnPassword({
        currentPassword: passwords.currentPassword,
        newPassword: passwords.newPassword,
      });
      setPasswords({ currentPassword: '', newPassword: '', confirmPassword: '' });
      setPwMsg('Password changed successfully. Your session has been refreshed.');
    } catch (err) {
      setPwErr(err?.message || 'Unable to change password.');
    } finally {
      setPwBusy(false);
    }
  }

  if (loading) {
    return (
      <div className="flex justify-center py-12">
        <LoadingSpinner label="Loading account settings..." />
      </div>
    );
  }

  if (!user) {
    return (
      <Card title="Sign in required">
        <p className="text-sm text-slate-600">
          Please sign in to manage your profile and password.
        </p>
        <div className="mt-4">
          <Link
            href="/login"
            className="inline-flex items-center rounded-lg bg-brand-600 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-700"
          >
            Go to Sign In
          </Link>
        </div>
      </Card>
    );
  }

  const roleMeta = ROLE_DASHBOARD_CONFIG[user.role] || ROLE_DASHBOARD_CONFIG.candidate;

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <Card title="Account Profile" subtitle="Manage your display name and review role permissions">
        <div className="mb-5 grid gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4 text-xs sm:grid-cols-2">
          <div>
            <p className="font-medium text-slate-500">Email</p>
            <p className="mt-0.5 font-semibold text-slate-900">{user.email}</p>
          </div>
          <div>
            <p className="font-medium text-slate-500">Assigned Role</p>
            <div className="mt-1">
              <Badge tone={roleMeta.badgeTone}>{roleMeta.label}</Badge>
            </div>
          </div>
          <div>
            <p className="font-medium text-slate-500">Last Login</p>
            <p className="mt-0.5 text-slate-700">
              {user.lastLoginAt ? formatTimestamp(user.lastLoginAt) : 'Current session'}
            </p>
          </div>
          <div>
            <p className="font-medium text-slate-500">Account Created</p>
            <p className="mt-0.5 text-slate-700">
              {user.createdAt ? formatTimestamp(user.createdAt) : '—'}
            </p>
          </div>
        </div>

        <form onSubmit={handleProfileSubmit} className="space-y-4">
          {profileMsg && <Alert tone="success">{profileMsg}</Alert>}
          {profileErr && <Alert tone="error">{profileErr}</Alert>}

          <Input
            id="profile-name"
            label="Full Name"
            type="text"
            required
            maxLength={100}
            value={name}
            onChange={(e) => setName(e.target.value)}
          />

          <Button type="submit" disabled={profileBusy}>
            {profileBusy ? 'Saving...' : 'Save Profile'}
          </Button>
        </form>
      </Card>

      <Card
        title="Change Password"
        subtitle="Updating your password invalidates older JWT sessions"
      >
        <form onSubmit={handlePasswordSubmit} className="space-y-4">
          {pwMsg && <Alert tone="success">{pwMsg}</Alert>}
          {pwErr && <Alert tone="error">{pwErr}</Alert>}

          <Input
            id="current-password"
            label="Current Password"
            type="password"
            required
            value={passwords.currentPassword}
            onChange={(e) =>
              setPasswords((p) => ({ ...p, currentPassword: e.target.value }))
            }
          />

          <Input
            id="new-password"
            label="New Password"
            type="password"
            required
            minLength={6}
            placeholder="Minimum 6 characters"
            value={passwords.newPassword}
            onChange={(e) =>
              setPasswords((p) => ({ ...p, newPassword: e.target.value }))
            }
          />

          <Input
            id="confirm-password"
            label="Confirm New Password"
            type="password"
            required
            minLength={6}
            value={passwords.confirmPassword}
            onChange={(e) =>
              setPasswords((p) => ({ ...p, confirmPassword: e.target.value }))
            }
          />

          <Button type="submit" disabled={pwBusy}>
            {pwBusy ? 'Updating...' : 'Update Password'}
          </Button>
        </form>
      </Card>
    </div>
  );
}
