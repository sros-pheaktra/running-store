import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { CheckCircle2, ClipboardList, ExternalLink, Loader2, MapPin, Package, RefreshCw } from 'lucide-react';
import { ORDER_STATUSES, ORDER_STATUS_COPY } from '../../i18n/orderStatus';
import { adminFetch } from './adminApi';
import { formatOrderItemsSummary } from './orderItems';
import { AdminOrder, PaymentRecheckResult } from './types';

interface BakongQuota {
  date: string;
  used: number;
  limit: number;
  remaining: number;
  paused: boolean;
  cooldownUntil: string | null;
}

interface ReconcileSummary {
  checked: number;
  paid: number;
  failed: number;
  stillPending: number;
  gatewayErrors: number;
  method: string;
  gatewayError?: string;
  quota?: BakongQuota;
}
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
}> = ({ canManagePayments = true, canCancelOrders = true }) => {
  const { showToast } = useToast();
  const [orders, setOrders] = useState<AdminOrder[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('ALL');
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const [recheckingId, setRecheckingId] = useState<string | null>(null);
  const [recheckingHashId, setRecheckingHashId] = useState<string | null>(null);
  const [recheckingAll, setRecheckingAll] = useState(false);
  const [markingPaidId, setMarkingPaidId] = useState<string | null>(null);
  const [quota, setQuota] = useState<BakongQuota | null>(null);
  const [message, setMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(
    null
  );

  const loadOrders = useCallback(async (showLoader = true) => {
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
  }, [statusFilter]);

  useEffect(() => {
    void loadOrders(true);
    if (canManagePayments) {
      void adminFetch<BakongQuota>('/admin/payments/quota')
        .then(setQuota)
        .catch(() => undefined);
    }
  }, [loadOrders, canManagePayments]);

  useAdminRealtime({
    channel: 'orders',
    tables: ['orders', 'order_items'],
    onUpdate: () => loadOrders(false),
  });

  const handleStatusChange = async (orderId: string, nextStatus: string) => {
    setUpdatingId(orderId);
    setMessage(null);
    try {
      await adminFetch(`/admin/orders/${orderId}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ order_status: nextStatus }),
      });
      setOrders((prev) =>
        prev.map((order) =>
          order.id === orderId ? { ...order, order_status: nextStatus } : order
        )
      );
      const label = ORDER_STATUS_COPY[nextStatus as keyof typeof ORDER_STATUS_COPY]?.adminLabel;
      showToast(`Order marked as ${label || nextStatus}.`);
    } catch (err: any) {
      setMessage({ type: 'error', text: err?.message || 'Failed to update order status.' });
    } finally {
      setUpdatingId(null);
    }
  };

  const handleRecheckPayment = async (order: AdminOrder) => {
    setRecheckingId(order.id);
    setMessage(null);
    try {
      const result = await adminFetch<PaymentRecheckResult>(
        `/admin/payments/${encodeURIComponent(order.tran_id)}/recheck`,
        { method: 'POST' }
      );
      setOrders((prev) =>
        prev.map((item) =>
          item.id === order.id ? { ...item, payment_status: result.payment_status } : item
        )
      );
      if (result.payment_status === 'FAILED') {
        setMessage({
          type: 'error',
          text: `${order.tran_id}: ${result.message} (${result.payment_status})`,
        });
      } else {
        showToast(`${order.tran_id}: ${result.message} (${result.payment_status})`);
      }
    } catch (err: any) {
      setMessage({
        type: 'error',
        text: err?.message || `Failed to re-check payment for ${order.tran_id}.`,
      });
    } finally {
      setRecheckingId(null);
    }
  };

  const handleRecheckByHash = async (order: AdminOrder) => {
    const raw = window
      .prompt(
        `Enter Bakong Hash # (8 chars, from receipt), MD5 (32 chars), or full transaction hash (64 chars) for ${order.tran_id}:`
      )
      ?.trim();
    if (!raw) return;
    const value = raw.toLowerCase();
    const isShort = /^[a-f0-9]{8}$/.test(value);
    const isMd5 = /^[a-f0-9]{32}$/.test(value);
    const isHash = /^[a-f0-9]{64}$/.test(value);
    if (!isShort && !isMd5 && !isHash) {
      setMessage({
        type: 'error',
        text: 'Invalid value. Enter an 8-character Bakong Hash #, a 32-character MD5, or a 64-character transaction hash.',
      });
      return;
    }

    setRecheckingHashId(order.id);
    setMessage(null);
    try {
      const result = await adminFetch<PaymentRecheckResult>(
        `/admin/payments/${encodeURIComponent(order.tran_id)}/recheck`,
        {
          method: 'POST',
          body: JSON.stringify(
            isShort ? { short_hash: value } : isMd5 ? { md5: value } : { hash: value }
          ),
        }
      );
      setOrders((prev) =>
        prev.map((item) =>
          item.id === order.id ? { ...item, payment_status: result.payment_status } : item
        )
      );
      if (result.payment_status === 'FAILED') {
        setMessage({
          type: 'error',
          text: `${order.tran_id}: ${result.message} (${result.payment_status})`,
        });
      } else {
        showToast(`${order.tran_id}: ${result.message} (${result.payment_status})`);
      }
    } catch (err: any) {
      setMessage({
        type: 'error',
        text: err?.message || `Failed to re-check payment for ${order.tran_id}.`,
      });
    } finally {
      setRecheckingHashId(null);
    }
  };

  const handleRecheckAllPending = async () => {
    setRecheckingAll(true);
    setMessage(null);
    try {
      const summary = await adminFetch<ReconcileSummary>('/admin/payments/recheck-pending', {
        method: 'POST',
      });
      if (summary.quota) setQuota(summary.quota);
      showToast(
        `Checked ${summary.checked} pending orders: ${summary.paid} paid, ${summary.failed} failed, ${summary.stillPending} still pending${summary.gatewayErrors ? `, ${summary.gatewayErrors} gateway errors` : ''}.`
      );
      await loadOrders(false);
    } catch (err: any) {
      setMessage({ type: 'error', text: err?.message || 'Failed to re-check pending payments.' });
    } finally {
      setRecheckingAll(false);
    }
  };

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
      setMessage({ type: 'error', text: err?.message || `Failed to mark ${order.tran_id} as paid.` });
    } finally {
      setMarkingPaidId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <h1 className="text-2xl font-black tracking-tight text-brand-black sm:text-3xl">
          Order
        </h1>
      </div>

      <div className="rounded-2xl border border-stone-200 bg-white p-4 sm:p-5">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="w-full max-w-xs">
            <label
              className="block text-[11px] font-extrabold uppercase tracking-wider text-stone-400"
              htmlFor="order-status-filter"
            >
              Order Status
            </label>
            <select
              id="order-status-filter"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as StatusFilter)}
              className="mt-2 w-full rounded-xl border border-stone-300 bg-white px-3.5 py-2 text-xs font-bold text-stone-700 focus:border-brand-black focus:outline-none"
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
      </div>

      {message && (
        <div
          className={`rounded-xl px-4 py-3 text-xs font-semibold ${
            message.type === 'success'
              ? 'bg-emerald-50 text-emerald-800'
              : 'bg-red-50 text-red-700'
          }`}
        >
          {message.text}
        </div>
      )}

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
            const updating = updatingId === order.id;
            const mapUrl = resolveOrderMapUrl(order);
            return (
              <div
                key={order.id}
                className="overflow-hidden rounded-2xl border border-stone-200 bg-white"
              >
                <div className="flex flex-wrap items-start justify-between gap-4 border-b border-stone-100 p-4 sm:p-5">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <Link
                        to={`/admin/orders/${order.id}`}
                        className="text-sm font-black text-brand-black underline decoration-stone-300 underline-offset-2 transition hover:text-brand-orange hover:decoration-brand-orange"
                      >
                        {order.tran_id}
                      </Link>
                      <PaymentStatusBadge status={order.payment_status} />
                      <OrderStatusBadge status={order.order_status} />
                      <Link
                        to={`/admin/orders/${order.id}`}
                        className="inline-flex items-center gap-1 rounded-lg bg-brand-black px-2.5 py-1 text-[10px] font-extrabold text-brand-volt transition hover:bg-brand-slate"
                      >
                        <ClipboardList className="h-3 w-3" />
                        Prepare order
                      </Link>
                      {canManagePayments && order.payment_status === 'PENDING' && (
                        <button
                          type="button"
                          onClick={() => void handleMarkPaid(order)}
                          disabled={markingPaidId === order.id}
                          className="inline-flex items-center gap-1 rounded-lg border border-emerald-300 bg-emerald-50 px-2 py-1 text-[10px] font-bold text-emerald-800 transition hover:bg-emerald-100 disabled:opacity-50"
                        >
                          {markingPaidId === order.id ? (
                            <Loader2 className="h-3 w-3 animate-spin" />
                          ) : (
                            <CheckCircle2 className="h-3 w-3" />
                          )}
                          Mark paid (manual)
                        </button>
                      )}
                      {canManagePayments && order.payment_status !== 'PAID' && (
                        <button
                          type="button"
                          onClick={() => void handleRecheckPayment(order)}
                          disabled={recheckingId === order.id}
                          className="inline-flex items-center gap-1 rounded-lg border border-stone-300 bg-white px-2 py-1 text-[10px] font-bold text-stone-700 transition hover:bg-stone-50 disabled:opacity-50"
                        >
                          {recheckingId === order.id ? (
                            <Loader2 className="h-3 w-3 animate-spin" />
                          ) : (
                            <RefreshCw className="h-3 w-3" />
                          )}
                          Re-check payment
                        </button>
                      )}
                      {canManagePayments && order.payment_status === 'PENDING' && (
                        <button
                          type="button"
                          onClick={() => void handleRecheckByHash(order)}
                          disabled={recheckingHashId === order.id}
                          className="inline-flex items-center gap-1 rounded-lg border border-stone-300 bg-white px-2 py-1 text-[10px] font-bold text-stone-700 transition hover:bg-stone-50 disabled:opacity-50"
                        >
                          {recheckingHashId === order.id ? (
                            <Loader2 className="h-3 w-3 animate-spin" />
                          ) : (
                            <CheckCircle2 className="h-3 w-3" />
                          )}
                          Check by Hash/MD5
                        </button>
                      )}
                    </div>
                    <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-stone-500">
                      <span className="font-semibold text-stone-700">{order.customer_name}</span>
                      <span>{order.customer_phone}</span>
                      <span className="inline-flex items-center gap-1">
                        <MapPin className="h-3.5 w-3.5 text-stone-400" />
                        Shipping {formatUsd(order.shipping_fee)}
                      </span>
                      <span>{formatDateTime(order.created_at)}</span>
                    </div>
                    <div
                      className="mt-2 flex flex-wrap items-center gap-2 text-xs"
                      title={formatOrderItemsSummary(items)}
                    >
                      <span className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-stone-100 px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-stone-600">
                        <Package className="h-3 w-3 text-brand-orange" />
                        {items.length} {items.length === 1 ? 'Item' : 'Items'}
                      </span>
                      <span className="font-semibold text-stone-800">
                        {formatOrderItemsSummary(items)}
                      </span>
                    </div>
                    {(order.shipping_address || mapUrl) && (
                      <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-stone-500">
                        {order.shipping_address && <span>{order.shipping_address}</span>}
                        {mapUrl && (
                          <a
                            href={mapUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 font-bold text-[#005D7E] hover:underline"
                          >
                            <MapPin className="h-3 w-3" />
                            Open in Google Maps
                            <ExternalLink className="h-3 w-3" />
                          </a>
                        )}
                      </div>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-3">
                    <div className="text-right">
                      <div className="text-[10px] font-bold uppercase tracking-wider text-stone-400">
                        Order Total
                      </div>
                      <div className="text-base font-black text-brand-black">
                        {formatUsd(order.total_amount)}
                      </div>
                    </div>
                    <div>
                      <label
                        className="block text-[10px] font-bold uppercase tracking-wider text-stone-400"
                        htmlFor={`status-${order.id}`}
                      >
                        Fulfillment
                      </label>
                      <div className="mt-1 flex items-center gap-2">
                        <select
                          id={`status-${order.id}`}
                          value={order.order_status}
                          disabled={updating}
                          onChange={(e) => void handleStatusChange(order.id, e.target.value)}
                          className="rounded-xl border border-stone-300 bg-white px-3 py-2 text-xs font-bold text-stone-800 focus:border-brand-black focus:outline-none disabled:opacity-50"
                        >
                          {!(
                            canCancelOrders ? ORDER_STATUSES : ORDER_STATUSES.filter((s) => s !== 'CANCELLED')
                          ).includes(order.order_status as any) && (
                            <option value={order.order_status}>
                              {ORDER_STATUS_COPY[order.order_status as keyof typeof ORDER_STATUS_COPY]
                                ?.adminLabel || order.order_status}
                            </option>
                          )}
                          {(canCancelOrders
                            ? ORDER_STATUSES
                            : ORDER_STATUSES.filter((s) => s !== 'CANCELLED')
                          ).map((status) => (
                            <option key={status} value={status}>
                              {ORDER_STATUS_COPY[status].adminLabel}
                            </option>
                          ))}
                        </select>
                        {updating && <Loader2 className="h-4 w-4 animate-spin text-stone-500" />}
                      </div>
                    </div>
                  </div>
                </div>

                <div className="p-4 sm:p-5">
                  <div className="flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wider text-stone-400">
                    <Package className="h-3.5 w-3.5" />
                    Order Items Snapshot
                  </div>
                  {items.length === 0 ? (
                    <p className="mt-2 text-xs text-stone-500">No item snapshots recorded.</p>
                  ) : (
                    <div className="mt-3 space-y-2">
                      {items.map((item) => (
                        <div
                          key={item.id}
                          className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-stone-50 px-3 py-2.5 text-xs"
                        >
                          <div className="min-w-0">
                            <div className="font-bold text-stone-800">
                              {item.product_name_snapshot}
                            </div>
                            <div className="text-[11px] text-stone-500">
                              {item.variant_snapshot}
                            </div>
                          </div>
                          <div className="flex items-center gap-4 text-right">
                            <span className="text-stone-500">Qty {item.quantity}</span>
                            <span className="text-stone-500">
                              {formatUsd(item.unit_price)} each
                            </span>
                            <span className="min-w-[64px] font-black text-stone-800">
                              {formatUsd(Number(item.unit_price) * item.quantity)}
                            </span>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </SectionState>
    </div>
  );
};
