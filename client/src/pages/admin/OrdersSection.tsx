import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ExternalLink, FileCheck2, MapPin, Search, SlidersHorizontal, X } from 'lucide-react';
import { ORDER_STATUSES, ORDER_STATUS_COPY } from '../../i18n/orderStatus';
import { adminFetch } from './adminApi';
import { AdminOrder } from './types';
import type { PaymentStatus } from '../../types';
import {
  OrderStatusBadge,
  PaymentStatusBadge,
  SectionState,
  formatDateTime,
  formatPaymentStatus,
  formatUsd,
} from './AdminBadges';
import { useAdminRealtime } from './useAdminRealtime';
import {
  TELEGRAM_USER_FALLBACK,
  formatTelegramUsername,
  normalizeRealEmail,
} from '../../lib/identity';

type StatusFilter = 'ALL' | (typeof ORDER_STATUSES)[number];

function getOrderTelegramIdentity(order: AdminOrder): string | null {
  const username =
    formatTelegramUsername(order.telegram_username) ||
    (order.telegram_identity && order.telegram_identity !== TELEGRAM_USER_FALLBACK
      ? formatTelegramUsername(order.telegram_identity)
      : null);
  return (
    username ||
    (order.is_telegram_user || order.telegram_identity === TELEGRAM_USER_FALLBACK
      ? TELEGRAM_USER_FALLBACK
      : null)
  );
}
type PaymentFilter = 'ALL' | PaymentStatus;
type ProofFilter = 'ALL' | 'PROOF_SUBMITTED' | 'NO_PROOF';
type DateRangeFilter = 'ALL' | 'TODAY' | '7D' | '30D' | 'CUSTOM';

const PAYMENT_FILTERS: PaymentStatus[] = [
  'PENDING',
  'PENDING_VERIFICATION',
  'SUBMITTED_FOR_REVIEW',
  'NEEDS_PROOF',
  'PAID',
  'FAILED',
];

function hasSubmittedProof(order: AdminOrder): boolean {
  const record = order as AdminOrder & {
    has_payment_proof?: boolean | null;
    payment_proof?: unknown;
    payment_proofs?: unknown[] | null;
    proof_submitted_at?: string | null;
    payment_proof_hash?: string | null;
    proof_hash?: string | null;
  };

  if (
    order.payment_reference ||
    order.payment_proof_url ||
    order.payment_submitted_at ||
    order.payment_status === 'SUBMITTED_FOR_REVIEW'
  ) {
    return true;
  }
  if (typeof record.has_payment_proof === 'boolean') {
    return record.has_payment_proof;
  }
  if (Array.isArray(record.payment_proofs) && record.payment_proofs.length > 0) {
    return true;
  }
  if (record.payment_proof && typeof record.payment_proof === 'object') {
    return true;
  }
  return Boolean(
    record.proof_submitted_at || record.payment_proof_hash || record.proof_hash
  );
}

function isProofSubmittedForFilter(order: AdminOrder): boolean {
  return (
    order.payment_status === 'SUBMITTED_FOR_REVIEW' ||
    hasSubmittedProof(order) ||
    (order.payment_status === 'PENDING' && hasSubmittedProof(order))
  );
}

function resolveOrderMapUrl(order: AdminOrder): string | null {
  const raw =
    order.map_url ||
    (typeof order.shipping_lat === 'number' && typeof order.shipping_lng === 'number'
      ? `https://www.google.com/maps?q=${order.shipping_lat},${order.shipping_lng}`
      : null);
  return raw && /^https?:\/\//i.test(raw) ? raw : null;
}

