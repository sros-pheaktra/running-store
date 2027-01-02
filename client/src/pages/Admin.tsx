import React, { useCallback, useEffect, useState } from 'react';
import { Link, useMatch, useNavigate, useSearchParams } from 'react-router-dom';
import {
  Boxes,
  ContactRound,
  Images,
  LayoutDashboard,
  Lock,
  LogOut,
  Mail,
  Package,
  Settings,
  ShieldCheck,
  ShoppingBag,
  UserRound,
  Users,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import { normalizeRole, type AppRole } from '../lib/roles';
import { getUserDisplayName } from '../lib/identity';
import { AdminOrder, AdminSection } from './admin/types';
import { adminFetch } from './admin/adminApi';
import { useAdminRealtime } from './admin/useAdminRealtime';
import { OverviewSection } from './admin/OverviewSection';
import { StockSection } from './admin/StockSection';
import { CatalogSection } from './admin/CatalogSection';
import { OrdersSection } from './admin/OrdersSection';
import { OrderDetailSection } from './admin/OrderDetailSection';
import { CustomersSection } from './admin/CustomersSection';
import { StaffSection } from './admin/StaffSection';
import { HomeContentSection } from './admin/HomeContentSection';
import { SettingsSection } from './admin/SettingsSection';
import { ToastProvider } from './admin/Toast';

const AWAITING_PROOF_STATUSES = new Set([
  'PENDING',
  'PENDING_VERIFICATION',
  'SUBMITTED_FOR_REVIEW',
  'NEEDS_PROOF',
]);

const NAV_ITEMS: Array<{
  id: AdminSection;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'stock', label: 'Stock', icon: Boxes },
  { id: 'catalog', label: 'Product', icon: Package },
  { id: 'orders', label: 'Order', icon: ShoppingBag },
  { id: 'customers', label: 'Customers', icon: ContactRound },
  { id: 'content', label: 'Home Content', icon: Images },
  { id: 'staff', label: 'Staff Control', icon: Users },
  { id: 'settings', label: 'Settings', icon: Settings },
];

