import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  CheckCircle2,
  ClipboardList,
  ExternalLink,
  Loader2,
  MapPin,
  Package,
} from 'lucide-react';
import { ORDER_STATUSES, ORDER_STATUS_COPY } from '../../i18n/orderStatus';
import { adminFetch } from './adminApi';
import { AdminOrder, PaymentRecheckResult } from './types';
import {
  OrderStatusBadge,
  PaymentStatusBadge,
  SectionState,
  formatDateTime,
  formatUsd,
} from './AdminBadges';
import { useAdminRealtime } from './useAdminRealtime';
import { useToast } from './Toast';

type StatusFilter = 'ALL' | (typeof ORDER_STATUSES)[number];

function resolveOrderMapUrl(order: AdminOrder): string | null {
  const raw =
    order.map_url ||
    (typeof order.shipping_lat === 'number' && typeof order.shipping_lng === 'number'
      ? `https://www.google.com/maps?q=${order.shipping_lat},${order.shipping_lng}`
      : null);
  return raw && /^https?:\/\//i.test(raw) ? raw : null;
}

export const OrdersSection: React.FC<{
  canManagePayments?: boolean;
  canCancelOrders?: boolean;
}> = ({ canManagePayments = true }) => {
  const { showToast } = useToast();
  const [orders, setOrders] = useState<AdminOrder[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('ALL');
  const [markingPaidId, setMarkingPaidId] = useState<string | null>(null);
  const [message, setMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(
    null
  );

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

  const handleMarkPaid = async (order: AdminOrder) => {
    const confirmed = window.confirm(
      `Confirm money was received in the Bakong merchant account for ${order.tran_id} ($${Number(order.total_amount).toFixed(2)})?\n\nThis will deduct stock and mark the order PAID.`
    );
    if (!confirmed) return;
    const note = window.prompt('Optional audit note:', 'Funds confirmed in merchant account') ?? '';

    setMarkingPaidId(order.id);
    setMessage(null);
    try {
      const result = await adminFetch<PaymentRecheckResult>(
        `/admin/payments/${encodeURIComponent(order.tran_id)}/mark-paid`,
        { method: 'POST', body: JSON.stringify({ note }) }
      );
      showToast(`${order.tran_id}: ${result.message}`);
      setOrders((prev) =>
        prev.map((item) =>
          item.id === order.id ? { ...item, payment_status: 'PAID' } : item
        )
      );
    } catch (err: any) {
      setMessage({
        type: 'error',
        text: err?.message || `Failed to mark ${order.tran_id} as paid.`,
      });
    } finally {
      setMarkingPaidId(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header & Filter */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-black tracking-tight text-brand-black sm:text-3xl">
            Orders
          </h1>
          <p className="mt-0.5 text-xs font-medium text-stone-500">
            {loading
              ? 'Loading orders...'
              : `${orders.length} ${orders.length === 1 ? 'order' : 'orders'} shown`}
          </p>
        </div>

        <div className="w-full sm:w-56">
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
      </div>

      {/* Feedback Banner */}
      {message && (
        <div
          className={`rounded-xl border px-4 py-3 text-xs font-semibold ${
            message.type === 'success'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
              : 'border-red-200 bg-red-50 text-red-700'
          }`}
        >
          {message.text}
        </div>
      )}

      {/* Orders List */}
      <SectionState
        loading={loading}
        error={error}
        onRetry={() => void loadOrders()}
        empty={!loading && !error && orders.length === 0}
        emptyTitle="No orders match these filters"
      >
        <div className="space-y-4">
          {orders.map((order) => {
            const items = order.order_items || [];
            const mapUrl = resolveOrderMapUrl(order);
            const canMarkPaidManual = canManagePayments && order.payment_status === 'PENDING';

            return (
              <article
                key={order.id}
                className="overflow-hidden rounded-2xl border border-stone-200 bg-white shadow-sm transition hover:border-stone-300"
              >
                {/* Card Header */}
                <div className="flex flex-col justify-between gap-4 border-b border-stone-100 p-4 sm:p-5 lg:flex-row lg:items-start">
                  <div className="min-w-0 flex-1 space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <Link
                        to={`/admin/orders/${order.id}`}
                        className="text-sm font-black tracking-tight text-brand-black underline decoration-stone-300 underline-offset-2 transition hover:text-brand-orange hover:decoration-brand-orange"
                      >
                        {order.tran_id}
                      </Link>
                      <PaymentStatusBadge status={order.payment_status} />
                      <OrderStatusBadge status={order.order_status} />
                    </div>

                    <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-stone-500">
                      <span className="font-bold text-stone-800">{order.customer_name}</span>
                      <span className="tabular-nums">{order.customer_phone}</span>
                      <span className="text-stone-300">•</span>
                      <span>{formatDateTime(order.created_at)}</span>
                      <span className="text-stone-300">•</span>
                      <span className="tabular-nums">
                        Shipping {formatUsd(order.shipping_fee)}
                      </span>
                    </div>

                    {(order.shipping_address || mapUrl) && (
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-stone-500">
                        {order.shipping_address && (
                          <span className="inline-flex items-center gap-1">
                            <MapPin className="h-3.5 w-3.5 shrink-0 text-stone-400" />
                            {order.shipping_address}
                          </span>
                        )}
                        {mapUrl && (
                          <a
                            href={mapUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 font-bold text-[#005D7E] hover:underline"
                          >
                            Open in Google Maps
                            <ExternalLink className="h-3 w-3" />
                          </a>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Top-Right Controls: Total & Actions */}
                  <div className="flex flex-wrap items-center justify-between gap-4 lg:justify-end">
                    <div className="lg:text-right">
                      <div className="text-[10px] font-extrabold uppercase tracking-wider text-stone-400">
                        Total
                      </div>
                      <div className="text-base font-black tabular-nums text-brand-black">
                        {formatUsd(order.total_amount)}
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      {canMarkPaidManual && (
                        <button
                          type="button"
                          onClick={() => void handleMarkPaid(order)}
                          disabled={markingPaidId === order.id}
                          className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-bold text-emerald-800 transition hover:bg-emerald-100 disabled:opacity-50"
                        >
                          {markingPaidId === order.id ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <CheckCircle2 className="h-3.5 w-3.5" />
                          )}
                          Mark Paid
                        </button>
                      )}
                      <Link
                        to={`/admin/orders/${order.id}`}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-brand-black px-3.5 py-2 text-xs font-extrabold text-brand-volt shadow-sm transition hover:bg-brand-slate"
                      >
                        <ClipboardList className="h-3.5 w-3.5" />
                        Prepare
                      </Link>
                    </div>
                  </div>
                </div>

                {/* Items Snapshot */}
                <div className="p-4 sm:p-5">
                  <div className="flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wider text-stone-400">
                    <Package className="h-3.5 w-3.5 text-brand-orange" />
                    Items ({items.length})
                  </div>

                  {items.length === 0 ? (
                    <p className="mt-2 text-xs text-stone-500">No item snapshots recorded.</p>
                  ) : (
                    <div className="mt-2.5 divide-y divide-stone-100 rounded-xl border border-stone-100 bg-stone-50/70">
                      {items.map((item) => (
                        <div
                          key={item.id}
                          className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 text-xs"
                        >
                          <div className="min-w-0">
                            <div className="font-bold text-stone-800">
                              {item.product_name_snapshot}
                            </div>
                            <div className="text-[11px] text-stone-500">
                              {item.variant_snapshot}
                            </div>
                          </div>
                          <div className="flex items-center gap-4 text-right tabular-nums">
                            <span className="rounded-md bg-white px-2 py-0.5 text-[11px] font-semibold text-stone-600 ring-1 ring-stone-200/70">
                              ×{item.quantity}
                            </span>
                            <span className="text-stone-500">{formatUsd(item.unit_price)}</span>
                            <span className="min-w-[68px] font-black text-stone-900">
                              {formatUsd(Number(item.unit_price) * item.quantity)}
                            </span>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      </SectionState>
    </div>
  );
};