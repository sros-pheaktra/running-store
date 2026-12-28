import React, { useEffect, useRef, useState } from 'react';
import { Link, Navigate, useSearchParams } from 'react-router-dom';
import {
  LogOut,
  MapPin,
  Package,
  Phone,
  ShieldCheck,
  UserCircle2,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import { api } from '../services/api';
import { OrderRecord } from '../types';
import { ORDER_STATUS_COPY } from '../i18n/orderStatus';
import { OrderConfirmation } from './OrderConfirmation';

type AccountTab = 'profile' | 'orders' | 'addresses';

const PAYMENT_STATUS_KEYS = {
  PENDING: 'account.payment.PENDING',
  PENDING_VERIFICATION: 'account.payment.PENDING_VERIFICATION',
  SUBMITTED_FOR_REVIEW: 'account.payment.SUBMITTED_FOR_REVIEW',
  NEEDS_PROOF: 'account.payment.NEEDS_PROOF',
  PAID: 'account.payment.PAID',
  FAILED: 'account.payment.FAILED',
} as const;

export const Account: React.FC = () => {
  const { user, loading, isAdmin, isStaff, canAccessAdmin, signOut } = useAuth();
  const { t, language } = useLanguage();
  const [searchParams, setSearchParams] = useSearchParams();
  const selectedTranId = searchParams.get('order')?.trim() || null;

  const [activeTab, setActiveTab] = useState<AccountTab>('orders');
  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [loadingOrders, setLoadingOrders] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [signingOut, setSigningOut] = useState(false);

  const tRef = useRef(t);
  tRef.current = t;

  const userId = user?.id;

  useEffect(() => {
    if (selectedTranId) {
      setActiveTab('orders');
    }
  }, [selectedTranId]);

  useEffect(() => {
    if (!userId) return;
    let active = true;
    setLoadingOrders(true);
    setLoadError(null);

    api
      .getMyOrders()
      .then((data) => {
        if (!active) return;
        setOrders(Array.isArray(data) ? data : []);
      })
      .catch((err: unknown) => {
        if (!active) return;
        const message =
          err instanceof Error && err.message
            ? err.message
            : tRef.current('account.loadOrdersError');
        setLoadError(message);
      })
      .finally(() => {
        if (active) setLoadingOrders(false);
      });

    return () => {
      active = false;
    };
  }, [userId]);

  const setSelectedOrderParam = (tranId: string | null) => {
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        if (tranId) {
          next.set('order', tranId);
        } else {
          next.delete('order');
        }
        return next;
      },
      { replace: true },
    );
  };

  const handleSignOut = async () => {
    if (signingOut) return;
    setSigningOut(true);
    try {
      await signOut();
    } finally {
      setSigningOut(false);
    }
  };

  if (loading) {
    return (
      <div className="mx-auto max-w-6xl px-4 py-16 text-center text-sm text-stone-500">
        {t('order.checking')}
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/login?redirect=%2Faccount" replace />;
  }

  const displayName =
    (typeof user.user_metadata?.full_name === 'string'
      ? user.user_metadata.full_name.trim()
      : '') ||
    user.email ||
    '';
  const displayPhone = String(user.user_metadata?.phone || '').trim();

  const formatDate = (value: string) => {
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return value;
    return date.toLocaleDateString(language === 'km' ? 'km-KH' : 'en-US', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
    });
  };

  const paymentBadgeClass = (status: string) => {
    if (status === 'PAID') return 'bg-emerald-100 text-emerald-800';
    if (status === 'SUBMITTED_FOR_REVIEW') return 'bg-sky-100 text-sky-800';
    if (status === 'NEEDS_PROOF') return 'bg-orange-100 text-orange-800';
    if (status === 'FAILED') return 'bg-red-100 text-red-700';
    return 'bg-amber-100 text-amber-800';
  };

  const navItems: {
    id: AccountTab;
    label: string;
    icon: React.ReactNode;
    badge?: number;
  }[] = [
    {
      id: 'orders',
      label: t('account.orderHistory'),
      icon: <Package className="h-4 w-4 shrink-0" />,
      badge: !loadingOrders && orders.length > 0 ? orders.length : undefined,
    },
    {
      id: 'profile',
      label: t('account.title'),
      icon: <UserCircle2 className="h-4 w-4 shrink-0" />,
    },
    {
      id: 'addresses',
      label: 'Addresses',
      icon: <MapPin className="h-4 w-4 shrink-0" />,
    },
  ];

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6 sm:py-10 lg:px-8">
      {/* Page Header */}
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-stone-200 pb-6">
        <div>
          <h1 className="text-3xl font-black tracking-tight text-brand-black">
            {t('account.title')}
          </h1>
          <p className="mt-1 text-sm text-stone-600">{t('account.subtitle')}</p>
        </div>
        {canAccessAdmin && (
          <Link
            to="/admin"
            className="inline-flex items-center gap-1.5 rounded-xl bg-brand-black px-4 py-2.5 text-xs font-extrabold text-brand-volt transition hover:bg-brand-slate"
          >
            <ShieldCheck className="h-4 w-4" />
            {t('nav.admin')}
          </Link>
        )}
      </div>

      {/* Main Layout: Sidebar + Content */}
      <div className="mt-6 flex flex-col gap-6 lg:mt-8 lg:flex-row lg:gap-8">
        {/* Sidebar (desktop) / Scrollable Tabs (mobile) */}
        <aside className="lg:w-64 lg:shrink-0">
          <div className="lg:sticky lg:top-28">
            <nav
              aria-label="Account sections"
              className="no-scrollbar flex gap-1.5 overflow-x-auto pb-1 lg:flex-col lg:gap-1 lg:overflow-visible lg:pb-0"
            >
              {navItems.map((item) => {
                const active = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setActiveTab(item.id);
                      if (item.id !== 'orders' && selectedTranId) {
                        setSelectedOrderParam(null);
                      }
                    }}
                    aria-current={active ? 'page' : undefined}
                    className={`inline-flex shrink-0 items-center justify-between gap-2.5 rounded-xl px-3.5 py-2.5 text-left text-sm font-bold transition lg:w-full ${
                      active
                        ? 'bg-brand-black text-brand-volt'
                        : 'text-stone-600 hover:bg-stone-100 hover:text-brand-black'
                    }`}
                  >
                    <span className="inline-flex items-center gap-2.5 whitespace-nowrap">
                      {item.icon}
                      {item.label}
                    </span>
                    {item.badge !== undefined && (
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-extrabold leading-none ${
                          active
                            ? 'bg-brand-volt text-brand-black'
                            : 'bg-stone-200 text-stone-700'
                        }`}
                      >
                        {item.badge}
                      </span>
                    )}
                  </button>
                );
              })}

              <div className="hidden border-t border-stone-200 pt-2 lg:mt-3 lg:block">
                <button
                  type="button"
                  onClick={handleSignOut}
                  disabled={signingOut}
                  className="inline-flex w-full items-center gap-2.5 rounded-xl px-3.5 py-2.5 text-sm font-bold text-red-600 transition hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  <LogOut className="h-4 w-4 shrink-0" />
                  {t('account.signOut')}
                </button>
              </div>
            </nav>
          </div>
        </aside>

        {/* Active Tab Content */}
        <section className="min-w-0 flex-1">
          {/* ORDERS TAB */}
          {activeTab === 'orders' && (
            <div>
              {selectedTranId ? (
                <OrderConfirmation
                  tranId={selectedTranId}
                  embedded
                  onBack={() => setSelectedOrderParam(null)}
                />
              ) : (
                <>
                  <h2 className="text-lg font-black text-brand-black">
                    {t('account.orderHistory')}
                  </h2>

                  {loadingOrders ? (
                    <div className="mt-4 space-y-3" aria-busy="true">
                      <p className="text-sm text-stone-500">
                        {t('account.loadingOrders')}
                      </p>
                      <div className="h-28 animate-pulse rounded-2xl border border-stone-200 bg-stone-100" />
                      <div className="h-28 animate-pulse rounded-2xl border border-stone-200 bg-stone-100" />
                    </div>
                  ) : loadError ? (
                    <div className="mt-4 rounded-xl bg-red-50 p-4 text-xs font-semibold text-red-700">
                      {loadError}
                    </div>
                  ) : orders.length === 0 ? (
                    <div className="mt-4 rounded-2xl border border-dashed border-stone-300 bg-white p-8 text-center">
                      <Package className="mx-auto h-8 w-8 text-stone-400" />
                      <h3 className="mt-3 text-sm font-extrabold text-brand-black">
                        {t('account.noOrders')}
                      </h3>
                      <p className="mx-auto mt-1 max-w-sm text-xs leading-relaxed text-stone-500">
                        {t('account.noOrdersBody')}
                      </p>
                      <Link
                        to="/catalog"
                        className="mt-4 inline-block rounded-xl bg-brand-black px-4 py-2.5 text-xs font-extrabold text-brand-volt transition hover:bg-brand-slate"
                      >
                        {t('cart.explore')}
                      </Link>
                    </div>
                  ) : (
                    <div className="mt-4 space-y-4">
                      {orders.map((order) => {
                        const statusCopy =
                          ORDER_STATUS_COPY[order.order_status] ||
                          ORDER_STATUS_COPY.PENDING_VERIFICATION;
                        const paymentKey =
                          PAYMENT_STATUS_KEYS[
                            order.payment_status as keyof typeof PAYMENT_STATUS_KEYS
                          ];
                        const paymentLabel = paymentKey
                          ? t(paymentKey)
                          : order.payment_status;

                        return (
                          <div
                            key={order.id}
                            className="rounded-2xl border border-stone-200 bg-white p-5"
                          >
                            <div className="flex flex-wrap items-start justify-between gap-3">
                              <div>
                                <div className="text-[11px] font-bold uppercase tracking-wider text-stone-400">
                                  {t('account.orderNumber')}
                                </div>
                                <div className="font-black text-brand-black">
                                  {order.tran_id}
                                </div>
                                <div className="mt-1 text-xs text-stone-500">
                                  {t('account.orderDate')}:{' '}
                                  {formatDate(order.created_at)}
                                </div>
                              </div>
                              <div className="flex flex-wrap items-center gap-2">
                                <span
                                  className={`rounded-full px-2.5 py-1 text-[11px] font-extrabold ${paymentBadgeClass(
                                    order.payment_status,
                                  )}`}
                                >
                                  {t('account.paymentStatus')}: {paymentLabel}
                                </span>
                                <span className="rounded-full bg-stone-900 px-2.5 py-1 text-[11px] font-extrabold text-brand-volt">
                                  {t(statusCopy.titleKey)}
                                </span>
                              </div>
                            </div>

                            <div className="mt-4 space-y-1.5 border-t border-stone-100 pt-4">
                              {(order.items || []).map((item) => (
                                <div
                                  key={item.id}
                                  className="flex justify-between gap-4 text-xs"
                                >
                                  <span className="text-stone-700">
                                    {item.quantity}x {item.product_name_snapshot}{' '}
                                    {item.variant_snapshot && (
                                      <span className="text-stone-400">
                                        ({item.variant_snapshot})
                                      </span>
                                    )}
                                  </span>
                                  <span className="shrink-0 font-bold text-stone-800">
                                    $
                                    {(
                                      Number(item.unit_price || 0) * item.quantity
                                    ).toFixed(2)}
                                  </span>
                                </div>
                              ))}
                            </div>

                            <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-stone-100 pt-4">
                              <div className="text-sm font-black text-brand-black">
                                {t('account.total')}: $
                                {Number(order.total_amount || 0).toFixed(2)}
                              </div>
                              <button
                                type="button"
                                onClick={() => {
                                  setActiveTab('orders');
                                  setSelectedOrderParam(order.tran_id);
                                }}
                                className="rounded-xl border border-stone-300 px-4 py-2 text-xs font-bold text-stone-700 transition hover:bg-stone-50"
                              >
                                {t('account.viewOrder')}
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </>
              )}
            </div>
          )}

          {/* PROFILE TAB */}
          {activeTab === 'profile' && (
            <div className="rounded-2xl border border-stone-200 bg-white p-6">
              <div className="flex flex-wrap items-center gap-4">
                <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-stone-900 text-brand-volt">
                  <UserCircle2 className="h-7 w-7" />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="text-xs font-bold uppercase tracking-wider text-stone-400">
                    {t('account.signedInAs')}
                  </div>
                  <div className="truncate text-lg font-black text-brand-black">
                    {displayName}
                  </div>
                  <span
                    className={`mt-1 inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10px] font-extrabold ${
                      canAccessAdmin
                        ? 'bg-brand-black text-brand-volt'
                        : 'bg-stone-100 text-stone-700'
                    }`}
                  >
                    {canAccessAdmin && <ShieldCheck className="h-3 w-3" />}
                    {isAdmin
                      ? t('account.adminRole')
                      : isStaff
                        ? t('account.staffRole')
                        : t('account.customerRole')}
                  </span>
                </div>
              </div>

              <dl className="mt-6 divide-y divide-stone-100 border-t border-stone-100 text-sm">
                <div className="flex flex-wrap justify-between gap-2 py-3.5">
                  <dt className="font-semibold text-stone-500">Email</dt>
                  <dd className="font-bold text-brand-black">{user.email}</dd>
                </div>
                <div className="flex flex-wrap justify-between gap-2 py-3.5">
                  <dt className="inline-flex items-center gap-1.5 font-semibold text-stone-500">
                    <Phone className="h-3.5 w-3.5 text-stone-400" />
                    Phone
                  </dt>
                  <dd className="font-bold text-brand-black">
                    {displayPhone || 'Not added'}
                  </dd>
                </div>
              </dl>

              <div className="mt-6 border-t border-stone-100 pt-5 lg:hidden">
                <button
                  type="button"
                  onClick={handleSignOut}
                  disabled={signingOut}
                  className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-xs font-bold text-red-600 transition hover:bg-red-100 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  <LogOut className="h-4 w-4" />
                  {t('account.signOut')}
                </button>
              </div>
            </div>
          )}

          {/* ADDRESSES TAB */}
          {activeTab === 'addresses' && (
            <div className="rounded-2xl border border-dashed border-stone-300 bg-white p-8 text-center">
              <MapPin className="mx-auto h-8 w-8 text-stone-400" />
              <h2 className="mt-3 text-sm font-extrabold text-brand-black">
                No saved addresses yet
              </h2>
              <p className="mx-auto mt-1 max-w-sm text-xs leading-relaxed text-stone-500">
                Save your Phnom Penh or province delivery address and landmarks for faster checkout.
              </p>
            </div>
          )}
        </section>
      </div>
    </div>
  );
};