export const Admin: React.FC = () => {
  const { user, loading, isAdmin, canAccessAdmin, signIn, signOut } = useAuth();
  const { t } = useLanguage();
  const navigate = useNavigate();
  const orderMatch = useMatch('/admin/orders/:orderId');
  const orderId = orderMatch?.params.orderId;
  const [searchParams] = useSearchParams();
  const requestedSection = searchParams.get('section') as AdminSection | null;

  const [section, setSection] = useState<AdminSection | null>(null);
  const [catalogAutoCreate, setCatalogAutoCreate] = useState(false);
  const [stockInitialFilter, setStockInitialFilter] = useState<
    'all' | 'low' | 'out'
  >('all');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pendingProofCount, setPendingProofCount] = useState(0);

  const loadPendingProofCount = useCallback(async () => {
    if (!canAccessAdmin) return;
    try {
      const orders = await adminFetch<AdminOrder[]>('/admin/orders');
      const count = (orders || []).filter(
        (order) =>
          order.order_status !== 'CANCELLED' &&
          AWAITING_PROOF_STATUSES.has(String(order.payment_status || ''))
      ).length;
      setPendingProofCount(count);
    } catch {
      // Non-blocking badge update
    }
  }, [canAccessAdmin]);

  useEffect(() => {
    void loadPendingProofCount();
  }, [loadPendingProofCount]);

  useAdminRealtime({
    channel: 'admin-order-badge',
    tables: ['orders'],
    onUpdate: loadPendingProofCount,
    enabled: Boolean(user && canAccessAdmin),
  });

  const handleAdminLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      const result = await signIn(email, password);
      if (result.error) {
        setError(
          result.error === 'Invalid email or password.'
            ? t('auth.invalidCredentials')
            : result.error
        );
        return;
      }
      const role: AppRole = normalizeRole(result.user?.app_metadata?.role);
      if (role !== 'admin' && role !== 'staff') {
        await signOut();
        setError(t('auth.notAdminError'));
      }
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="w-full px-4 py-16 text-center text-sm text-stone-500">
        {t('order.checking')}
      </div>
    );
  }

  if (!user) {
    return (
      <div className="flex min-h-[calc(100dvh-138px)] w-full items-center justify-center px-4 py-14 sm:px-6 lg:min-h-[calc(100dvh-97px)]">
        <div className="w-full max-w-md rounded-2xl border border-stone-200 bg-white p-7 shadow-sm">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-brand-black text-brand-volt">
            <ShieldCheck className="h-5 w-5" />
          </div>
          <h1 className="mt-4 text-2xl font-black tracking-tight text-brand-black">
            {t('auth.adminTitle')}
          </h1>
          <p className="mt-1.5 text-sm leading-relaxed text-stone-600">
            {t('auth.adminSubtitle')}
          </p>

          {error && (
            <div
              role="alert"
              className="mt-5 rounded-xl bg-red-50 p-3 text-xs font-semibold text-red-700"
            >
              {error}
            </div>
          )}

          <form onSubmit={handleAdminLogin} className="mt-6 space-y-4">
            <div>
              <label className="block text-xs font-bold text-stone-700" htmlFor="admin-email">
                {t('auth.email')}
              </label>
              <div className="relative mt-1">
                <Mail className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-stone-400" />
                <input
                  id="admin-email"
                  type="email"
                  required
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder={t('auth.emailPlaceholder')}
                  className="w-full rounded-xl border border-stone-300 py-2.5 pl-9 pr-3.5 text-sm focus:border-brand-black focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-stone-700" htmlFor="admin-password">
                {t('auth.password')}
              </label>
              <div className="relative mt-1">
                <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-stone-400" />
                <input
                  id="admin-password"
                  type="password"
                  required
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={t('auth.passwordPlaceholder')}
                  className="w-full rounded-xl border border-stone-300 py-2.5 pl-9 pr-3.5 text-sm focus:border-brand-black focus:outline-none"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full rounded-xl bg-brand-black py-3 text-sm font-extrabold text-brand-volt transition hover:bg-brand-slate disabled:opacity-50"
            >
              {submitting ? t('auth.signingIn') : t('auth.signInButton')}
            </button>
          </form>

          <div className="mt-5 text-center">
            <Link
              to="/"
              className="text-xs font-bold text-stone-500 underline underline-offset-2 hover:text-brand-black"
            >
              {t('auth.backToStore')}
            </Link>
          </div>
        </div>
      </div>
    );
  }

  if (!canAccessAdmin) {
    return (
      <div className="flex min-h-[calc(100dvh-138px)] w-full items-center justify-center px-4 py-14 sm:px-6 lg:min-h-[calc(100dvh-97px)]">
        <div className="w-full max-w-md rounded-2xl border border-stone-200 bg-white p-7 text-center shadow-sm">
          <ShieldCheck className="mx-auto h-10 w-10 text-brand-orange" />
          <h1 className="mt-3 text-xl font-black text-brand-black">
            {t('auth.adminAccessDenied')}
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-stone-600">
            {t('auth.adminAccessDeniedBody')}
          </p>
          <p className="mt-3 text-xs font-semibold text-stone-500">
            {getUserDisplayName(user)}
          </p>
          <div className="mt-6 flex flex-col gap-2">
            <button
              type="button"
              onClick={() => void signOut()}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-brand-black py-2.5 text-xs font-extrabold text-brand-volt transition hover:bg-brand-slate"
            >
              <LogOut className="h-4 w-4" />
              {t('auth.signOut')}
            </button>
            <Link
              to="/"
              className="rounded-xl border border-stone-200 py-2.5 text-xs font-bold text-stone-600 transition hover:bg-stone-50"
            >
              {t('auth.backToStore')}
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const visibleNavItems = isAdmin
    ? NAV_ITEMS
    : NAV_ITEMS.filter((item) =>
        ['overview', 'stock', 'catalog', 'orders', 'customers'].includes(item.id)
      );
  const defaultSection: AdminSection = 'overview';
  const requested = requestedSection && visibleNavItems.some((item) => item.id === requestedSection)
    ? requestedSection
    : null;
  const activeSection = orderId
    ? 'orders'
    : section && visibleNavItems.some((item) => item.id === section)
      ? section
      : requested || defaultSection;

  const goToSection = (
    target: AdminSection,
    options?: { createProduct?: boolean; stockFilter?: 'all' | 'low' | 'out' }
  ) => {
    setSection(target);
    setCatalogAutoCreate(Boolean(options?.createProduct));
    setStockInitialFilter(options?.stockFilter || 'all');
    if (orderId) navigate('/admin');
  };

  return (
    <ToastProvider>
      <div className="bg-stone-100 lg:h-[calc(100dvh-98px)] lg:overflow-hidden">
      <div className="flex w-full flex-col lg:h-full lg:flex-row">
        <aside className="border-b border-stone-200 bg-white lg:h-full lg:w-64 lg:shrink-0 lg:overflow-y-auto lg:border-b-0 lg:border-r">
          <div className="flex h-full flex-col p-4">

            <nav
              aria-label="Admin sections"
              className="flex gap-1.5 overflow-x-auto pb-1 lg:flex-col lg:overflow-visible lg:pb-0"
            >
              {visibleNavItems.map((item) => {
                const Icon = item.icon;
                const active = activeSection === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => goToSection(item.id)}
                    aria-current={active ? 'page' : undefined}
                    className={`flex shrink-0 items-center gap-2.5 rounded-xl px-3 py-2.5 text-left transition lg:w-full ${
                      active
                        ? 'bg-brand-black text-brand-volt shadow-sm'
                        : 'text-stone-600 hover:bg-stone-100 hover:text-brand-black'
                    }`}
                  >
                    <Icon className="h-4 w-4 shrink-0" />
                    <span className="whitespace-nowrap text-xs font-extrabold">
                      {item.label}
                    </span>
                    {item.id === 'orders' && pendingProofCount > 0 && (
                      <span
                        aria-label={`${pendingProofCount} orders awaiting payment proof`}
                        className={`ml-auto inline-flex min-w-[20px] items-center justify-center rounded-full px-1.5 py-0.5 text-[10px] font-black leading-none ${
                          active
                            ? 'bg-brand-volt text-brand-black'
                            : 'bg-brand-orange text-white'
                        }`}
                      >
                        {pendingProofCount}
                      </span>
                    )}
                  </button>
                );
              })}
            </nav>

            <div className="mt-4 lg:mt-auto lg:pt-4">
              <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2.5">
                <Link
                  to="/account"
                  className="flex min-w-0 items-center gap-2 rounded-lg transition hover:opacity-75"
                  title={t('nav.account')}
                >
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-white text-stone-500 ring-1 ring-stone-200">
                    <UserRound className="h-4 w-4" />
                  </span>
                  <span className="truncate text-xs font-extrabold text-brand-black">
                    {getUserDisplayName(user)}
                  </span>
                </Link>
                <button
                  type="button"
                  onClick={() => void signOut()}
                  className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-brand-black px-3 py-1.5 text-[11px] font-extrabold text-brand-volt transition hover:bg-brand-slate"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  {t('auth.signOut')}
                </button>
              </div>
            </div>
          </div>
        </aside>

        <main className="min-w-0 flex-1 p-4 sm:p-6 lg:overflow-y-auto lg:p-8">
          {orderId ? (
            <OrderDetailSection
              orderId={orderId}
              canManagePayments={isAdmin}
              canCancelOrders={isAdmin}
            />
          ) : (
            <>
              {activeSection === 'overview' && (
                <OverviewSection
                  onNavigateSection={goToSection}
                  canManagePayments={isAdmin}
                  canManageContent={isAdmin}
                />
              )}
              {activeSection === 'stock' && (
                <StockSection
                  canManageVariants={isAdmin}
                  initialFilter={stockInitialFilter}
                />
              )}
              {activeSection === 'catalog' && (
                <CatalogSection autoCreate={catalogAutoCreate} />
              )}
              {activeSection === 'orders' && (
                <OrdersSection
                  canManagePayments={isAdmin}
                  canCancelOrders={isAdmin}
                />
              )}
              {activeSection === 'customers' && <CustomersSection />}
              {activeSection === 'content' && isAdmin && <HomeContentSection />}
              {activeSection === 'staff' && isAdmin && <StaffSection />}
              {activeSection === 'settings' && isAdmin && <SettingsSection />}
            </>
          )}
        </main>
      </div>
      </div>
    </ToastProvider>
  );
};
