import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ExternalLink,
  Mail,
  MessageCircle,
  Phone,
  Search,
  UserRound,
  X,
} from 'lucide-react';
import { adminFetch } from './adminApi';
import { AdminCustomer } from './types';
import {
  OrderStatusBadge,
  PaymentStatusBadge,
  SectionState,
  formatDateTime,
  formatUsd,
} from './AdminBadges';
import { useAdminRealtime } from './useAdminRealtime';
import {
  TELEGRAM_USER_FALLBACK,
  formatTelegramUsername,
  normalizeRealEmail,
} from '../../lib/identity';

type CustomerFilter = 'ALL' | 'REPEAT' | 'TELEGRAM';

function getTelegramHandle(customer: AdminCustomer): string | null {
  return (
    formatTelegramUsername(customer.telegram_username) ||
    (customer.telegram_identity && customer.telegram_identity !== TELEGRAM_USER_FALLBACK
      ? formatTelegramUsername(customer.telegram_identity)
      : null)
  );
}

export const CustomersSection: React.FC = () => {
  const [customers, setCustomers] = useState<AdminCustomer[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [filter, setFilter] = useState<CustomerFilter>('ALL');

  const loadCustomers = useCallback(async (showLoader = true) => {
    if (showLoader) {
      setLoading(true);
      setError(null);
    }
    try {
      const data = await adminFetch<AdminCustomer[]>('/admin/customers');
      setCustomers(data || []);
      if (showLoader) setError(null);
    } catch (err: any) {
      if (showLoader) {
        setError(err?.message || 'Failed to load customers.');
      }
    } finally {
      if (showLoader) setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadCustomers(true);
  }, [loadCustomers]);

  useAdminRealtime({
    channel: 'customers',
    tables: ['orders'],
    onUpdate: () => loadCustomers(false),
  });

  const stats = useMemo(() => {
    const repeatCount = customers.filter((c) => c.orders_count >= 2).length;
    const telegramCount = customers.filter(
      (c) => Boolean(getTelegramHandle(c)) || c.is_telegram_user
    ).length;
    return {
      total: customers.length,
      repeatCount,
      telegramCount,
    };
  }, [customers]);

  const filteredCustomers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return customers.filter((customer) => {
      const handle = getTelegramHandle(customer);
      if (filter === 'REPEAT' && customer.orders_count < 2) return false;
      if (filter === 'TELEGRAM' && !handle && !customer.is_telegram_user) return false;

      if (!q) return true;
      const email = normalizeRealEmail(customer.customer_email) || '';
      const orderIds = customer.recent_orders.map((o) => o.tran_id).join(' ');
      return [
        customer.customer_name,
        customer.customer_phone,
        email,
        handle || '',
        customer.telegram_identity || '',
        orderIds,
      ].some((val) => String(val || '').toLowerCase().includes(q));
    });
  }, [customers, searchQuery, filter]);

  const filterTabs: Array<{ value: CustomerFilter; label: string; count: number }> = [
    { value: 'ALL', label: 'All', count: stats.total },
    { value: 'REPEAT', label: 'Repeat', count: stats.repeatCount },
    { value: 'TELEGRAM', label: 'Telegram', count: stats.telegramCount },
  ];

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-brand-black">Customers</h1>
          <p className="mt-1 text-xs text-stone-500">
            Runner directory from order history.
          </p>
        </div>
        <p className="text-xs text-stone-400">
          {stats.total} total · {stats.repeatCount} repeat
        </p>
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
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search name, phone, @handle, or order ID..."
            aria-label="Search customers"
            className="h-10 w-full rounded-lg border border-stone-200 bg-white pl-9 pr-9 text-sm text-brand-black transition placeholder:text-stone-400 focus:border-brand-black focus:outline-none"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              aria-label="Clear search"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-stone-400 hover:text-brand-black"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          )}
        </div>

        <div className="flex items-center justify-between border-b border-stone-200">
          <div className="flex gap-5">
            {filterTabs.map((tab) => {
              const active = filter === tab.value;
              return (
                <button
                  key={tab.value}
                  type="button"
                  onClick={() => setFilter(tab.value)}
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
          <span className="pb-2.5 text-xs text-stone-400">
            {filteredCustomers.length}
          </span>
        </div>
      </div>

      <SectionState
        loading={loading}
        error={error}
        onRetry={() => void loadCustomers(true)}
        empty={!loading && !error && filteredCustomers.length === 0}
        emptyTitle="No customers match your filter"
        emptyBody="Customer profiles appear automatically as orders are placed."
      >
        <div className="space-y-3">
          {filteredCustomers.map((customer) => {
            const handle = getTelegramHandle(customer);
            const email = normalizeRealEmail(customer.customer_email);
            const isRepeat = customer.orders_count >= 2;
            const telegramHref = handle
              ? `https://t.me/${encodeURIComponent(handle.replace(/^@/, ''))}`
              : null;

            return (
              <article
                key={customer.customer_key}
                className="rounded-xl border border-stone-200/80 bg-white px-5 py-4"
              >
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2.5">
                      <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-stone-100 text-stone-500">
                        <UserRound className="h-3.5 w-3.5" />
                      </span>
                      <h2 className="text-sm font-semibold text-brand-black">
                        {customer.customer_name}
                      </h2>
                      <span className="text-xs text-stone-400">
                        {customer.orders_count}{' '}
                        {customer.orders_count === 1 ? 'order' : 'orders'}
                        {isRepeat ? ' · repeat' : ''}
                      </span>
                    </div>

                    <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 pl-9 text-xs text-stone-500">
                      {customer.customer_phone && (
                        <a
                          href={`tel:${customer.customer_phone}`}
                          className="inline-flex items-center gap-1 tabular-nums transition hover:text-brand-black"
                        >
                          <Phone className="h-3 w-3 text-stone-400" />
                          {customer.customer_phone}
                        </a>
                      )}
                      {telegramHref ? (
                        <a
                          href={telegramHref}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-stone-700 transition hover:text-brand-black"
                        >
                          <MessageCircle className="h-3 w-3 text-stone-400" />
                          {handle}
                          <ExternalLink className="h-3 w-3 text-stone-400" />
                        </a>
                      ) : customer.is_telegram_user ? (
                        <span className="inline-flex items-center gap-1 text-stone-400">
                          <MessageCircle className="h-3 w-3" />
                          Telegram
                        </span>
                      ) : null}
                      {email && (
                        <span className="inline-flex items-center gap-1 break-all text-stone-400">
                          <Mail className="h-3 w-3" />
                          {email}
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="text-right">
                    <div className="text-sm font-semibold tabular-nums text-brand-black">
                      {formatUsd(customer.total_spent)}
                    </div>
                    <div className="text-[11px] text-stone-400">
                      {customer.paid_orders_count} paid
                    </div>
                  </div>
                </div>

                {customer.recent_orders.length > 0 && (
                  <div className="mt-3.5 flex flex-wrap gap-1.5 border-t border-stone-100 pt-3">
                    {customer.recent_orders.map((ord) => (
                      <Link
                        key={ord.id}
                        to={`/admin/orders/${ord.id}`}
                        className="inline-flex items-center gap-2 rounded-lg border border-stone-200/80 bg-stone-50/60 px-2.5 py-1 text-[11px] transition hover:border-brand-black hover:bg-white"
                      >
                        <span className="font-mono font-medium text-brand-black">
                          {ord.tran_id}
                        </span>
                        <span className="tabular-nums text-stone-600">
                          {formatUsd(ord.total_amount)}
                        </span>
                        <PaymentStatusBadge status={ord.payment_status} />
                        <OrderStatusBadge status={ord.order_status} />
                        <span className="hidden text-stone-400 sm:inline">
                          {formatDateTime(ord.created_at)}
                        </span>
                      </Link>
                    ))}
                  </div>
                )}
              </article>
            );
          })}
        </div>
      </SectionState>
    </div>
  );
};