import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ExternalLink, MapPin, Search, SlidersHorizontal, X } from 'lucide-react';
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
type PaymentFilter = 'ALL' | PaymentStatus;
type ProofFilter = 'ALL' | 'PROOF_SUBMITTED' | 'NO_PROOF';
type DateRangeFilter = 'ALL' | 'TODAY' | '7D' | '30D' | 'CUSTOM';

const AWAITING_PROOF_PAYMENT_STATUSES = new Set<PaymentStatus>([
  'PENDING',
  'PENDING_VERIFICATION',
  'SUBMITTED_FOR_REVIEW',
  'NEEDS_PROOF',
]);

const PAYMENT_FILTERS: PaymentStatus[] = [
  'PENDING',
  'PENDING_VERIFICATION',
  'SUBMITTED_FOR_REVIEW',
  'NEEDS_PROOF',
  'PAID',
  'FAILED',
];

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
  if (typeof record.has_payment_proof === 'boolean') return record.has_payment_proof;
  if (Array.isArray(record.payment_proofs) && record.payment_proofs.length > 0) return true;
  if (record.payment_proof && typeof record.payment_proof === 'object') return true;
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
  const [needsVerificationOnly, setNeedsVerificationOnly] = useState(false);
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

  const awaitingProofCount = useMemo(
    () =>
      orders.filter(
        (order) =>
          order.order_status !== 'CANCELLED' &&
          AWAITING_PROOF_PAYMENT_STATUSES.has(order.payment_status)
      ).length,
    [orders]
  );

  const filteredOrders = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const { startMs, endMs } = getDateRangeBounds(dateRange, customFrom, customTo);

    return orders.filter((order) => {
      if (
        needsVerificationOnly &&
        (order.order_status === 'CANCELLED' ||
          !AWAITING_PROOF_PAYMENT_STATUSES.has(order.payment_status))
      ) {
        return false;
      }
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
  }, [
    orders,
    needsVerificationOnly,
    paymentFilter,
    proofFilter,
    dateRange,
    customFrom,
    customTo,
    searchQuery,
  ]);

  const extraFilterCount =
    (paymentFilter !== 'ALL' ? 1 : 0) +
    (proofFilter !== 'ALL' ? 1 : 0) +
    (dateRange === 'CUSTOM' && (customFrom || customTo) ? 1 : 0);

  const hasAnyFilter =
    needsVerificationOnly ||
    statusFilter !== 'ALL' ||
    extraFilterCount > 0 ||
    dateRange !== 'ALL' ||
    searchQuery.trim().length > 0;

  const resetAllFilters = () => {
    setNeedsVerificationOnly(false);
    setStatusFilter('ALL');
    setPaymentFilter('ALL');
    setProofFilter('ALL');
    setDateRange('ALL');
    setCustomFrom('');
    setCustomTo('');
    setSearchQuery('');
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-brand-black">Orders</h1>
          <p className="mt-1 text-xs text-stone-500">
            Verify KHQR proofs, track fulfillment, and inspect deliveries.
          </p>
        </div>
        <p className="text-xs text-stone-400">
          {loading ? 'Loading...' : `${filteredOrders.length} orders`}
        </p>
      </div>

      {/* Controls */}
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => setNeedsVerificationOnly((v) => !v)}
          className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-medium transition ${
            needsVerificationOnly
              ? 'border-brand-black bg-brand-black text-white'
              : awaitingProofCount > 0
                ? 'border-amber-200 bg-amber-50/70 text-amber-900 hover:bg-amber-100/70'
                : 'border-stone-200 bg-white text-stone-600 hover:border-stone-300'
          }`}
        >
          <span>Verify</span>
          <span className="text-[11px] opacity-75">{awaitingProofCount}</span>
        </button>

        <div className="relative min-w-[210px] flex-1 sm:max-w-xs">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-stone-400"
            aria-hidden="true"
          />
          <input
            id="order-search-input"
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search order, customer, phone, ref..."
            className="h-9 w-full rounded-lg border border-stone-200 bg-white pl-8 pr-7 text-xs text-brand-black transition placeholder:text-stone-400 focus:border-brand-black focus:outline-none"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              aria-label="Clear search"
              className="absolute right-2 top-1/2 -translate-y-1/2 text-stone-400 hover:text-brand-black"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>

        <select
          aria-label="Order Status"
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value as StatusFilter)}
          className="h-9 rounded-lg border border-stone-200 bg-white px-2.5 text-xs font-medium text-stone-700 focus:border-brand-black focus:outline-none"
        >
          <option value="ALL">All statuses</option>
          {ORDER_STATUSES.map((status) => (
            <option key={status} value={status}>
              {ORDER_STATUS_COPY[status].adminLabel}
            </option>
          ))}
        </select>

        <select
          aria-label="Date Range"
          value={dateRange}
          onChange={(e) => setDateRange(e.target.value as DateRangeFilter)}
          className="h-9 rounded-lg border border-stone-200 bg-white px-2.5 text-xs font-medium text-stone-700 focus:border-brand-black focus:outline-none"
        >
          <option value="ALL">All time</option>
          <option value="TODAY">Today</option>
          <option value="7D">7 days</option>
          <option value="30D">30 days</option>
          <option value="CUSTOM">Custom</option>
        </select>

        <button
          type="button"
          onClick={() => setShowMoreFilters((v) => !v)}
          className={`inline-flex h-9 items-center gap-1.5 rounded-lg border px-3 text-xs font-medium transition ${
            showMoreFilters || extraFilterCount > 0
              ? 'border-brand-black bg-brand-black text-white'
              : 'border-stone-200 bg-white text-stone-600 hover:border-stone-300'
          }`}
        >
          <SlidersHorizontal className="h-3.5 w-3.5" />
          <span>More</span>
          {extraFilterCount > 0 && <span className="text-[11px] opacity-75">({extraFilterCount})</span>}
        </button>

        {hasAnyFilter && (
          <button
            type="button"
            onClick={resetAllFilters}
            className="h-9 rounded-lg px-2.5 text-xs font-medium text-stone-400 transition hover:bg-stone-100 hover:text-brand-black"
          >
            Reset
          </button>
        )}
      </div>

      {/* Collapsible Secondary Filters */}
      {(showMoreFilters || dateRange === 'CUSTOM') && (
        <div className="flex flex-wrap items-end gap-3 rounded-xl border border-stone-200/80 bg-stone-50/60 p-3.5">
          {showMoreFilters && (
            <>
              <div className="w-40">
                <label
                  htmlFor="order-payment-filter"
                  className="block text-[11px] font-medium text-stone-500"
                >
                  Payment
                </label>
                <select
                  id="order-payment-filter"
                  value={paymentFilter}
                  onChange={(e) => setPaymentFilter(e.target.value as PaymentFilter)}
                  className="mt-1 w-full rounded-lg border border-stone-200 bg-white px-2.5 py-1.5 text-xs text-stone-700 focus:border-brand-black focus:outline-none"
                >
                  <option value="ALL">All payments</option>
                  {PAYMENT_FILTERS.map((status) => (
                    <option key={status} value={status}>
                      {formatPaymentStatus(status)}
                    </option>
                  ))}
                </select>
              </div>

              <div className="w-40">
                <label
                  htmlFor="order-proof-filter"
                  className="block text-[11px] font-medium text-stone-500"
                >
                  Proof
                </label>
                <select
                  id="order-proof-filter"
                  value={proofFilter}
                  onChange={(e) => setProofFilter(e.target.value as ProofFilter)}
                  className="mt-1 w-full rounded-lg border border-stone-200 bg-white px-2.5 py-1.5 text-xs text-stone-700 focus:border-brand-black focus:outline-none"
                >
                  <option value="ALL">All orders</option>
                  <option value="PROOF_SUBMITTED">Proof submitted</option>
                  <option value="NO_PROOF">No proof</option>
                </select>
              </div>
            </>
          )}

          {dateRange === 'CUSTOM' && (
            <div className="flex items-end gap-2">
              <div>
                <label
                  htmlFor="order-date-from"
                  className="block text-[11px] font-medium text-stone-500"
                >
                  From
                </label>
                <input
                  id="order-date-from"
                  type="date"
                  value={customFrom}
                  onChange={(e) => setCustomFrom(e.target.value)}
                  className="mt-1 rounded-lg border border-stone-200 bg-white px-2.5 py-1.5 text-xs text-stone-700 focus:border-brand-black focus:outline-none"
                />
              </div>
              <div>
                <label
                  htmlFor="order-date-to"
                  className="block text-[11px] font-medium text-stone-500"
                >
                  To
                </label>
                <input
                  id="order-date-to"
                  type="date"
                  value={customTo}
                  onChange={(e) => setCustomTo(e.target.value)}
                  className="mt-1 rounded-lg border border-stone-200 bg-white px-2.5 py-1.5 text-xs text-stone-700 focus:border-brand-black focus:outline-none"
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
        <div className="overflow-x-auto rounded-xl border border-stone-200/80 bg-white">
          <table className="min-w-full divide-y divide-stone-100 text-left text-xs">
            <thead className="border-b border-stone-100 text-[11px] font-medium text-stone-400">
              <tr>
                <th scope="col" className="px-4 py-3">Order</th>
                <th scope="col" className="px-4 py-3">Customer</th>
                <th scope="col" className="hidden px-4 py-3 md:table-cell">Delivery</th>
                <th scope="col" className="hidden px-4 py-3 sm:table-cell">Items</th>
                <th scope="col" className="px-4 py-3">Payment</th>
                <th scope="col" className="px-4 py-3">Status</th>
                <th scope="col" className="px-4 py-3 text-right">Total</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100">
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
                    className="cursor-pointer transition hover:bg-stone-50/70"
                  >
                    <td className="whitespace-nowrap px-4 py-3.5 align-top">
                      <Link
                        to={detailPath}
                        onClick={(e) => e.stopPropagation()}
                        className="font-mono font-semibold text-brand-black hover:underline"
                      >
                        {order.tran_id}
                      </Link>
                      <div className="mt-0.5 text-[11px] text-stone-400">
                        {formatDateTime(order.created_at)}
                      </div>
                    </td>

                    <td className="px-4 py-3.5 align-top">
                      <div className="font-medium text-brand-black">{order.customer_name}</div>
                      <div className="mt-0.5 flex flex-wrap items-center gap-x-2 text-[11px] text-stone-400">
                        {order.customer_phone && (
                          <span className="tabular-nums">{order.customer_phone}</span>
                        )}
                        {telegramIdentity && (
                          <span className="text-stone-500">{telegramIdentity}</span>
                        )}
                      </div>
                      {receiptEmail && (
                        <div className="max-w-[200px] truncate text-[11px] text-stone-400">
                          {receiptEmail}
                        </div>
                      )}
                    </td>

                    <td className="hidden max-w-[220px] px-4 py-3.5 align-top text-stone-500 md:table-cell">
                      {order.shipping_address ? (
                        <div className="flex items-start gap-1">
                          <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-stone-400" />
                          <span className="line-clamp-2">{order.shipping_address}</span>
                        </div>
                      ) : (
                        <span className="text-stone-300">—</span>
                      )}
                      {mapUrl && (
                        <a
                          href={mapUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          onClick={(e) => e.stopPropagation()}
                          className="mt-1 inline-flex items-center gap-1 text-[11px] text-stone-500 hover:text-brand-black"
                        >
                          Map
                          <ExternalLink className="h-3 w-3" />
                        </a>
                      )}
                    </td>

                    <td className="hidden whitespace-nowrap px-4 py-3.5 align-top tabular-nums sm:table-cell">
                      <div className="font-medium text-stone-700">{unitCount}</div>
                      <div className="text-[11px] text-stone-400">{items.length} lines</div>
                    </td>

                    <td className="px-4 py-3.5 align-top">
                      <div className="flex flex-col items-start gap-1">
                        <PaymentStatusBadge status={order.payment_status} />
                        {proofSubmitted && order.payment_status !== 'PAID' && (
                          <span className="text-[10px] font-medium text-sky-700">
                            Proof attached
                          </span>
                        )}
                        {!proofSubmitted && order.payment_status === 'PENDING' && (
                          <span className="text-[10px] text-stone-400">No proof</span>
                        )}
                        {order.payment_reference && (
                          <span className="max-w-[160px] truncate font-mono text-[10px] text-stone-400">
                            {order.payment_reference}
                          </span>
                        )}
                        {order.payment_proof_url && (
                          <a
                            href={order.payment_proof_url}
                            target="_blank"
                            rel="noopener noreferrer"
                            onClick={(e) => e.stopPropagation()}
                            className="mt-0.5 block overflow-hidden rounded-md border border-stone-200 transition hover:border-brand-black"
                            title="Open payment screenshot"
                          >
                            <img
                              src={order.payment_proof_url}
                              alt="Payment proof screenshot"
                              className="h-11 w-11 object-cover"
                              loading="lazy"
                            />
                          </a>
                        )}
                      </div>
                    </td>

                    <td className="whitespace-nowrap px-4 py-3.5 align-top">
                      <OrderStatusBadge status={order.order_status} />
                    </td>

                    <td className="whitespace-nowrap px-4 py-3.5 text-right align-top tabular-nums">
                      <div className="font-semibold text-brand-black">
                        {formatUsd(order.total_amount)}
                        {currency !== 'USD' && (
                          <span className="ml-1 text-[10px] font-normal text-stone-400">
                            {currency}
                          </span>
                        )}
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