import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowLeft,
  CheckCircle2,
  ExternalLink,
  Loader2,
  MapPin,
  Package,
  RefreshCw,
} from 'lucide-react';
import { ORDER_STATUSES, ORDER_STATUS_COPY } from '../../i18n/orderStatus';
import { adminFetch } from './adminApi';
import { formatVariantSnapshot } from './orderItems';
import { AdminOrder, AdminOrderItem, PaymentRecheckResult } from './types';
import {
  OrderStatusBadge,
  PaymentStatusBadge,
  SectionState,
  formatDateTime,
  formatUsd,
} from './AdminBadges';
import { useToast } from './Toast';

function resolveOrderMapUrl(order: AdminOrder): string | null {
  const raw =
    order.map_url ||
    (typeof order.shipping_lat === 'number' && typeof order.shipping_lng === 'number'
      ? `https://www.google.com/maps?q=${order.shipping_lat},${order.shipping_lng}`
      : null);
  return raw && /^https?:\/\//i.test(raw) ? raw : null;
}

function getVariant(item: AdminOrderItem) {
  const v = item.variant;
  if (!v) return null;
  return Array.isArray(v) ? v[0] || null : v;
}

function parsePaymentProof(note?: string | null): { bank_name?: string; account_number?: string; hash?: string; submitted_at?: string } | null {
  if (!note) return null;
  try {
    const parsed = JSON.parse(note);
    if (parsed && parsed.type === 'PAYMENT_PROOF') return parsed;
  } catch {
    // ignore
  }
  return null;
}