function getDateRangeBounds(
  range: DateRangeFilter,
  customFrom: string,
  customTo: string
): { startMs: number | null; endMs: number | null } {
  const now = new Date();
  const startOfToday = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate(),
    0,
    0,
    0,
    0
  ).getTime();

  if (range === 'TODAY') return { startMs: startOfToday, endMs: null };
  if (range === '7D') return { startMs: startOfToday - 6 * 24 * 60 * 60 * 1000, endMs: null };
  if (range === '30D') return { startMs: startOfToday - 29 * 24 * 60 * 60 * 1000, endMs: null };
  if (range === 'CUSTOM') {
    let startMs: number | null = null;
    let endMs: number | null = null;
    if (customFrom) {
      const [y, m, d] = customFrom.split('-').map(Number);
      if (y && m && d) startMs = new Date(y, m - 1, d, 0, 0, 0, 0).getTime();
    }
    if (customTo) {
      const [y, m, d] = customTo.split('-').map(Number);
      if (y && m && d) endMs = new Date(y, m - 1, d, 23, 59, 59, 999).getTime();
    }
    return { startMs, endMs };
  }
  return { startMs: null, endMs: null };
}

export const OrdersSection: React.FC<{
  canManagePayments?: boolean;
  canCancelOrders?: boolean;
}> = () => {
  const navigate = useNavigate();
  const [orders, setOrders] = useState<AdminOrder[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [statusFilter, setStatusFilter] = useState<StatusFilter>('ALL');
  const [paymentFilter, setPaymentFilter] = useState<PaymentFilter>('ALL');
  const [proofFilter, setProofFilter] = useState<ProofFilter>('ALL');
  const [dateRange, setDateRange] = useState<DateRangeFilter>('ALL');
  const [customFrom, setCustomFrom] = useState('');
  const [customTo, setCustomTo] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [showMoreFilters, setShowMoreFilters] = useState(false);

  const loadOrders = useCallback(
    async (showLoader = true) => {
      if (showLoader) {
        setLoading(true);
        setError(null);
      }
      try {
        const qs = new URLSearchParams();
        if (statusFilter !== 'ALL') qs.set('status', statusFilter);
        const query = qs.toString() ? `?${qs.toString()}` : '';
        const data = await adminFetch<AdminOrder[]>(`/admin/orders${query}`);
        setOrders(data || []);
        if (showLoader) setError(null);
      } catch (err: any) {
        if (showLoader) setError(err?.message || 'Failed to load orders.');
      } finally {
        if (showLoader) setLoading(false);
      }
    },
    [statusFilter]
  );

  useEffect(() => {
    void loadOrders(true);
  }, [loadOrders]);

  useAdminRealtime({
    channel: 'orders',
    tables: ['orders', 'order_items'],
    onUpdate: () => loadOrders(false),
  });

  const filteredOrders = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const { startMs, endMs } = getDateRangeBounds(dateRange, customFrom, customTo);

    return orders.filter((order) => {
      if (paymentFilter !== 'ALL' && order.payment_status !== paymentFilter) return false;

      const proofSubmitted = isProofSubmittedForFilter(order);
      if (proofFilter === 'PROOF_SUBMITTED' && !proofSubmitted) return false;
      if (proofFilter === 'NO_PROOF' && proofSubmitted) return false;

      if (startMs !== null || endMs !== null) {
        const createdMs = new Date(order.created_at).getTime();
        if (Number.isNaN(createdMs)) return false;
        if (startMs !== null && createdMs < startMs) return false;
        if (endMs !== null && createdMs > endMs) return false;
      }

      if (!q) return true;
      return [
        order.tran_id,
        order.customer_name,
        order.customer_phone,
        order.customer_email,
        order.telegram_username,
        order.telegram_identity,
        order.shipping_address,
        order.payment_reference,
        order.payment_payer_name,
        order.payment_bank_note,
      ].some((val) => String(val || '').toLowerCase().includes(q));
    });
  }, [orders, paymentFilter, proofFilter, dateRange, customFrom, customTo, searchQuery]);

  const extraFilterCount =
    (paymentFilter !== 'ALL' ? 1 : 0) +
    (proofFilter !== 'ALL' ? 1 : 0) +
    (dateRange === 'CUSTOM' && (customFrom || customTo) ? 1 : 0);

  const hasAnyFilter =
    statusFilter !== 'ALL' ||
    extraFilterCount > 0 ||
    dateRange !== 'ALL' ||
    searchQuery.trim().length > 0;

  const resetAllFilters = () => {
    setStatusFilter('ALL');
    setPaymentFilter('ALL');
    setProofFilter('ALL');
    setDateRange('ALL');
    setCustomFrom('');
    setCustomTo('');
    setSearchQuery('');
  };

  return (
    <div className="space-y-4">
      {/* Header + Compact Filter Bar */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <h1 className="text-2xl font-black tracking-tight text-brand-black sm:text-3xl">
            Orders
          </h1>
          <p className="text-xs font-medium text-stone-500">
            {loading ? 'Loading orders...' : `${filteredOrders.length} orders`}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Search */}
          <div className="relative w-full sm:w-60">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-stone-400" />
            <input
              id="order-search-input"
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search order, customer, phone, ref..."
              className="w-full rounded-xl border border-stone-300 bg-white py-2 pl-8 pr-7 text-xs font-semibold text-stone-800 placeholder:text-stone-400 focus:border-brand-black focus:outline-none"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Clear search"
                className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-0.5 text-stone-400 hover:text-stone-700"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          {/* Order Status */}
          <select
            aria-label="Order Status"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as StatusFilter)}
            className="rounded-xl border border-stone-300 bg-white px-3 py-2 text-xs font-bold text-stone-700 focus:border-brand-black focus:outline-none"
          >
            <option value="ALL">All Statuses</option>
            {ORDER_STATUSES.map((status) => (
              <option key={status} value={status}>
                {ORDER_STATUS_COPY[status].adminLabel}
              </option>
            ))}
          </select>

          {/* Date Range */}
          <select
            aria-label="Date Range"
            value={dateRange}
            onChange={(e) => setDateRange(e.target.value as DateRangeFilter)}
            className="rounded-xl border border-stone-300 bg-white px-3 py-2 text-xs font-bold text-stone-700 focus:border-brand-black focus:outline-none"
          >
            <option value="ALL">All Time</option>
            <option value="TODAY">Today</option>
            <option value="7D">7 Days</option>
            <option value="30D">30 Days</option>
            <option value="CUSTOM">Custom</option>
          </select>

          {/* More Filters Toggle */}
          <button
            type="button"
            onClick={() => setShowMoreFilters((v) => !v)}
            className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-bold transition ${
              showMoreFilters || extraFilterCount > 0
                ? 'border-brand-black bg-brand-black text-white'
                : 'border-stone-300 bg-white text-stone-700 hover:bg-stone-50'
            }`}
          >
            <SlidersHorizontal className="h-3.5 w-3.5" />
            <span>Filters</span>
            {extraFilterCount > 0 && (
              <span className="rounded-full bg-brand-orange px-1.5 py-0.2 text-[10px] font-black text-white">
                {extraFilterCount}
              </span>
            )}
          </button>

          {hasAnyFilter && (
            <button
              type="button"
              onClick={resetAllFilters}
              className="rounded-xl border border-stone-200 px-2.5 py-2 text-xs font-bold text-stone-500 hover:bg-stone-100 hover:text-stone-800"
            >
              Reset
            </button>
          )}
        </div>
      </div>

      {/* Collapsible Secondary Filters */}
      {(showMoreFilters || dateRange === 'CUSTOM') && (
        <div className="flex flex-wrap items-end gap-3 rounded-2xl border border-stone-200 bg-stone-50/70 p-3">
          {showMoreFilters && (
            <>
              <div className="w-44">
                <label
                  htmlFor="order-payment-filter"
                  className="block text-[10px] font-extrabold uppercase tracking-wider text-stone-400"
                >
                  Payment
                </label>
                <select
                  id="order-payment-filter"
                  value={paymentFilter}
                  onChange={(e) => setPaymentFilter(e.target.value as PaymentFilter)}
                  className="mt-1 w-full rounded-xl border border-stone-300 bg-white px-3 py-1.5 text-xs font-bold text-stone-700"
                >
                  <option value="ALL">All Payments</option>
                  {PAYMENT_FILTERS.map((status) => (
                    <option key={status} value={status}>
                      {formatPaymentStatus(status)}
                    </option>
                  ))}
                </select>
              </div>

              <div className="w-44">
                <label
                  htmlFor="order-proof-filter"
                  className="block text-[10px] font-extrabold uppercase tracking-wider text-stone-400"
                >
                  Proof
                </label>
                <select
                  id="order-proof-filter"
                  value={proofFilter}
                  onChange={(e) => setProofFilter(e.target.value as ProofFilter)}
                  className="mt-1 w-full rounded-xl border border-stone-300 bg-white px-3 py-1.5 text-xs font-bold text-stone-700"
                >
                  <option value="ALL">All Orders</option>
                  <option value="PROOF_SUBMITTED">Proof Submitted</option>
                  <option value="NO_PROOF">No Proof</option>
                </select>
              </div>
            </>
          )}

          {dateRange === 'CUSTOM' && (
            <div className="flex items-end gap-2">
              <div>
                <label
                  htmlFor="order-date-from"
                  className="block text-[10px] font-extrabold uppercase tracking-wider text-stone-400"
                >
                  From
                </label>
                <input
                  id="order-date-from"
                  type="date"
                  value={customFrom}
                  onChange={(e) => setCustomFrom(e.target.value)}
                  className="mt-1 rounded-xl border border-stone-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-stone-700"
                />
              </div>
              <div>
                <label
                  htmlFor="order-date-to"
                  className="block text-[10px] font-extrabold uppercase tracking-wider text-stone-400"
                >
                  To
                </label>
                <input
                  id="order-date-to"
                  type="date"
                  value={customTo}
                  onChange={(e) => setCustomTo(e.target.value)}
                  className="mt-1 rounded-xl border border-stone-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-stone-700"
                />
              </div>
            </div>
          )}
        </div>
      )}

      {/* Orders Table */}
      <SectionState
        loading={loading}
        error={error}
        onRetry={() => void loadOrders()}
        empty={!loading && !error && filteredOrders.length === 0}
        emptyTitle="No orders match these filters"
      >
        <div className="overflow-x-auto rounded-2xl border border-stone-200 bg-white shadow-sm">
          <table className="min-w-full divide-y divide-stone-200 text-left text-xs">
            <thead className="bg-stone-50 text-[10px] font-extrabold uppercase tracking-wider text-stone-500">
              <tr>
                <th scope="col" className="px-4 py-3">Transaction ID</th>
                <th scope="col" className="px-4 py-3">Customer</th>
                <th scope="col" className="px-4 py-3">Delivery</th>
                <th scope="col" className="px-4 py-3">Items</th>
                <th scope="col" className="px-4 py-3">Payment</th>
                <th scope="col" className="px-4 py-3">Status</th>
                <th scope="col" className="px-4 py-3 text-right">Total</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100 bg-white">
              {filteredOrders.map((order) => {
                const items = order.order_items || [];
                const unitCount = items.reduce((sum, item) => sum + Number(item.quantity || 0), 0);
                const mapUrl = resolveOrderMapUrl(order);
                const proofSubmitted = isProofSubmittedForFilter(order);
                const currency = (order.currency || 'USD').toUpperCase();
                const detailPath = `/admin/orders/${order.id}`;
                const telegramIdentity = getOrderTelegramIdentity(order);
                const receiptEmail = normalizeRealEmail(order.customer_email);

                return (
                  <tr
                    key={order.id}
                    onClick={() => navigate(detailPath)}
                    className="cursor-pointer transition hover:bg-stone-50/90"
                  >
                    <td className="whitespace-nowrap px-4 py-3.5 align-top">
                      <Link
                        to={detailPath}
                        onClick={(e) => e.stopPropagation()}
                        className="font-black text-brand-black underline decoration-stone-300 underline-offset-2 hover:text-brand-orange hover:decoration-brand-orange"
                      >
                        {order.tran_id}
                      </Link>
                      <div className="mt-0.5 text-[11px] text-stone-400">
                        {formatDateTime(order.created_at)}
                      </div>
                    </td>

                    <td className="px-4 py-3.5 align-top">
                      <div className="font-bold text-stone-900">{order.customer_name}</div>
                      {telegramIdentity && (
                        <div className="text-[11px] font-semibold text-sky-700">
                          {telegramIdentity}
                        </div>
                      )}
                      <div className="tabular-nums text-[11px] text-stone-500">
                        {order.customer_phone}
                      </div>
                      {receiptEmail && (
                        <div className="max-w-[220px] truncate text-[11px] text-stone-500">
                          {receiptEmail}
                        </div>
                      )}
                    </td>

                    <td className="max-w-[260px] px-4 py-3.5 align-top text-stone-600">
                      {order.shipping_address ? (
                        <div className="flex items-start gap-1">
                          <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-stone-400" />
                          <span className="line-clamp-2">{order.shipping_address}</span>
                        </div>
                      ) : (
                        <span className="text-stone-400">—</span>
                      )}
                      {mapUrl && (
                        <a
                          href={mapUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          onClick={(e) => e.stopPropagation()}
                          className="mt-1 inline-flex items-center gap-1 text-[11px] font-bold text-[#005D7E] hover:underline"
                        >
                          Maps
                          <ExternalLink className="h-3 w-3" />
                        </a>
                      )}
                    </td>

                    <td className="whitespace-nowrap px-4 py-3.5 align-top tabular-nums">
                      <div className="font-bold text-stone-800">
                        {unitCount} {unitCount === 1 ? 'unit' : 'units'}
                      </div>
                      <div className="text-[11px] text-stone-500">
                        {items.length} {items.length === 1 ? 'line' : 'lines'}
                      </div>
                    </td>

                    <td className="whitespace-nowrap px-4 py-3.5 align-top">
                      <div className="flex max-w-[210px] flex-col items-start gap-1.5 whitespace-normal">
                        <PaymentStatusBadge status={order.payment_status} />
                        {proofSubmitted && order.payment_status !== 'PAID' && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-sky-50 px-2 py-0.5 text-[10px] font-extrabold text-sky-700 ring-1 ring-sky-200">
                            <FileCheck2 className="h-3 w-3" />
                            Proof submitted
                          </span>
                        )}
                        {order.payment_reference && (
                          <span className="max-w-full break-all font-mono text-[10px] font-bold text-stone-600">
                            Ref: {order.payment_reference}
                          </span>
                        )}
                        {order.payment_proof_url && (
                          <a
                            href={order.payment_proof_url}
                            target="_blank"
                            rel="noopener noreferrer"
                            onClick={(e) => e.stopPropagation()}
                            className="block overflow-hidden rounded-lg border border-stone-200 bg-stone-50 transition hover:border-brand-black"
                            title="Open payment screenshot"
                          >
                            <img
                              src={order.payment_proof_url}
                              alt="Payment proof screenshot"
                              className="h-16 w-16 object-cover"
                              loading="lazy"
                            />
                          </a>
                        )}
                        {!proofSubmitted && order.payment_status === 'PENDING' && (
                          <span className="text-[10px] font-semibold text-stone-400">
                            No proof yet
                          </span>
                        )}
                        <span className="text-[10px] font-semibold text-stone-500">
                          Expected {formatUsd(order.total_amount)} {currency}
                        </span>
                      </div>
                    </td>

                    <td className="whitespace-nowrap px-4 py-3.5 align-top">
                      <OrderStatusBadge status={order.order_status} />
                    </td>

                    <td className="whitespace-nowrap px-4 py-3.5 text-right align-top tabular-nums">
                      <div className="font-black text-brand-black">
                        {formatUsd(order.total_amount)}{' '}
                        <span className="text-[10px] font-bold text-stone-400">{currency}</span>
                      </div>
                      <div className="text-[11px] text-stone-400">
                        +{formatUsd(order.shipping_fee)} ship
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </SectionState>
    </div>
  );
};