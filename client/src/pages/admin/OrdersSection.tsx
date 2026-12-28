import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ExternalLink, FileCheck2, MapPin, Search, X } from 'lucide-react';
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

type StatusFilter = 'ALL' | (typeof ORDER_STATUSES)[number];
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
    record.proof_submitted_at ||
      record.payment_proof_hash ||
      record.proof_hash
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

  if (range === 'TODAY') {
    return { startMs: startOfToday, endMs: null };
  }
  if (range === '7D') {
    return { startMs: startOfToday - 6 * 24 * 60 * 60 * 1000, endMs: null };
  }
  if (range === '30D') {
    return { startMs: startOfToday - 29 * 24 * 60 * 60 * 1000, endMs: null };
  }
  if (range === 'CUSTOM') {
    let startMs: number | null = null;
    let endMs: number | null = null;

    if (customFrom) {
      const [y, m, d] = customFrom.split('-').map(Number);
      if (y && m && d) {
        startMs = new Date(y, m - 1, d, 0, 0, 0, 0).getTime();
      }
    }
    if (customTo) {
      const [y, m, d] = customTo.split('-').map(Number);
      if (y && m && d) {
        endMs = new Date(y, m - 1, d, 23, 59, 59, 999).getTime();
      }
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
        if (showLoader) {
          setError(err?.message || 'Failed to load orders.');
        }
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
      if (paymentFilter !== 'ALL' && order.payment_status !== paymentFilter) {
        return false;
      }

      const proofSubmitted = isProofSubmittedForFilter(order);
      if (proofFilter === 'PROOF_SUBMITTED' && !proofSubmitted) {
        return false;
      }
      if (proofFilter === 'NO_PROOF' && proofSubmitted) {
        return false;
      }

      if (startMs !== null || endMs !== null) {
        const createdMs = new Date(order.created_at).getTime();
        if (Number.isNaN(createdMs)) return false;
        if (startMs !== null && createdMs < startMs) return false;
        if (endMs !== null && createdMs > endMs) return false;
      }

      if (!q) return true;
      const haystacks = [
        order.tran_id,
        order.customer_name,
        order.customer_phone,
        order.shipping_address,
        order.payment_reference,
        order.payment_payer_name,
        order.payment_bank_note,
      ];
      return haystacks.some((val) => String(val || '').toLowerCase().includes(q));
    });
  }, [orders, paymentFilter, proofFilter, dateRange, customFrom, customTo, searchQuery]);

  const hasLocalFilters =
    paymentFilter !== 'ALL' ||
    proofFilter !== 'ALL' ||
    dateRange !== 'ALL' ||
    searchQuery.trim().length > 0;

  return (
    <div className="space-y-6">
      {/* Header, Search & Filters */}
      <div className="flex flex-col gap-4 xl:flex-row xl:items-end xl:justify-between">
        <div>
          <h1 className="text-2xl font-black tracking-tight text-brand-black sm:text-3xl">
            Orders
          </h1>
          <p className="mt-0.5 text-xs font-medium text-stone-500">
            {loading
              ? 'Loading orders...'
              : `${filteredOrders.length} ${
                  filteredOrders.length === 1 ? 'order' : 'orders'
                } shown`}
          </p>
        </div>

        <div className="flex flex-wrap items-end gap-3">
          {/* Search */}
          <div className="w-full sm:w-52">
            <label
              className="block text-[10px] font-extrabold uppercase tracking-wider text-stone-400"
              htmlFor="order-search-input"
            >
              Search
            </label>
            <div className="relative mt-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-stone-400" />
              <input
                id="order-search-input"
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="tran_id, reference, phone, customer..."
                className="w-full rounded-xl border border-stone-300 bg-white py-2 pl-8 pr-8 text-xs font-semibold text-stone-800 placeholder:text-stone-400 transition focus:border-brand-black focus:outline-none focus:ring-2 focus:ring-brand-black/10"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label="Clear search"
                  className="absolute right-2 top-1/2 -translate-y-1/2 rounded-md p-0.5 text-stone-400 hover:bg-stone-100 hover:text-stone-700"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          </div>

          {/* Payment Status */}
          <div className="w-full sm:w-36">
            <label
              className="block text-[10px] font-extrabold uppercase tracking-wider text-stone-400"
              htmlFor="order-payment-filter"
            >
              Payment Status
            </label>
            <select
              id="order-payment-filter"
              value={paymentFilter}
              onChange={(e) => setPaymentFilter(e.target.value as PaymentFilter)}
              className="mt-1 w-full rounded-xl border border-stone-300 bg-white px-3 py-2 text-xs font-bold text-stone-700 transition focus:border-brand-black focus:outline-none focus:ring-2 focus:ring-brand-black/10"
            >
              <option value="ALL">All Payments</option>
              {PAYMENT_FILTERS.map((status) => (
                <option key={status} value={status}>
                  {formatPaymentStatus(status)}
                </option>
              ))}
            </select>
          </div>

          {/* Verification Proof */}
          <div className="w-full sm:w-44">
            <label
              className="block text-[10px] font-extrabold uppercase tracking-wider text-stone-400"
              htmlFor="order-proof-filter"
            >
              Verification Proof
            </label>
            <select
              id="order-proof-filter"
              value={proofFilter}
              onChange={(e) => setProofFilter(e.target.value as ProofFilter)}
              className="mt-1 w-full rounded-xl border border-stone-300 bg-white px-3 py-2 text-xs font-bold text-stone-700 transition focus:border-brand-black focus:outline-none focus:ring-2 focus:ring-brand-black/10"
            >
              <option value="ALL">All Orders</option>
              <option value="PROOF_SUBMITTED">Proof Submitted</option>
              <option value="NO_PROOF">No Proof</option>
            </select>
          </div>

          {/* Order Status */}
          <div className="w-full sm:w-44">
            <label
              className="block text-[10px] font-extrabold uppercase tracking-wider text-stone-400"
              htmlFor="order-status-filter"
            >
              Order Status
            </label>
            <select
              id="order-status-filter"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as StatusFilter)}
              className="mt-1 w-full rounded-xl border border-stone-300 bg-white px-3 py-2 text-xs font-bold text-stone-700 transition focus:border-brand-black focus:outline-none focus:ring-2 focus:ring-brand-black/10"
            >
              <option value="ALL">All Statuses</option>
              {ORDER_STATUSES.map((status) => (
                <option key={status} value={status}>
                  {ORDER_STATUS_COPY[status].adminLabel}
                </option>
              ))}
            </select>
          </div>

          {/* Date Range */}
          <div className="w-full sm:w-36">
            <label
              className="block text-[10px] font-extrabold uppercase tracking-wider text-stone-400"
              htmlFor="order-date-filter"
            >
              Date Range
            </label>
            <select
              id="order-date-filter"
              value={dateRange}
              onChange={(e) => setDateRange(e.target.value as DateRangeFilter)}
              className="mt-1 w-full rounded-xl border border-stone-300 bg-white px-3 py-2 text-xs font-bold text-stone-700 transition focus:border-brand-black focus:outline-none focus:ring-2 focus:ring-brand-black/10"
            >
              <option value="ALL">All Dates</option>
              <option value="TODAY">Today</option>
              <option value="7D">Last 7 days</option>
              <option value="30D">Last 30 days</option>
              <option value="CUSTOM">Custom range</option>
            </select>
          </div>

          {dateRange === 'CUSTOM' && (
            <div className="flex w-full items-end gap-2 sm:w-auto">
              <div>
                <label
                  className="block text-[10px] font-extrabold uppercase tracking-wider text-stone-400"
                  htmlFor="order-date-from"
                >
                  From
                </label>
                <input
                  id="order-date-from"
                  type="date"
                  value={customFrom}
                  onChange={(e) => setCustomFrom(e.target.value)}
                  className="mt-1 rounded-xl border border-stone-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-stone-700 focus:border-brand-black focus:outline-none"
                />
              </div>
              <div>
                <label
                  className="block text-[10px] font-extrabold uppercase tracking-wider text-stone-400"
                  htmlFor="order-date-to"
                >
                  To
                </label>
                <input
                  id="order-date-to"
                  type="date"
                  value={customTo}
                  onChange={(e) => setCustomTo(e.target.value)}
                  className="mt-1 rounded-xl border border-stone-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-stone-700 focus:border-brand-black focus:outline-none"
                />
              </div>
            </div>
          )}

          {hasLocalFilters && (
            <button
              type="button"
              onClick={() => {
                setPaymentFilter('ALL');
                setProofFilter('ALL');
                setDateRange('ALL');
                setCustomFrom('');
                setCustomTo('');
                setSearchQuery('');
              }}
              className="rounded-xl border border-stone-300 bg-white px-3 py-2 text-xs font-bold text-stone-700 transition hover:bg-stone-50"
            >
              Reset
            </button>
          )}
        </div>
      </div>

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
                <th scope="col" className="px-4 py-3">
                  Order
                </th>
                <th scope="col" className="px-4 py-3">
                  Customer
                </th>
                <th scope="col" className="px-4 py-3">
                  Delivery
                </th>
                <th scope="col" className="px-4 py-3">
                  Items
                </th>
                <th scope="col" className="px-4 py-3">
                  Payment
                </th>
                <th scope="col" className="px-4 py-3">
                  Status
                </th>
                <th scope="col" className="px-4 py-3 text-right">
                  Total
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100 bg-white">
              {filteredOrders.map((order) => {
                const items = order.order_items || [];
                const unitCount = items.reduce(
                  (sum, item) => sum + Number(item.quantity || 0),
                  0
                );
                const mapUrl = resolveOrderMapUrl(order);
                const proofSubmitted = isProofSubmittedForFilter(order);
                const currency = (order.currency || 'USD').toUpperCase();
                const detailPath = `/admin/orders/${order.id}`;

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
                      <div className="tabular-nums text-[11px] text-stone-500">
                        {order.customer_phone}
                      </div>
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