export const OrderDetailSection: React.FC<{
  orderId: string;
  canManagePayments?: boolean;
  canCancelOrders?: boolean;
}> = ({ orderId, canManagePayments = true, canCancelOrders = true }) => {
  const { showToast } = useToast();
  const [order, setOrder] = useState<AdminOrder | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [updating, setUpdating] = useState(false);
  const [rechecking, setRechecking] = useState(false);
  const [markingPaid, setMarkingPaid] = useState(false);
  const [message, setMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await adminFetch<AdminOrder>(`/admin/orders/${encodeURIComponent(orderId)}`);
      setOrder(data);
    } catch (err: any) {
      setError(err?.message || 'Failed to load order.');
    } finally {
      setLoading(false);
    }
  }, [orderId]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleStatusChange = async (nextStatus: string) => {
    if (!order) return;
    setUpdating(true);
    setMessage(null);
    try {
      await adminFetch(`/admin/orders/${order.id}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ order_status: nextStatus }),
      });
      setOrder({ ...order, order_status: nextStatus });
      const label = ORDER_STATUS_COPY[nextStatus as keyof typeof ORDER_STATUS_COPY]?.adminLabel;
      showToast(`Order marked as ${label || nextStatus}.`);
    } catch (err: any) {
      setMessage({ type: 'error', text: err?.message || 'Failed to update order status.' });
    } finally {
      setUpdating(false);
    }
  };

  const handleRecheckPayment = async () => {
    if (!order) return;
    setRechecking(true);
    setMessage(null);
    try {
      const result = await adminFetch<PaymentRecheckResult>(
        `/admin/payments/${encodeURIComponent(order.tran_id)}/recheck`,
        { method: 'POST' }
      );
      setOrder({ ...order, payment_status: result.payment_status });
      if (result.payment_status === 'FAILED') {
        setMessage({ type: 'error', text: `${result.message} (${result.payment_status})` });
      } else {
        showToast(`${result.message} (${result.payment_status})`);
      }
    } catch (err: any) {
      setMessage({ type: 'error', text: err?.message || 'Failed to re-check payment.' });
    } finally {
      setRechecking(false);
    }
  };

  const handleMarkPaid = async () => {
    if (!order) return;
    const confirmed = window.confirm(
      `Confirm money was received in the Bakong merchant account for ${order.tran_id} ($${Number(order.total_amount).toFixed(2)})?\n\nThis will deduct stock and mark the order PAID.`
    );
    if (!confirmed) return;
    const note = window.prompt('Optional audit note:', 'Funds confirmed in merchant account') ?? '';
    setMarkingPaid(true);
    setMessage(null);
    try {
      const result = await adminFetch<PaymentRecheckResult>(
        `/admin/payments/${encodeURIComponent(order.tran_id)}/mark-paid`,
        { method: 'POST', body: JSON.stringify({ note }) }
      );
      setOrder({ ...order, payment_status: 'PAID' });
      showToast(result.message || 'Order marked as paid.');
    } catch (err: any) {
      setMessage({ type: 'error', text: err?.message || 'Failed to mark order as paid.' });
    } finally {
      setMarkingPaid(false);
    }
  };

  const items = order?.order_items || [];
  const mapUrl = order ? resolveOrderMapUrl(order) : null;
  const subtotal = items.reduce((sum, item) => sum + Number(item.unit_price) * item.quantity, 0);
  const itemCount = items.reduce((sum, item) => sum + item.quantity, 0);
  const paymentProof = parsePaymentProof(order?.payment_note);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <Link
            to="/admin?section=orders"
            className="inline-flex items-center gap-1.5 text-xs font-bold text-stone-500 transition hover:text-brand-black"
          >
            <ArrowLeft className="h-4 w-4" />
            Back to orders
          </Link>
          <h1 className="mt-2 text-2xl font-black tracking-tight text-brand-black sm:text-3xl">
            {order ? `Order ${order.tran_id}` : 'Order details'}
          </h1>
          {order && (
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <PaymentStatusBadge status={order.payment_status} />
              <OrderStatusBadge status={order.order_status} />
              <span className="text-xs text-stone-500">{formatDateTime(order.created_at)}</span>
            </div>
          )}
        </div>
        {order && (
          <div className="flex flex-wrap items-center gap-2">
            {canManagePayments && order.payment_status === 'PENDING' && (
              <button
                type="button"
                onClick={() => void handleMarkPaid()}
                disabled={markingPaid}
                className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-300 bg-emerald-50 px-3 py-2 text-xs font-bold text-emerald-800 transition hover:bg-emerald-100 disabled:opacity-50"
              >
                {markingPaid ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <CheckCircle2 className="h-3.5 w-3.5" />}
                Mark paid (manual)
              </button>
            )}
            {canManagePayments && order.payment_status !== 'PAID' && (
              <button
                type="button"
                onClick={() => void handleRecheckPayment()}
                disabled={rechecking}
                className="inline-flex items-center gap-1.5 rounded-xl border border-stone-300 bg-white px-3 py-2 text-xs font-bold text-stone-700 transition hover:bg-stone-50 disabled:opacity-50"
              >
                {rechecking ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="h-3.5 w-3.5" />}
                Re-check payment
              </button>
            )}
            {order.order_status !== 'PACKED' && order.order_status !== 'SHIPPED' && order.order_status !== 'DELIVERED' && order.order_status !== 'CANCELLED' && (
              <button
                type="button"
                onClick={() => void handleStatusChange('PACKED')}
                disabled={updating}
                className="inline-flex items-center gap-1.5 rounded-xl bg-brand-black px-4 py-2 text-xs font-extrabold text-brand-volt transition hover:bg-brand-slate disabled:opacity-50"
              >
                {updating ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Package className="h-3.5 w-3.5" />}
                Prepare order (mark packed)
              </button>
            )}
          </div>
        )}
      </div>

      {message && (
        <div
          className={`rounded-xl px-4 py-3 text-xs font-semibold ${
            message.type === 'success' ? 'bg-emerald-50 text-emerald-800' : 'bg-red-50 text-red-700'
          }`}
        >
          {message.text}
        </div>
      )}

      <SectionState loading={loading} error={error} onRetry={() => void load()}>
        {order && (
          <div className="grid gap-6 xl:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)]">
            <div className="overflow-hidden rounded-2xl border border-stone-200 bg-white">
              <div className="flex items-center justify-between gap-3 border-b border-stone-200 px-5 py-4">
                <div>
                  <h2 className="text-base font-black text-brand-black">Products to prepare</h2>
                  <p className="mt-0.5 text-xs text-stone-500">
                    {itemCount} {itemCount === 1 ? 'item' : 'items'} in this order.
                  </p>
                </div>
                <span className="inline-flex items-center gap-1.5 rounded-xl bg-stone-100 px-3 py-2 text-xs font-bold text-stone-700">
                  <Package className="h-4 w-4 text-brand-orange" />
                  Pick list
                </span>
              </div>

              {items.length === 0 ? (
                <div className="p-8 text-center text-sm text-stone-500">
                  No item snapshots recorded for this order.
                </div>
              ) : (
                <div className="divide-y divide-stone-100">
                  {items.map((item) => {
                    const variant = getVariant(item);
                    const imageUrl = variant?.image_url;
                    const sku = variant?.sku;
                    const lineTotal = Number(item.unit_price) * item.quantity;
                    return (
                      <div key={item.id} className="flex gap-4 p-4 sm:p-5">
                        <div className="h-20 w-20 shrink-0 overflow-hidden rounded-xl border border-stone-200 bg-stone-100 sm:h-24 sm:w-24">
                          {imageUrl ? (
                            <img
                              src={imageUrl}
                              alt={item.product_name_snapshot}
                              className="h-full w-full object-cover"
                              loading="lazy"
                            />
                          ) : (
                            <div className="flex h-full w-full items-center justify-center text-[10px] font-bold uppercase tracking-wider text-stone-400">
                              No image
                            </div>
                          )}
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-start justify-between gap-3">
                            <div className="min-w-0">
                              <div className="text-sm font-black text-brand-black">
                                {item.product_name_snapshot}
                              </div>
                              <div className="mt-1 text-xs text-stone-600">
                                {formatVariantSnapshot(item.variant_snapshot) || item.variant_snapshot}
                              </div>
                              {sku && (
                                <div className="mt-1 text-[11px] font-semibold text-stone-500">
                                  SKU: {sku}
                                </div>
                              )}
                              {variant && typeof variant.stock_quantity === 'number' && (
                                <div className="mt-1 text-[11px] text-stone-400">
                                  Current stock: {variant.stock_quantity}
                                </div>
                              )}
                            </div>
                            <div className="text-right">
                              <div className="text-sm font-black text-brand-black">{formatUsd(lineTotal)}</div>
                              <div className="mt-1 text-[11px] text-stone-500">
                                {formatUsd(item.unit_price)} × {item.quantity}
                              </div>
                            </div>
                          </div>
                          <div className="mt-3 inline-flex items-center rounded-lg bg-stone-100 px-2.5 py-1 text-[11px] font-extrabold text-stone-700">
                            Qty: {item.quantity}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              <div className="border-t border-stone-200 bg-stone-50 px-5 py-4">
                <div className="ml-auto max-w-xs space-y-2 text-sm">
                  <div className="flex items-center justify-between text-stone-600">
                    <span>Items subtotal</span>
                    <span className="font-semibold text-stone-800">{formatUsd(subtotal)}</span>
                  </div>
                  <div className="flex items-center justify-between text-stone-600">
                    <span>Shipping</span>
                    <span className="font-semibold text-stone-800">{formatUsd(order.shipping_fee)}</span>
                  </div>
                  <div className="flex items-center justify-between border-t border-stone-200 pt-2 text-base font-black text-brand-black">
                    <span>Total</span>
                    <span>{formatUsd(order.total_amount)}</span>
                  </div>
                </div>
              </div>
            </div>

            <div className="space-y-6">
              <div className="rounded-2xl border border-stone-200 bg-white p-5">
                <h2 className="text-sm font-black text-brand-black">Fulfillment</h2>
                <label className="mt-4 block text-[11px] font-extrabold uppercase tracking-wider text-stone-400" htmlFor="order-detail-status">
                  Order status
                </label>
                <div className="mt-2 flex items-center gap-2">
                  <select
                    id="order-detail-status"
                    value={order.order_status}
                    disabled={updating}
                    onChange={(e) => void handleStatusChange(e.target.value)}
                    className="w-full rounded-xl border border-stone-300 bg-white px-3 py-2.5 text-xs font-bold text-stone-800 focus:border-brand-black focus:outline-none disabled:opacity-50"
                  >
                    {(canCancelOrders ? ORDER_STATUSES : ORDER_STATUSES.filter((s) => s !== 'CANCELLED')).map((status) => (
                      <option key={status} value={status}>
                        {ORDER_STATUS_COPY[status].adminLabel}
                      </option>
                    ))}
                  </select>
                  {updating && <Loader2 className="h-4 w-4 animate-spin text-stone-500" />}
                </div>
                <p className="mt-3 text-xs text-stone-500">
                  Use “Prepare order (mark packed)” after all items are picked and packed.
                </p>
              </div>

              {paymentProof && (
                <div className="rounded-2xl border border-amber-200 bg-amber-50 p-5">
                  <h2 className="text-sm font-black text-brand-black">Payment proof (customer submitted)</h2>
                  <p className="mt-1 text-[11px] text-amber-800">Customer submitted this info. Verify manually before marking as paid.</p>
                  <dl className="mt-3 space-y-2 text-sm">
                    <div>
                      <dt className="text-[11px] font-extrabold uppercase tracking-wider text-stone-500">Bank name</dt>
                      <dd className="font-semibold text-stone-800">{paymentProof.bank_name || '—'}</dd>
                    </div>
                    <div>
                      <dt className="text-[11px] font-extrabold uppercase tracking-wider text-stone-500">Account number</dt>
                      <dd className="font-semibold text-stone-800">{paymentProof.account_number || '—'}</dd>
                    </div>
                    <div>
                      <dt className="text-[11px] font-extrabold uppercase tracking-wider text-stone-500">Bakong Hash #</dt>
                      <dd className="font-mono text-xs font-semibold text-stone-800 break-all">{paymentProof.hash || '—'}</dd>
                    </div>
                    {paymentProof.submitted_at && (
                      <div>
                        <dt className="text-[11px] font-extrabold uppercase tracking-wider text-stone-500">Submitted at</dt>
                        <dd className="text-stone-700">{new Date(paymentProof.submitted_at).toLocaleString()}</dd>
                      </div>
                    )}
                  </dl>
                </div>
              )}

              <div className="rounded-2xl border border-stone-200 bg-white p-5">
                <h2 className="text-sm font-black text-brand-black">Customer & delivery</h2>
                <dl className="mt-4 space-y-3 text-sm">
                  <div>
                    <dt className="text-[11px] font-extrabold uppercase tracking-wider text-stone-400">Customer</dt>
                    <dd className="mt-1 font-semibold text-stone-800">{order.customer_name}</dd>
                    <dd className="text-stone-600">{order.customer_phone}</dd>
                  </div>
                  <div>
                    <dt className="text-[11px] font-extrabold uppercase tracking-wider text-stone-400">Delivery address / notes</dt>
                    <dd className="mt-1 whitespace-pre-wrap text-stone-700">{order.shipping_address || '—'}</dd>
                  </div>
                  <div>
                    <dt className="text-[11px] font-extrabold uppercase tracking-wider text-stone-400">Map location</dt>
                    <dd className="mt-1">
                      {mapUrl ? (
                        <a
                          href={mapUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 font-bold text-[#005D7E] hover:underline"
                        >
                          <MapPin className="h-4 w-4" />
                          Open in Google Maps
                          <ExternalLink className="h-3.5 w-3.5" />
                        </a>
                      ) : (
                        <span className="text-stone-500">No map location saved</span>
                      )}
                    </dd>
                  </div>
                </dl>
              </div>
            </div>
          </div>
        )}
      </SectionState>
    </div>
  );
};
