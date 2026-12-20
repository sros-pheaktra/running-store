import React, { useEffect, useState } from 'react';
import { Link, Navigate } from 'react-router-dom';
import { LogOut, Package, Phone, ShieldCheck, UserCircle2 } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import { api } from '../services/api';
import { OrderRecord } from '../types';
import { ORDER_STATUS_COPY } from '../i18n/orderStatus';

export const Account: React.FC = () => {
  const { user, loading, isAdmin, isStaff, canAccessAdmin, signOut } = useAuth();
  const { t, language } = useLanguage();
  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [loadingOrders, setLoadingOrders] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  useEffect(() => {
    if (!user) return;
    let active = true;
    setLoadingOrders(true);
    setLoadError(null);

    api
      .getMyOrders()
      .then((data) => {
        if (!active) return;
        setOrders(data || []);
      })
      .catch((err: any) => {
        if (!active) return;
        setLoadError(err?.message || t('account.loadOrdersError'));
      })
      .finally(() => {
        if (active) setLoadingOrders(false);
      });

    return () => {
      active = false;
    };
  }, [user, t]);

  if (loading) {
    return (
      <div className="w-full px-4 py-16 text-center text-sm text-stone-500">
        {t('order.checking')}
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/login?redirect=%2Faccount" replace />;
  }

  const displayName =
    (user.user_metadata?.full_name as string | undefined)?.trim() || user.email || '';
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
    if (status === 'FAILED') return 'bg-red-100 text-red-700';
    return 'bg-amber-100 text-amber-800';
  };

  return (
    <div className="w-full px-4 py-10 sm:px-6 lg:px-8">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-3xl font-black tracking-tight text-brand-black">{t('account.title')}</h1>
          <p className="mt-1 text-sm text-stone-600">{t('account.subtitle')}</p>
        </div>
        <button
          type="button"
          onClick={() => signOut()}
          className="inline-flex items-center gap-1.5 rounded-xl border border-stone-300 bg-white px-4 py-2.5 text-xs font-bold text-stone-700 transition hover:bg-stone-50"
        >
          <LogOut className="h-4 w-4" />
          {t('account.signOut')}
        </button>
      </div>

      <div className="mt-7 rounded-2xl border border-stone-200 bg-white p-6">
        <div className="flex flex-wrap items-center gap-4">
          <span className="flex h-12 w-12 items-center justify-center rounded-full bg-stone-900 text-brand-volt">
            <UserCircle2 className="h-6 w-6" />
          </span>
          <div className="min-w-0">
            <div className="text-xs font-bold uppercase tracking-wider text-stone-400">
              {t('account.signedInAs')}
            </div>
            <div className="truncate text-base font-black text-brand-black">{displayName}</div>
            <div className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-stone-500">
              <span>{user.email}</span>
              {displayPhone && (
                <span className="inline-flex items-center gap-1 font-semibold text-stone-700">
                  <Phone className="h-3.5 w-3.5 text-stone-400" />
                  {displayPhone}
                </span>
              )}
              <span
                className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-extrabold ${
                  canAccessAdmin ? 'bg-brand-black text-brand-volt' : 'bg-stone-100 text-stone-700'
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
          {canAccessAdmin && (
            <Link
              to="/admin"
              className="ml-auto rounded-xl bg-brand-black px-4 py-2 text-xs font-extrabold text-brand-volt transition hover:bg-brand-slate"
            >
              {t('nav.admin')}
            </Link>
          )}
        </div>
      </div>

      <div className="mt-8">
        <h2 className="text-lg font-black text-brand-black">{t('account.orderHistory')}</h2>

        {loadingOrders ? (
          <p className="mt-4 text-sm text-stone-500">{t('account.loadingOrders')}</p>
        ) : loadError ? (
          <div className="mt-4 rounded-xl bg-red-50 p-4 text-xs font-semibold text-red-700">
            {loadError}
          </div>
        ) : orders.length === 0 ? (
          <div className="mt-4 rounded-2xl border border-dashed border-stone-300 bg-white p-8 text-center">
            <Package className="mx-auto h-8 w-8 text-stone-400" />
            <h3 className="mt-3 text-sm font-extrabold text-brand-black">{t('account.noOrders')}</h3>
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
                ORDER_STATUS_COPY[order.order_status] || ORDER_STATUS_COPY.PROCESSING;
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
                      <div className="font-black text-brand-black">{order.tran_id}</div>
                      <div className="mt-1 text-xs text-stone-500">
                        {t('account.orderDate')}: {formatDate(order.created_at)}
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`rounded-full px-2.5 py-1 text-[11px] font-extrabold ${paymentBadgeClass(
                          order.payment_status
                        )}`}
                      >
                        {t('account.paymentStatus')}:{' '}
                        {t(`account.payment.${order.payment_status}`)}
                      </span>
                      <span className="rounded-full bg-stone-900 px-2.5 py-1 text-[11px] font-extrabold text-brand-volt">
                        {t(statusCopy.titleKey)}
                      </span>
                    </div>
                  </div>

                  <div className="mt-4 space-y-1.5 border-t border-stone-100 pt-4">
                    {(order.items || []).map((item) => (
                      <div key={item.id} className="flex justify-between gap-4 text-xs">
                        <span className="text-stone-700">
                          {item.quantity}x {item.product_name_snapshot}{' '}
                          <span className="text-stone-400">({item.variant_snapshot})</span>
                        </span>
                        <span className="shrink-0 font-bold text-stone-800">
                          ${(Number(item.unit_price) * item.quantity).toFixed(2)}
                        </span>
                      </div>
                    ))}
                  </div>

                  <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-stone-100 pt-4">
                    <div className="text-sm font-black text-brand-black">
                      {t('account.total')}: ${Number(order.total_amount).toFixed(2)}
                    </div>
                    <Link
                      to={`/order-confirmation/${order.tran_id}`}
                      className="rounded-xl border border-stone-300 px-4 py-2 text-xs font-bold text-stone-700 transition hover:bg-stone-50"
                    >
                      {t('account.viewOrder')}
                    </Link>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
