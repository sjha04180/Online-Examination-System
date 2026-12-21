'use client';

import { useCallback, useEffect, useState } from 'react';
import { Card } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Alert } from '@/components/common/Alert';
import { LoadingSpinner } from '@/components/common/LoadingSpinner';
import { useAuth } from '@/hooks/useAuth';
import {
  fetchUsers,
  createUserAccount,
  updateUserAccount,
  toggleUserStatus,
} from '@/services/adminService';
import { formatTimestamp } from '@/lib/examHelpers';

const ROLE_TONES = {
  admin: 'danger',
  examiner: 'info',
  candidate: 'success',
};

export default function AdminUsersPage() {
  const { user, loading: authLoading } = useAuth();
  const [users, setUsers] = useState([]);
  const [pagination, setPagination] = useState({ page: 1, total: 0, totalPages: 1 });
  const [roleFilter, setRoleFilter] = useState('');
  const [activeFilter, setActiveFilter] = useState('');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const [createForm, setCreateForm] = useState({
    name: '',
    email: '',
    password: '',
    role: 'candidate',
  });
  const [creating, setCreating] = useState(false);

  const isAdmin = user?.role === 'admin';

  const loadUsers = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const params = { page, limit: 15 };
      if (roleFilter) params.role = roleFilter;
      if (activeFilter !== '') params.isActive = activeFilter;
      if (search.trim()) params.q = search.trim();

      const res = await fetchUsers(params);
      setUsers(res?.data?.users || []);
      setPagination(res?.pagination || { page: 1, total: 0, totalPages: 1 });
    } catch (err) {
      setError(err?.message || 'Failed to load user directory.');
    } finally {
      setLoading(false);
    }
  }, [page, roleFilter, activeFilter, search]);

  useEffect(() => {
    if (authLoading) return;
    if (!user || !isAdmin) {
      setLoading(false);
      return;
    }
    loadUsers();
  }, [authLoading, user, isAdmin, loadUsers]);

  async function handleCreateUser(e) {
    e.preventDefault();
    setCreating(true);
    setError('');
    setNotice('');
    try {
      await createUserAccount(createForm);
      setCreateForm({ name: '', email: '', password: '', role: 'candidate' });
      setNotice('User account created successfully.');
      await loadUsers();
    } catch (err) {
      setError(err?.message || 'Unable to create user.');
    } finally {
      setCreating(false);
    }
  }

  async function handleRoleChange(targetUser, nextRole) {
    setError('');
    setNotice('');
    try {
      await updateUserAccount(targetUser.id, { role: nextRole });
      setNotice(`Updated ${targetUser.email} role to ${nextRole}.`);
      await loadUsers();
    } catch (err) {
      setError(err?.message || 'Failed to update role.');
    }
  }

  async function handleStatusToggle(targetUser) {
    setError('');
    setNotice('');
    try {
      await toggleUserStatus(targetUser.id, !targetUser.isActive);
      setNotice(
        `${targetUser.email} has been ${!targetUser.isActive ? 'activated' : 'deactivated'}.`
      );
      await loadUsers();
    } catch (err) {
      setError(err?.message || 'Failed to update user status.');
    }
  }

  if (authLoading) {
    return (
      <div className="flex justify-center py-12">
        <LoadingSpinner label="Checking permissions..." />
      </div>
    );
  }

  if (!user || !isAdmin) {
    return (
      <Alert tone="error" title="Administrator access required">
        Only administrators can manage the user directory.
      </Alert>
    );
  }

  return (
    <div className="space-y-6">
      {notice && <Alert tone="success">{notice}</Alert>}
      {error && <Alert tone="error">{error}</Alert>}

      {/* Create User Form */}
      <Card
        title="Provision New User"
        subtitle="Create an Admin, Examiner, or Candidate account directly"
      >
        <form onSubmit={handleCreateUser} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <Input
            id="new-user-name"
            label="Full Name"
            required
            placeholder="Jane Doe"
            value={createForm.name}
            onChange={(e) => setCreateForm((f) => ({ ...f, name: e.target.value }))}
          />
          <Input
            id="new-user-email"
            label="Email"
            type="email"
            required
            placeholder="user@crearemind.com"
            value={createForm.email}
            onChange={(e) => setCreateForm((f) => ({ ...f, email: e.target.value }))}
          />
          <Input
            id="new-user-password"
            label="Temporary Password"
            type="password"
            required
            minLength={6}
            placeholder="Min 6 chars"
            value={createForm.password}
            onChange={(e) => setCreateForm((f) => ({ ...f, password: e.target.value }))}
          />
          <div className="space-y-1.5">
            <label htmlFor="new-user-role" className="block text-sm font-medium text-slate-700">
              Role
            </label>
            <select
              id="new-user-role"
              value={createForm.role}
              onChange={(e) => setCreateForm((f) => ({ ...f, role: e.target.value }))}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 shadow-sm focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20"
            >
              <option value="candidate">Candidate</option>
              <option value="examiner">Examiner</option>
              <option value="admin">Admin</option>
            </select>
          </div>
          <div className="flex items-end">
            <Button type="submit" className="w-full" disabled={creating}>
              {creating ? 'Creating...' : 'Create Account'}
            </Button>
          </div>
        </form>
      </Card>

      {/* Filters + Directory Table */}
      <Card
        title={`User Directory (${pagination.total || users.length})`}
        subtitle="Search, filter, update roles, and manage account status"
        action={
          <Button variant="secondary" size="sm" onClick={loadUsers} disabled={loading}>
            {loading ? 'Refreshing...' : 'Refresh'}
          </Button>
        }
      >
        <div className="mb-4 flex flex-wrap items-center gap-3">
          <input
            type="search"
            value={search}
            onChange={(e) => {
              setPage(1);
              setSearch(e.target.value);
            }}
            placeholder="Search by name or email..."
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-900 sm:w-64"
          />

          <select
            aria-label="Filter by role"
            value={roleFilter}
            onChange={(e) => {
              setPage(1);
              setRoleFilter(e.target.value);
            }}
            className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-700"
          >
            <option value="">All Roles</option>
            <option value="admin">Admin</option>
            <option value="examiner">Examiner</option>
            <option value="candidate">Candidate</option>
          </select>

          <select
            aria-label="Filter by status"
            value={activeFilter}
            onChange={(e) => {
              setPage(1);
              setActiveFilter(e.target.value);
            }}
            className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-700"
          >
            <option value="">All Statuses</option>
            <option value="true">Active</option>
            <option value="false">Inactive</option>
          </select>
        </div>

        {loading ? (
          <div className="flex justify-center py-10">
            <LoadingSpinner label="Loading users..." />
          </div>
        ) : users.length === 0 ? (
          <p className="py-6 text-center text-sm text-slate-500">No users match the current filters.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[700px] text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-xs font-semibold uppercase tracking-wider text-slate-500">
                  <th className="py-2.5 pr-4">User</th>
                  <th className="px-4 py-2.5">Role</th>
                  <th className="px-4 py-2.5">Status</th>
                  <th className="px-4 py-2.5">Last Login</th>
                  <th className="py-2.5 pl-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {users.map((u) => {
                  const isSelf = u.id === user.id;
                  return (
                    <tr key={u.id} className="hover:bg-slate-50/70">
                      <td className="py-3 pr-4">
                        <p className="font-semibold text-slate-900">
                          {u.name} {isSelf && <span className="text-xs text-brand-600">(You)</span>}
                        </p>
                        <p className="text-xs text-slate-500">{u.email}</p>
                      </td>
                      <td className="px-4 py-3">
                        <select
                          aria-label={`Role for ${u.email}`}
                          disabled={isSelf}
                          value={u.role}
                          onChange={(e) => handleRoleChange(u, e.target.value)}
                          className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-800 disabled:opacity-60"
                        >
                          <option value="candidate">candidate</option>
                          <option value="examiner">examiner</option>
                          <option value="admin">admin</option>
                        </select>
                      </td>
                      <td className="px-4 py-3">
                        <Badge tone={u.isActive ? 'success' : 'danger'}>
                          {u.isActive ? 'Active' : 'Inactive'}
                        </Badge>
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-600">
                        {u.lastLoginAt ? formatTimestamp(u.lastLoginAt) : 'Never'}
                      </td>
                      <td className="py-3 pl-4 text-right">
                        <Button
                          size="sm"
                          variant={u.isActive ? 'secondary' : 'primary'}
                          disabled={isSelf}
                          onClick={() => handleStatusToggle(u)}
                        >
                          {u.isActive ? 'Deactivate' : 'Activate'}
                        </Button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {pagination.totalPages > 1 && (
          <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3 text-xs text-slate-600">
            <span>
              Page {pagination.page} of {pagination.totalPages}
            </span>
            <div className="flex gap-2">
              <Button
                size="sm"
                variant="secondary"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
              >
                Previous
              </Button>
              <Button
                size="sm"
                variant="secondary"
                disabled={page >= pagination.totalPages}
                onClick={() => setPage((p) => p + 1)}
              >
                Next
              </Button>
            </div>
          </div>
        )}
      </Card>
    </div>
  );
}
