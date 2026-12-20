import React, { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, Loader2, MapPin, Package, RefreshCw } from 'lucide-react';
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
import { useToast } from './Toast';

type ZoneFilter = 'ALL' | 'PHNOM_PENH' | 'PROVINCE';
type StatusFilter = 'ALL' | (typeof ORDER_STATUSES)[number];

export const OrdersSection: React.FC<{
  canManagePayments?: boolean;
  canCancelOrders?: boolean;
}> = ({ canManagePayments = true, canCancelOrders = true }) => {
  const { showToast } = useToast();
  const [orders, setOrders] = useState<AdminOrder[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [zoneFilter, setZoneFilter] = useState<ZoneFilter>('ALL');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('ALL');
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const [recheckingId, setRecheckingId] = useState<string | null>(null);
  const [message, setMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(
    null
  );

  const loadOrders = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const qs = new URLSearchParams();
      if (zoneFilter !== 'ALL') qs.set('zone', zoneFilter);
      if (statusFilter !== 'ALL') qs.set('status', statusFilter);
      const query = qs.toString() ? `?${qs.toString()}` : '';
      const data = await adminFetch<AdminOrder[]>(`/admin/orders${query}`);
      setOrders(data || []);
    } catch (err: any) {
      setError(err?.message || 'Failed to load orders.');
    } finally {
      setLoading(false);
    }
  }, [zoneFilter, statusFilter]);

  useEffect(() => {
    void loadOrders();
  }, [loadOrders]);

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

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <h1 className="text-2xl font-black tracking-tight text-brand-black sm:text-3xl">
          Order
        </h1>
        <button
          type="button"
          onClick={() => void loadOrders()}
          disabled={loading}
          className="inline-flex items-center gap-1.5 rounded-xl border border-stone-300 bg-white px-3.5 py-2 text-xs font-bold text-stone-700 transition hover:bg-stone-50 disabled:opacity-50"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
          Refresh
        </button>
      </div>

      <div className="rounded-2xl border border-stone-200 bg-white p-4 sm:p-5">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label className="block text-[11px] font-extrabold uppercase tracking-wider text-stone-400">
              Delivery Zone
            </label>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {(
                [
                  { value: 'ALL', label: 'All Zones' },
                  { value: 'PHNOM_PENH', label: 'Phnom Penh ($1.50)' },
                  { value: 'PROVINCE', label: 'Provinces ($2.00)' },
                ] as const
              ).map((option) => (
                <button
                  key={option.value}
                  type="button"
                  onClick={() => setZoneFilter(option.value)}
                  className={`rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                    zoneFilter === option.value
                      ? 'bg-brand-black text-brand-volt'
                      : 'border border-stone-200 bg-white text-stone-600 hover:border-stone-400'
                  }`}
                >
                  {option.label}
                </button>
              ))}
            </div>
          </div>

          <div>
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
            return (
              <div
                key={order.id}
                className="overflow-hidden rounded-2xl border border-stone-200 bg-white"
              >
                <div className="flex flex-wrap items-start justify-between gap-4 border-b border-stone-100 p-4 sm:p-5">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-black text-brand-black">
                        {order.tran_id}
                      </span>
                      <PaymentStatusBadge status={order.payment_status} />
                      <OrderStatusBadge status={order.order_status} />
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
                            <CheckCircle2 className="h-3 w-3" />
                          )}
                          Re-check payment
                        </button>
                      )}
                    </div>
                    <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-stone-500">
                      <span className="font-semibold text-stone-700">{order.customer_name}</span>
                      <span>{order.customer_phone}</span>
                      <span className="inline-flex items-center gap-1">
                        <MapPin className="h-3.5 w-3.5 text-stone-400" />
                        {order.delivery_zone === 'PHNOM_PENH' ? 'Phnom Penh' : 'Provinces'} ·{' '}
                        {formatUsd(order.shipping_fee)}
                      </span>
                      <span>{formatDateTime(order.created_at)}</span>
                    </div>
                    {order.shipping_address && (
                      <p className="mt-1.5 text-xs text-stone-500">{order.shipping_address}</p>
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
