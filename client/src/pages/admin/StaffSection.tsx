import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Loader2,
  Plus,
  Save,
  Search,
  ShieldCheck,
  Trash2,
  UserCheck,
  UserRound,
  UserX,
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
  { value: 'admin', label: 'ADMIN' },
  { value: 'staff', label: 'STAFF' },
  { value: 'customer', label: 'CUSTOMER' },
];

const ASSIGNABLE_ROLE_OPTIONS = ROLE_OPTIONS.filter(
  (option) => option.value !== 'admin',
);

const ROLE_BADGE: Record<RoleValue, string> = {
  admin: 'bg-brand-black text-brand-volt',
  staff: 'bg-violet-100 text-violet-800',
  customer: 'bg-stone-100 text-stone-600',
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
      showToast(`Created account ${getAdminUserLabel(created)}.`);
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
      showToast(`Updated ${getAdminUserLabel(updated)} role to ${nextRole.toUpperCase()}.`);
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
        `Deactivate ${getAdminUserLabel(account)}? They will no longer be able to sign in until reactivated.`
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
      setUsers((prev) =>
        sortUsers(prev.map((u) => (u.id === updated.id ? updated : u)))
      );
      showToast(
        nextActive
          ? `Activated ${getAdminUserLabel(updated)}.`
          : `Deactivated ${getAdminUserLabel(updated)}.`
      );
    } catch (err: any) {
      showToast(err?.message || 'Failed to update account status.', 'error');
    } finally {
      setStatusSavingId(null);
    }
  };

  const handleDeleteUser = async (account: AdminUser) => {
    const confirmed = window.confirm(
      `Delete ${getAdminUserLabel(account)}? This permanently removes the account and cannot be undone.`
    );
    if (!confirmed) return;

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
      showToast(`Deleted ${getAdminUserLabel(account)}.`);
    } catch (err: any) {
      showToast(err?.message || 'Failed to delete account.', 'error');
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-black tracking-tight text-brand-black sm:text-3xl">
            Staff Control
          </h1>
          <p className="mt-1 text-xs font-semibold text-stone-500">
            Create staff/customer accounts, assign roles, or deactivate and remove access. Admin accounts are added only via SQL query.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={openCreateModal}
            className="inline-flex items-center gap-1.5 rounded-xl bg-brand-black px-4 py-2 text-xs font-extrabold text-brand-volt shadow-sm transition hover:bg-brand-slate"
          >
            <Plus className="h-4 w-4" />
            Create User
          </button>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
        <div className="rounded-2xl border border-stone-200 bg-white p-4 sm:p-5">
          <div className="text-[11px] font-extrabold uppercase tracking-wider text-stone-400">
            Total Users
          </div>
          <div className="mt-2 text-2xl font-black text-brand-black">{stats.total}</div>
          {stats.deactivated > 0 && (
            <div className="mt-1 text-[10px] font-bold text-red-600">
              {stats.deactivated} deactivated
            </div>
          )}
        </div>
        <div className="rounded-2xl border border-stone-200 bg-white p-4 sm:p-5">
          <div className="text-[11px] font-extrabold uppercase tracking-wider text-stone-400">
            Admins
          </div>
          <div className="mt-2 text-2xl font-black text-brand-black">{stats.admin}</div>
        </div>
        <div className="rounded-2xl border border-stone-200 bg-white p-4 sm:p-5">
          <div className="text-[11px] font-extrabold uppercase tracking-wider text-stone-400">
            Staff
          </div>
          <div className="mt-2 text-2xl font-black text-violet-700">{stats.staff}</div>
        </div>
        <div className="rounded-2xl border border-stone-200 bg-white p-4 sm:p-5">
          <div className="text-[11px] font-extrabold uppercase tracking-wider text-stone-400">
            Customers
          </div>
          <div className="mt-2 text-2xl font-black text-stone-700">{stats.customer}</div>
        </div>
      </div>

      <div className="rounded-2xl border border-stone-200 bg-white p-4 sm:p-5">
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_auto] lg:items-end">
          <div>
            <label
              className="block text-[11px] font-extrabold uppercase tracking-wider text-stone-400"
              htmlFor="staff-search"
            >
              Search Accounts
            </label>
            <div className="relative mt-2">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-stone-400" />
              <input
                id="staff-search"
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search by name, email, or phone..."
                className="w-full rounded-xl border border-stone-300 bg-white py-2 pl-9 pr-3 text-xs font-semibold text-stone-800 focus:border-brand-black focus:outline-none"
              />
            </div>
          </div>

          <div>
            <span className="block text-[11px] font-extrabold uppercase tracking-wider text-stone-400">
              Role Filter
            </span>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {(
                [
                  { value: 'ALL', label: 'All' },
                  { value: 'admin', label: 'Admin' },
                  { value: 'staff', label: 'Staff' },
                  { value: 'customer', label: 'Customer' },
                ] as const
              ).map((option) => (
                <button
                  key={option.value}
                  type="button"
                  onClick={() => setRoleFilter(option.value)}
                  className={`rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                    roleFilter === option.value
                      ? 'bg-brand-black text-brand-volt'
                      : 'border border-stone-200 bg-white text-stone-600 hover:border-stone-400'
                  }`}
                >
                  {option.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>

      <SectionState
        loading={loading}
        error={error}
        onRetry={() => void loadUsers()}
        empty={!loading && !error && filteredUsers.length === 0}
        emptyTitle="No accounts match these filters"
      >
        <div className="overflow-x-auto rounded-2xl border border-stone-200 bg-white">
          <table className="min-w-full text-left text-xs">
            <thead className="bg-stone-50 text-[11px] font-extrabold uppercase tracking-wider text-stone-500">
              <tr>
                <th className="px-4 py-3 sm:px-5">Account</th>
                <th className="px-4 py-3">Phone</th>
                <th className="px-4 py-3">Current Role</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Last Sign In</th>
                <th className="px-4 py-3 text-right sm:px-5">Actions</th>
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

                return (
                  <tr key={account.id} className="hover:bg-stone-50/70">
                    <td className="px-4 py-3 sm:px-5">
                      <div className="flex items-center gap-3">
                        <span
                          className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full ${
                            account.role === 'admin'
                              ? 'bg-brand-black text-brand-volt'
                              : account.role === 'staff'
                                ? 'bg-violet-100 text-violet-700'
                                : 'bg-stone-100 text-stone-500'
                          }`}
                        >
                          {account.role === 'admin' ? (
                            <ShieldCheck className="h-4 w-4" />
                          ) : account.role === 'staff' ? (
                            <Users className="h-4 w-4" />
                          ) : (
                            <UserRound className="h-4 w-4" />
                          )}
                        </span>
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="max-w-[220px] truncate font-black text-brand-black">
                              {getAdminUserLabel(account)}
                            </span>
                            {isSelf && (
                              <span className="rounded-full bg-brand-volt px-2 py-0.5 text-[10px] font-extrabold text-brand-black">
                                You
                              </span>
                            )}
                          </div>
                          {getAdminUserSecondary(account) && (
                            <div className="max-w-[240px] truncate text-[11px] text-stone-500">
                              {getAdminUserSecondary(account)}
                            </div>
                          )}
                        </div>
                      </div>
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-stone-600">
                      {account.phone || '—'}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3">
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-extrabold ${ROLE_BADGE[account.role]}`}
                      >
                        {ROLE_OPTIONS.find((option) => option.value === account.role)?.label ||
                          account.role.toUpperCase()}
                      </span>
                      <div className="mt-1 max-w-[220px] text-[10px] leading-relaxed text-stone-400">
                        {roleSummary(account.role)}
                      </div>
                    </td>
                    <td className="whitespace-nowrap px-4 py-3">
                      <span
                        className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-extrabold ${
                          account.is_active
                            ? 'bg-emerald-100 text-emerald-800'
                            : 'bg-red-100 text-red-700'
                        }`}
                      >
                        {account.is_active ? 'Active' : 'Deactivated'}
                      </span>
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-stone-600">
                      {account.last_sign_in_at ? formatDateTime(account.last_sign_in_at) : 'Never'}
                    </td>
                    <td className="px-4 py-3 sm:px-5">
                      {isSelf ? (
                        <div className="text-right text-[11px] font-semibold text-stone-400">
                          Your account
                        </div>
                      ) : account.role === 'admin' ? (
                        <div className="text-right text-[11px] font-semibold text-stone-400">
                          Managed via SQL
                        </div>
                      ) : (
                        <div className="flex flex-col items-end gap-2">
                          <div className="flex items-center gap-1.5">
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
                              className="rounded-lg border border-stone-300 bg-white px-2 py-1.5 text-[11px] font-bold text-stone-800 focus:border-brand-black focus:outline-none disabled:opacity-50"
                            >
                              {ASSIGNABLE_ROLE_OPTIONS.map((option) => (
                                <option key={option.value} value={option.value}>
                                  {option.label}
                                </option>
                              ))}
                            </select>
                            <button
                              type="button"
                              onClick={() => void handleSaveRole(account)}
                              disabled={!changed || saving || deleting}
                              className="inline-flex items-center gap-1 rounded-lg bg-brand-black px-2.5 py-1.5 text-[11px] font-bold text-brand-volt transition hover:bg-brand-slate disabled:cursor-not-allowed disabled:opacity-40"
                            >
                              {saving ? (
                                <Loader2 className="h-3 w-3 animate-spin" />
                              ) : (
                                <Save className="h-3 w-3" />
                              )}
                              Save
                            </button>
                          </div>
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => void handleToggleActive(account)}
                              disabled={statusSaving || deleting}
                              className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-[11px] font-bold transition disabled:opacity-50 ${
                                account.is_active
                                  ? 'border-amber-200 bg-white text-amber-700 hover:border-amber-400 hover:bg-amber-50'
                                  : 'border-emerald-200 bg-white text-emerald-700 hover:border-emerald-400 hover:bg-emerald-50'
                              }`}
                            >
                              {statusSaving ? (
                                <Loader2 className="h-3 w-3 animate-spin" />
                              ) : account.is_active ? (
                                <UserX className="h-3 w-3" />
                              ) : (
                                <UserCheck className="h-3 w-3" />
                              )}
                              {account.is_active ? 'Deactivate' : 'Activate'}
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleDeleteUser(account)}
                              disabled={deleting || statusSaving}
                              className="inline-flex items-center gap-1 rounded-lg border border-red-200 bg-white px-2.5 py-1.5 text-[11px] font-bold text-red-600 transition hover:border-red-400 hover:bg-red-50 disabled:opacity-50"
                            >
                              {deleting ? (
                                <Loader2 className="h-3 w-3 animate-spin" />
                              ) : (
                                <Trash2 className="h-3 w-3" />
                              )}
                              Delete
                            </button>
                          </div>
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
          className="fixed inset-0 z-50 flex items-center justify-center bg-brand-black/50 p-4 backdrop-blur-sm"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) closeCreateModal();
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="create-user-title"
            className="flex max-h-[90vh] w-full max-w-lg flex-col overflow-hidden rounded-2xl bg-white shadow-2xl"
          >
            <div className="flex items-center justify-between gap-3 border-b border-stone-200 px-5 py-4 sm:px-6">
              <h2 id="create-user-title" className="text-base font-black text-brand-black">
                Create User
              </h2>
              <button
                type="button"
                onClick={closeCreateModal}
                disabled={creating}
                aria-label="Close create user dialog"
                className="rounded-lg border border-stone-200 bg-white p-1.5 text-stone-500 transition hover:border-stone-400 hover:text-brand-black disabled:opacity-50"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleCreateUser} className="space-y-4 overflow-y-auto p-5 sm:p-6">
              {createError && (
                <div
                  role="alert"
                  className="rounded-xl bg-red-50 px-3 py-2.5 text-xs font-semibold text-red-700"
                >
                  {createError}
                </div>
              )}

              <div>
                <label className="block text-xs font-bold text-stone-700" htmlFor="create-user-name">
                  Full Name (optional)
                </label>
                <input
                  id="create-user-name"
                  type="text"
                  value={createName}
                  onChange={(e) => setCreateName(e.target.value)}
                  placeholder="Sokha Meas"
                  className="mt-1 w-full rounded-xl border border-stone-300 px-3.5 py-2 text-sm focus:border-brand-black focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-bold text-stone-700" htmlFor="create-user-email">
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
                    className="mt-1 w-full rounded-xl border border-stone-300 px-3.5 py-2 text-sm focus:border-brand-black focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-stone-700" htmlFor="create-user-phone">
                    Phone (optional)
                  </label>
                  <input
                    id="create-user-phone"
                    type="tel"
                    value={createPhone}
                    onChange={(e) => setCreatePhone(e.target.value)}
                    placeholder="012 345 678"
                    className="mt-1 w-full rounded-xl border border-stone-300 px-3.5 py-2 text-sm focus:border-brand-black focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label
                    className="block text-xs font-bold text-stone-700"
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
                    placeholder="At least 8 characters"
                    className="mt-1 w-full rounded-xl border border-stone-300 px-3.5 py-2 text-sm focus:border-brand-black focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-stone-700" htmlFor="create-user-role">
                    Role
                  </label>
                  <select
                    id="create-user-role"
                    value={createRole}
                    onChange={(e) => setCreateRole(e.target.value as RoleValue)}
                    className="mt-1 w-full rounded-xl border border-stone-300 bg-white px-3.5 py-2 text-sm focus:border-brand-black focus:outline-none"
                  >
                    {ASSIGNABLE_ROLE_OPTIONS.map((option) => (
                      <option key={option.value} value={option.value}>
                        {option.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <p className="rounded-xl bg-stone-50 px-3 py-2.5 text-[11px] font-semibold leading-relaxed text-stone-500">
                {roleSummary(createRole)} Admin accounts can only be created directly via SQL query.
              </p>

              <div className="flex flex-wrap items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={closeCreateModal}
                  disabled={creating}
                  className="rounded-xl border border-stone-200 px-4 py-2.5 text-xs font-bold text-stone-600 transition hover:bg-stone-50 disabled:opacity-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={creating}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-brand-black px-4 py-2.5 text-xs font-extrabold text-brand-volt transition hover:bg-brand-slate disabled:opacity-50"
                >
                  {creating ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Plus className="h-3.5 w-3.5" />
                  )}
                  Create User
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
