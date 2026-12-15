import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  CreditCard,
  LayoutDashboard,
  Lock,
  LogOut,
  Mail,
  Package,
  ShieldCheck,
  ShoppingCart,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import { AdminSection } from './admin/types';
import { OverviewSection } from './admin/OverviewSection';
import { CatalogSection } from './admin/CatalogSection';
import { OrdersSection } from './admin/OrdersSection';
import { PaymentsSection } from './admin/PaymentsSection';

const NAV_ITEMS: Array<{
  id: AdminSection;
  label: string;
  hint: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  {
    id: 'overview',
    label: 'Overview',
    hint: 'Revenue, orders & alerts',
    icon: LayoutDashboard,
  },
  {
    id: 'catalog',
    label: 'Catalog & Stock',
    hint: 'Products, uploads & variants',
    icon: Package,
  },
  {
    id: 'orders',
    label: 'Orders',
    hint: 'Filters, snapshots & status',
    icon: ShoppingCart,
  },
  {
    id: 'payments',
    label: 'Payments & Zones',
    hint: 'KHQR re-check & rates',
    icon: CreditCard,
  },
];

export const Admin: React.FC = () => {
  const { user, loading, isAdmin, signIn, signOut } = useAuth();
  const { t } = useLanguage();

  const [section, setSection] = useState<AdminSection>('overview');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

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
      if (result.user?.app_metadata?.role !== 'admin') {
        await signOut();
        setError(t('auth.notAdminError'));
      }
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="mx-auto max-w-md px-4 py-16 text-center text-sm text-stone-500">
        {t('order.checking')}
      </div>
    );
  }

  if (!user) {
    return (
      <div className="mx-auto max-w-md px-4 py-14 sm:px-6">
        <div className="rounded-2xl border border-stone-200 bg-white p-7 shadow-sm">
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

  if (!isAdmin) {
    return (
      <div className="mx-auto max-w-md px-4 py-14 sm:px-6">
        <div className="rounded-2xl border border-stone-200 bg-white p-7 text-center shadow-sm">
          <ShieldCheck className="mx-auto h-10 w-10 text-brand-orange" />
          <h1 className="mt-3 text-xl font-black text-brand-black">
            {t('auth.adminAccessDenied')}
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-stone-600">
            {t('auth.adminAccessDeniedBody')}
          </p>
          <p className="mt-3 text-xs font-semibold text-stone-500">{user.email}</p>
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

  return (
    <div className="min-h-screen bg-stone-100">
      <div className="mx-auto flex max-w-[1600px] flex-col lg:flex-row">
        <aside className="border-b border-stone-200 bg-white lg:sticky lg:top-16 lg:h-[calc(100vh-4rem)] lg:w-64 lg:shrink-0 lg:border-b-0 lg:border-r">
          <div className="flex h-full flex-col p-4">
            <div className="hidden px-2 pb-4 lg:block">
              <div className="text-[10px] font-extrabold uppercase tracking-[0.18em] text-stone-400">
                KHMER PACE
              </div>
              <div className="text-base font-black text-brand-black">Admin Dashboard</div>
            </div>

            <nav
              aria-label="Admin sections"
              className="flex gap-1.5 overflow-x-auto pb-1 lg:flex-col lg:overflow-visible lg:pb-0"
            >
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const active = section === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setSection(item.id)}
                    aria-current={active ? 'page' : undefined}
                    className={`flex shrink-0 items-center gap-2.5 rounded-xl px-3 py-2.5 text-left transition lg:w-full ${
                      active
                        ? 'bg-brand-black text-brand-volt shadow-sm'
                        : 'text-stone-600 hover:bg-stone-100 hover:text-brand-black'
                    }`}
                  >
                    <Icon className="h-4 w-4 shrink-0" />
                    <span className="min-w-0">
                      <span className="block whitespace-nowrap text-xs font-extrabold">
                        {item.label}
                      </span>
                      <span
                        className={`hidden whitespace-nowrap text-[10px] font-medium lg:block ${
                          active ? 'text-stone-300' : 'text-stone-400'
                        }`}
                      >
                        {item.hint}
                      </span>
                    </span>
                  </button>
                );
              })}
            </nav>

            <div className="mt-4 hidden border-t border-stone-100 pt-4 lg:block">
              <div className="px-2">
                <div className="text-[10px] font-extrabold uppercase tracking-wider text-stone-400">
                  Signed in as
                </div>
                <div className="mt-0.5 truncate text-xs font-bold text-stone-800">
                  {user.email}
                </div>
                <div className="mt-1 inline-flex items-center gap-1 rounded-full bg-brand-black px-2 py-0.5 text-[10px] font-extrabold text-brand-volt">
                  <ShieldCheck className="h-3 w-3" />
                  Administrator
                </div>
              </div>
              <button
                type="button"
                onClick={() => void signOut()}
                className="mt-4 inline-flex w-full items-center justify-center gap-1.5 rounded-xl border border-stone-200 px-3 py-2 text-xs font-bold text-stone-600 transition hover:border-stone-400 hover:text-brand-black"
              >
                <LogOut className="h-3.5 w-3.5" />
                {t('auth.signOut')}
              </button>
            </div>

            <div className="mt-3 flex items-center justify-between gap-3 border-t border-stone-100 pt-3 lg:hidden">
              <span className="truncate text-[11px] font-semibold text-stone-500">
                {user.email}
              </span>
              <button
                type="button"
                onClick={() => void signOut()}
                className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-stone-200 px-2.5 py-1.5 text-[11px] font-bold text-stone-600"
              >
                <LogOut className="h-3 w-3" />
                {t('auth.signOut')}
              </button>
            </div>
          </div>
        </aside>

        <main className="min-w-0 flex-1 p-4 sm:p-6 lg:p-8">
          {section === 'overview' && <OverviewSection />}
          {section === 'catalog' && <CatalogSection />}
          {section === 'orders' && <OrdersSection />}
          {section === 'payments' && <PaymentsSection />}
        </main>
      </div>
    </div>
  );
};
