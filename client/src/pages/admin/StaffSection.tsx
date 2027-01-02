import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Loader2,
  Plus,
  Search,
  ShieldCheck,
  Trash2,
  UserRound,
  Users,
  X,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { adminFetch } from './adminApi';
import { AdminUser } from './types';
import { SectionState, formatDateTime } from './AdminBadges';
import { useAdminRealtime } from './useAdminRealtime';
import { useToast } from './Toast';
import {
  TELEGRAM_USER_FALLBACK,
  formatTelegramUsername,
  normalizeRealEmail,
} from '../../lib/identity';

function getAdminUserTelegramIdentity(account: AdminUser): string {
  const username =
    formatTelegramUsername(account.telegram_username) ||
    (account.telegram_identity &&
    account.telegram_identity !== TELEGRAM_USER_FALLBACK
      ? formatTelegramUsername(account.telegram_identity)
      : null);
  return (
    username ||
    (account.is_telegram_user ||
    account.telegram_identity === TELEGRAM_USER_FALLBACK
      ? TELEGRAM_USER_FALLBACK
      : '')
  );
}

function getAdminUserRealEmail(account: AdminUser): string {
  return (
    normalizeRealEmail(account.receipt_email) ||
    normalizeRealEmail(account.email) ||
    ''
  );
}

function getAdminUserLabel(account: AdminUser): string {
  return (
    account.full_name ||
    getAdminUserTelegramIdentity(account) ||
    getAdminUserRealEmail(account) ||
    'Account'
  );
}

function getAdminUserSecondary(account: AdminUser): string {
  return Array.from(
    new Set(
      [getAdminUserTelegramIdentity(account), getAdminUserRealEmail(account)].filter(
        Boolean
      )
    )
  ).join(' · ');
}

type RoleValue = AdminUser['role'];
type RoleFilter = 'ALL' | RoleValue;

const ROLE_OPTIONS: Array<{ value: RoleValue; label: string }> = [
  { value: 'admin', label: 'Admin' },
  { value: 'staff', label: 'Staff' },
  { value: 'customer', label: 'Customer' },
];

const ASSIGNABLE_ROLE_OPTIONS = ROLE_OPTIONS.filter(
  (option) => option.value !== 'admin'
);

const ROLE_TEXT: Record<RoleValue, string> = {
  admin: 'text-brand-black font-semibold',
  staff: 'text-violet-700 font-medium',
  customer: 'text-stone-500 font-medium',
};

const ROLE_ORDER: Record<RoleValue, number> = { admin: 0, staff: 1, customer: 2 };

function sortUsers(list: AdminUser[]): AdminUser[] {
  return [...list].sort((a, b) => {
    const diff = ROLE_ORDER[a.role] - ROLE_ORDER[b.role];
    if (diff !== 0) return diff;
    return getAdminUserLabel(a).localeCompare(getAdminUserLabel(b));
  });
}

function roleSummary(role: RoleValue): string {
  if (role === 'admin') return 'Managed directly via SQL query.';
  if (role === 'staff') return 'Orders and stock access only.';
  return 'Storefront shopping and personal order history.';
}

export const StaffSection: React.FC = () => {
  const { user: currentUser } = useAuth();
  const { showToast } = useToast();

  const [users, setUsers] = useState<AdminUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState<RoleFilter>('ALL');
  const [drafts, setDrafts] = useState<Record<string, RoleValue>>({});
  const [savingId, setSavingId] = useState<string | null>(null);
  const [statusSavingId, setStatusSavingId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  // Create user modal
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [createName, setCreateName] = useState('');
  const [createEmail, setCreateEmail] = useState('');
  const [createPhone, setCreatePhone] = useState('');
  const [createPassword, setCreatePassword] = useState('');
  const [createRole, setCreateRole] = useState<RoleValue>('staff');
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);

  const loadUsers = useCallback(async (showLoader = true) => {
    if (showLoader) {
      setLoading(true);
      setError(null);
    }
    try {
      const data = await adminFetch<AdminUser[]>('/admin/users');
      const nextUsers = sortUsers(data || []);
      setUsers(nextUsers);
      if (showLoader) {
        setError(null);
        setDrafts({});
      } else {
        setDrafts((prev) => {
          const validIds = new Set(nextUsers.map((u) => u.id));
          let changed = false;
          const next = { ...prev };
          for (const [id, role] of Object.entries(prev)) {
            const match = nextUsers.find((u) => u.id === id);
            if (!validIds.has(id) || match?.role === role) {
              delete next[id];
              changed = true;
            }
          }
          return changed ? next : prev;
        });
      }
    } catch (err: any) {
      if (showLoader) {
        setError(err?.message || 'Failed to load user accounts.');
      }
    } finally {
      if (showLoader) setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadUsers(true);
  }, [loadUsers]);

  // auth.users is not exposed via Supabase postgres_changes, so sync via polling + focus/visibility
  useAdminRealtime({
    channel: 'staff',
    onUpdate: () => loadUsers(false),
  });

  const stats = useMemo(
    () => ({
      admin: users.filter((u) => u.role === 'admin').length,
      staff: users.filter((u) => u.role === 'staff').length,
      customer: users.filter((u) => u.role === 'customer').length,
      total: users.length,
      deactivated: users.filter((u) => !u.is_active).length,
    }),
    [users]
  );

  const filteredUsers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return users.filter((u) => {
      if (roleFilter !== 'ALL' && u.role !== roleFilter) return false;
      if (!q) return true;
      return [
        getAdminUserLabel(u),
        getAdminUserSecondary(u),
        getAdminUserRealEmail(u),
        u.full_name,
        u.phone,
      ].some((value) => String(value || '').toLowerCase().includes(q));
    });
  }, [users, search, roleFilter]);

  const draftRole = (user: AdminUser): RoleValue => drafts[user.id] ?? user.role;
  const isDirty = (user: AdminUser) => draftRole(user) !== user.role;

  const resetCreateForm = () => {
    setCreateName('');
    setCreateEmail('');
    setCreatePhone('');
    setCreatePassword('');
    setCreateRole('staff');
    setCreateError(null);
  };

  const openCreateModal = () => {
    resetCreateForm();
    setIsCreateOpen(true);
  };

  const closeCreateModal = () => {
    if (creating) return;
    setIsCreateOpen(false);
    resetCreateForm();
  };

  useEffect(() => {
    if (!isCreateOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !creating) {
        setIsCreateOpen(false);
        resetCreateForm();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isCreateOpen, creating]);

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreateError(null);

    const email = createEmail.trim().toLowerCase();
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      setCreateError('Please enter a valid email address.');
      return;
    }
    if (createPassword.length < 8) {
      setCreateError('Password must be at least 8 characters.');
      return;
    }

    setCreating(true);
    try {
      const created = await adminFetch<AdminUser>('/admin/users', {
        method: 'POST',
        body: JSON.stringify({
          full_name: createName.trim(),
          email,
          phone: createPhone.trim(),
          password: createPassword,
          role: createRole,
        }),
      });
      setUsers((prev) => sortUsers([created, ...prev.filter((u) => u.id !== created.id)]));
      showToast(`Created ${getAdminUserLabel(created)}`);
      setIsCreateOpen(false);
      resetCreateForm();
    } catch (err: any) {
      setCreateError(err?.message || 'Failed to create user.');
    } finally {
      setCreating(false);
    }
  };

  const handleSaveRole = async (user: AdminUser) => {
    const nextRole = draftRole(user);
    if (nextRole === user.role) return;

    setSavingId(user.id);
    try {
      const updated = await adminFetch<AdminUser>(`/admin/users/${user.id}/role`, {
        method: 'PATCH',
        body: JSON.stringify({ role: nextRole }),
      });
      setUsers((prev) => sortUsers(prev.map((u) => (u.id === updated.id ? updated : u))));
      setDrafts((prev) => {
        const next = { ...prev };
        delete next[user.id];
        return next;
      });
      showToast(`Updated ${getAdminUserLabel(updated)} to ${nextRole}`);
    } catch (err: any) {
      showToast(err?.message || 'Failed to update user role.', 'error');
    } finally {
      setSavingId(null);
    }
  };

  const handleToggleActive = async (account: AdminUser) => {
    const nextActive = !account.is_active;
    if (
      !nextActive &&
      !window.confirm(
        `Deactivate ${getAdminUserLabel(account)}? They will no longer be able to sign in.`
      )
    ) {
      return;
    }

    setStatusSavingId(account.id);
    try {
      const updated = await adminFetch<AdminUser>(`/admin/users/${account.id}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ active: nextActive }),
      });
      setUsers((prev) => sortUsers(prev.map((u) => (u.id === updated.id ? updated : u))));
      showToast(
        nextActive
          ? `Activated ${getAdminUserLabel(updated)}`
          : `Deactivated ${getAdminUserLabel(updated)}`
      );
    } catch (err: any) {
      showToast(err?.message || 'Failed to update account status.', 'error');
    } finally {
      setStatusSavingId(null);
    }
  };

  const handleDeleteUser = async (account: AdminUser) => {
    if (
      !window.confirm(
        `Delete ${getAdminUserLabel(account)}? This cannot be undone.`
      )
    ) {
      return;
    }

    setDeletingId(account.id);
    try {
      await adminFetch<{ id: string }>(`/admin/users/${account.id}`, {
        method: 'DELETE',
      });
      setUsers((prev) => prev.filter((u) => u.id !== account.id));
      setDrafts((prev) => {
        const next = { ...prev };
        delete next[account.id];
        return next;
      });
      showToast(`Deleted ${getAdminUserLabel(account)}`);
    } catch (err: any) {
      showToast(err?.message || 'Failed to delete account.', 'error');
    } finally {
      setDeletingId(null);
    }
  };

  const tabs: Array<{ value: RoleFilter; label: string; count: number }> = [
    { value: 'ALL', label: 'All', count: stats.total },
    { value: 'admin', label: 'Admin', count: stats.admin },
    { value: 'staff', label: 'Staff', count: stats.staff },
    { value: 'customer', label: 'Customer', count: stats.customer },
  ];

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-baseline justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-brand-black">Staff Control</h1>
          <p className="mt-1 text-xs text-stone-500">
            {stats.total} accounts · {stats.admin} admin · {stats.staff} staff · {stats.customer} customer
            {stats.deactivated > 0 ? ` · ${stats.deactivated} deactivated` : ''}
          </p>
        </div>
        <button
          type="button"
          onClick={openCreateModal}
          className="inline-flex items-center gap-1.5 rounded-lg bg-brand-black px-3.5 py-2 text-xs font-medium text-white transition hover:bg-stone-800"
        >
          <Plus className="h-3.5 w-3.5" />
          New user
        </button>
      </div>

      {/* Search + underline filter tabs */}
      <div className="space-y-4">
        <div className="relative">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-stone-400"
            aria-hidden="true"
          />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search name, email, or phone..."
            aria-label="Search accounts"
            className="h-10 w-full rounded-lg border border-stone-200 bg-white pl-9 pr-9 text-sm text-brand-black transition placeholder:text-stone-400 focus:border-brand-black focus:outline-none"
          />
          {search && (
            <button
              type="button"
              onClick={() => setSearch('')}
              aria-label="Clear search"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-stone-400 hover:text-brand-black"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>

        <div className="flex items-center justify-between border-b border-stone-200">
          <div className="flex gap-5">
            {tabs.map((tab) => {
              const active = roleFilter === tab.value;
              return (
                <button
                  key={tab.value}
                  type="button"
                  onClick={() => setRoleFilter(tab.value)}
                  className={`-mb-px border-b-2 pb-2.5 text-xs font-medium transition ${
                    active
                      ? 'border-brand-black text-brand-black'
                      : 'border-transparent text-stone-500 hover:text-brand-black'
                  }`}
                >
                  {tab.label}
                  <span className="ml-1.5 text-stone-400">{tab.count}</span>
                </button>
              );
            })}
          </div>
          <span className="pb-2.5 text-xs text-stone-400">{filteredUsers.length}</span>
        </div>
      </div>

      <SectionState
        loading={loading}
        error={error}
        onRetry={() => void loadUsers()}
        empty={!loading && !error && filteredUsers.length === 0}
        emptyTitle="No accounts match these filters"
      >
        <div className="overflow-x-auto rounded-xl border border-stone-200/80 bg-white">
          <table className="min-w-full text-left text-xs">
            <thead className="border-b border-stone-100 text-[11px] font-medium text-stone-400">
              <tr>
                <th className="px-5 py-3">Account</th>
                <th className="hidden px-3 py-3 md:table-cell">Phone</th>
                <th className="px-3 py-3">Role</th>
                <th className="px-3 py-3">Status</th>
                <th className="hidden px-3 py-3 lg:table-cell">Last sign in</th>
                <th className="px-5 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100">
              {filteredUsers.map((account) => {
                const isSelf = currentUser?.id === account.id;
                const selectedRole = draftRole(account);
                const changed = isDirty(account);
                const saving = savingId === account.id;
                const statusSaving = statusSavingId === account.id;
                const deleting = deletingId === account.id;
                const secondary = getAdminUserSecondary(account);

                return (
                  <tr key={account.id} className="hover:bg-stone-50/60">
                    <td className="px-5 py-3">
                      <div className="flex items-center gap-3">
                        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-stone-100 text-stone-600">
                          {account.role === 'admin' ? (
                            <ShieldCheck className="h-4 w-4" />
                          ) : account.role === 'staff' ? (
                            <Users className="h-4 w-4" />
                          ) : (
                            <UserRound className="h-4 w-4" />
                          )}
                        </span>
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span className="max-w-[220px] truncate font-medium text-brand-black">
                              {getAdminUserLabel(account)}
                            </span>
                            {isSelf && (
                              <span className="text-[10px] font-medium text-stone-400">
                                (you)
                              </span>
                            )}
                          </div>
                          {secondary && (
                            <div className="max-w-[240px] truncate text-[11px] text-stone-400">
                              {secondary}
                            </div>
                          )}
                        </div>
                      </div>
                    </td>

                    <td className="hidden whitespace-nowrap px-3 py-3 text-stone-500 md:table-cell">
                      {account.phone || '—'}
                    </td>

                    <td className="whitespace-nowrap px-3 py-3">
                      <span className={ROLE_TEXT[account.role]}>
                        {ROLE_OPTIONS.find((o) => o.value === account.role)?.label || account.role}
                      </span>
                    </td>

                    <td className="whitespace-nowrap px-3 py-3">
                      <span
                        className={`inline-flex items-center gap-1.5 text-[11px] font-medium ${
                          account.is_active ? 'text-stone-700' : 'text-red-600'
                        }`}
                      >
                        <span
                          className={`h-1.5 w-1.5 rounded-full ${
                            account.is_active ? 'bg-emerald-500' : 'bg-red-500'
                          }`}
                        />
                        {account.is_active ? 'Active' : 'Inactive'}
                      </span>
                    </td>

                    <td className="hidden whitespace-nowrap px-3 py-3 text-stone-400 lg:table-cell">
                      {account.last_sign_in_at ? formatDateTime(account.last_sign_in_at) : 'Never'}
                    </td>

                    <td className="whitespace-nowrap px-5 py-3 text-right">
                      {isSelf || account.role === 'admin' ? (
                        <span className="text-[11px] text-stone-400">
                          {isSelf ? 'Current session' : 'SQL only'}
                        </span>
                      ) : (
                        <div className="inline-flex items-center justify-end gap-2">
                          <select
                            aria-label={`Role for ${getAdminUserLabel(account)}`}
                            value={selectedRole}
                            disabled={saving || deleting}
                            onChange={(e) =>
                              setDrafts((prev) => ({
                                ...prev,
                                [account.id]: e.target.value as RoleValue,
                              }))
                            }
                            className="rounded-md border border-stone-200 bg-white px-2 py-1 text-[11px] font-medium text-stone-800 focus:border-brand-black focus:outline-none disabled:opacity-50"
                          >
                            {ASSIGNABLE_ROLE_OPTIONS.map((option) => (
                              <option key={option.value} value={option.value}>
                                {option.label}
                              </option>
                            ))}
                          </select>

                          {changed && (
                            <button
                              type="button"
                              onClick={() => void handleSaveRole(account)}
                              disabled={saving || deleting}
                              className="inline-flex items-center gap-1 rounded-md bg-brand-black px-2.5 py-1 text-[11px] font-medium text-white transition hover:bg-stone-800 disabled:opacity-50"
                            >
                              {saving && <Loader2 className="h-3 w-3 animate-spin" />}
                              Save
                            </button>
                          )}

                          <button
                            type="button"
                            onClick={() => void handleToggleActive(account)}
                            disabled={statusSaving || deleting}
                            className="rounded-md px-2 py-1 text-[11px] font-medium text-stone-500 transition hover:bg-stone-100 hover:text-brand-black disabled:opacity-50"
                          >
                            {statusSaving ? '...' : account.is_active ? 'Deactivate' : 'Activate'}
                          </button>

                          <button
                            type="button"
                            onClick={() => void handleDeleteUser(account)}
                            disabled={deleting || statusSaving}
                            aria-label={`Delete ${getAdminUserLabel(account)}`}
                            className="rounded-md p-1 text-stone-400 transition hover:bg-red-50 hover:text-red-600 disabled:opacity-50"
                          >
                            {deleting ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            ) : (
                              <Trash2 className="h-3.5 w-3.5" />
                            )}
                          </button>
                        </div>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </SectionState>

      {isCreateOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 backdrop-blur-xs"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) closeCreateModal();
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="create-user-title"
            className="flex max-h-[90vh] w-full max-w-md flex-col overflow-hidden rounded-xl border border-stone-200 bg-white shadow-xl"
          >
            <div className="flex items-center justify-between border-b border-stone-100 px-5 py-4">
              <h2 id="create-user-title" className="text-sm font-semibold text-brand-black">
                New user
              </h2>
              <button
                type="button"
                onClick={closeCreateModal}
                disabled={creating}
                aria-label="Close create user dialog"
                className="rounded-md p-1 text-stone-400 transition hover:text-brand-black disabled:opacity-50"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleCreateUser} className="space-y-4 overflow-y-auto p-5">
              {createError && (
                <div
                  role="alert"
                  className="rounded-lg bg-red-50 px-3 py-2 text-xs text-red-700"
                >
                  {createError}
                </div>
              )}

              <div>
                <label className="block text-xs font-medium text-stone-600" htmlFor="create-user-name">
                  Full name
                </label>
                <input
                  id="create-user-name"
                  type="text"
                  value={createName}
                  onChange={(e) => setCreateName(e.target.value)}
                  placeholder="Sokha Meas"
                  className="mt-1 w-full rounded-lg border border-stone-200 px-3 py-2 text-sm focus:border-brand-black focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-medium text-stone-600" htmlFor="create-user-email">
                    Email
                  </label>
                  <input
                    id="create-user-email"
                    type="email"
                    required
                    autoComplete="off"
                    value={createEmail}
                    onChange={(e) => setCreateEmail(e.target.value)}
                    placeholder="staff@glit.com"
                    className="mt-1 w-full rounded-lg border border-stone-200 px-3 py-2 text-sm focus:border-brand-black focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-stone-600" htmlFor="create-user-phone">
                    Phone
                  </label>
                  <input
                    id="create-user-phone"
                    type="tel"
                    value={createPhone}
                    onChange={(e) => setCreatePhone(e.target.value)}
                    placeholder="012 345 678"
                    className="mt-1 w-full rounded-lg border border-stone-200 px-3 py-2 text-sm focus:border-brand-black focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label
                    className="block text-xs font-medium text-stone-600"
                    htmlFor="create-user-password"
                  >
                    Password
                  </label>
                  <input
                    id="create-user-password"
                    type="password"
                    required
                    minLength={8}
                    autoComplete="new-password"
                    value={createPassword}
                    onChange={(e) => setCreatePassword(e.target.value)}
                    placeholder="Min. 8 characters"
                    className="mt-1 w-full rounded-lg border border-stone-200 px-3 py-2 text-sm focus:border-brand-black focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-stone-600" htmlFor="create-user-role">
                    Role
                  </label>
                  <select
                    id="create-user-role"
                    value={createRole}
                    onChange={(e) => setCreateRole(e.target.value as RoleValue)}
                    className="mt-1 w-full rounded-lg border border-stone-200 bg-white px-3 py-2 text-sm focus:border-brand-black focus:outline-none"
                  >
                    {ASSIGNABLE_ROLE_OPTIONS.map((option) => (
                      <option key={option.value} value={option.value}>
                        {option.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <p className="text-[11px] text-stone-400">
                {roleSummary(createRole)} Admin accounts are created via SQL.
              </p>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={closeCreateModal}
                  disabled={creating}
                  className="rounded-lg px-3.5 py-2 text-xs font-medium text-stone-600 transition hover:bg-stone-100 disabled:opacity-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={creating}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-brand-black px-4 py-2 text-xs font-medium text-white transition hover:bg-stone-800 disabled:opacity-50"
                >
                  {creating && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  Create
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};