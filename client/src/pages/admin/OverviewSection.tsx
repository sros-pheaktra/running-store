import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  CalendarDays,
  ClipboardList,
  DollarSign,
  ExternalLink,
  MapPin,
  ShoppingBag,
  Users,
} from 'lucide-react';
import { adminFetch } from './adminApi';
import { formatVariantSnapshot } from './orderItems';
import { OverviewData } from './types';
import {
  OrderStatusBadge,
  PaymentStatusBadge,
  SectionState,
  formatDateTime,
  formatUsd,
} from './AdminBadges';
import { useAdminRealtime } from './useAdminRealtime';

export const OverviewSection: React.FC = () => {
  const [data, setData] = useState<OverviewData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async (showLoader = true) => {
    if (showLoader) {
      setLoading(true);
      setError(null);
    }
    try {
      const result = await adminFetch<OverviewData>('/admin/overview');
      setData(result);
      if (showLoader) setError(null);
    } catch (err: any) {
      if (showLoader) {
        setError(err?.message || 'Failed to load overview data.');
      }
    } finally {
      if (showLoader) setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load(true);
  }, [load]);

  useAdminRealtime({
    channel: 'overview',
    tables: ['orders', 'order_items', 'products', 'product_variants'],
    onUpdate: () => load(false),
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <h1 className="text-2xl font-black tracking-tight text-brand-black sm:text-3xl">
          Overview
        </h1>
      </div>

      <SectionState loading={loading && !data} error={error} onRetry={load}>
        {data && (
          <>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
              <div className="rounded-2xl border border-stone-200 bg-white p-5">
                <div className="flex items-start justify-between gap-3">
                  <span className="text-[11px] font-extrabold uppercase tracking-wider text-stone-400">
                    Total Revenue
                  </span>
                  <span className="rounded-lg bg-emerald-100 p-2 text-emerald-700">
                    <DollarSign className="h-4 w-4" />
                  </span>
                </div>
                <div className="mt-3 text-3xl font-black text-brand-black">
                  {formatUsd(data.total_revenue)}
                </div>
              </div>

              <div className="rounded-2xl border border-stone-200 bg-white p-5">
                <div className="flex items-start justify-between gap-3">
                  <span className="text-[11px] font-extrabold uppercase tracking-wider text-stone-400">
                    Total Orders
                  </span>
                  <span className="rounded-lg bg-sky-100 p-2 text-sky-700">
                    <ShoppingBag className="h-4 w-4" />
                  </span>
                </div>
                <div className="mt-3 text-3xl font-black text-brand-black">
                  {data.total_orders}
                </div>
              </div>

              <div className="rounded-2xl border border-stone-200 bg-white p-5">
                <div className="flex items-start justify-between gap-3">
                  <span className="text-[11px] font-extrabold uppercase tracking-wider text-stone-400">
                    Order Today
                  </span>
                  <span className="rounded-lg bg-amber-100 p-2 text-amber-700">
                    <CalendarDays className="h-4 w-4" />
                  </span>
                </div>
                <div className="mt-3 text-3xl font-black text-brand-black">
                  {data.orders_today}
                </div>
              </div>

              <div className="rounded-2xl border border-stone-200 bg-white p-5">
                <div className="flex items-start justify-between gap-3">
                  <span className="text-[11px] font-extrabold uppercase tracking-wider text-stone-400">
                    Active User
                  </span>
                  <span className="rounded-lg bg-violet-100 p-2 text-violet-700">
                    <Users className="h-4 w-4" />
                  </span>
                </div>
                <div className="mt-3 text-3xl font-black text-brand-black">
                  {data.active_users}
                </div>
              </div>
            </div>

            {data.low_stock_variants.length > 0 && (
              <div className="rounded-2xl border border-amber-200 bg-amber-50/60 p-5">
                <div className="flex items-center gap-2">
                  <AlertTriangle className="h-4 w-4 text-amber-700" />
                  <h2 className="text-sm font-black text-amber-900">Low-Stock Alerts</h2>
                </div>
                <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2 xl:grid-cols-3">
                  {data.low_stock_variants.map((v) => (
                    <div
                      key={v.id}
                      className="flex items-center justify-between gap-3 rounded-xl border border-amber-200 bg-white px-3 py-2.5 text-xs"
                    >
                      <div className="min-w-0">
                        <div className="truncate font-bold text-stone-800">{v.product_name}</div>
                        <div className="truncate text-[11px] text-stone-500">
                          {v.size} · {v.color} · {v.sku}
                        </div>
                      </div>
                      <span
                        className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-extrabold ${
                          v.stock_quantity === 0
                            ? 'bg-red-100 text-red-700'
                            : 'bg-amber-100 text-amber-800'
                        }`}
                      >
                        {v.stock_quantity} left
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="overflow-hidden rounded-2xl border border-stone-200 bg-white">
              <div className="border-b border-stone-200 px-5 py-4">
                <h2 className="text-base font-black text-brand-black">Recent Orders</h2>
              </div>

              {data.recent_orders.length === 0 ? (
                <div className="p-8 text-center text-sm text-stone-500">
                  No orders have been placed yet.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="min-w-full text-left text-xs">
                    <thead className="bg-stone-50 text-[11px] font-extrabold uppercase tracking-wider text-stone-500">
                      <tr>
                        <th className="px-5 py-3">Transaction</th>
                        <th className="px-4 py-3">Products</th>
                        <th className="px-4 py-3">Customer</th>
                        <th className="px-4 py-3">Location</th>
                        <th className="px-4 py-3">Total</th>
                        <th className="px-4 py-3">Payment</th>
                        <th className="px-4 py-3">Order Status</th>
                        <th className="px-4 py-3">Date</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-stone-100">
                      {data.recent_orders.map((order) => (
                        <tr key={order.id} className="hover:bg-stone-50/70">
                          <td className="whitespace-nowrap px-5 py-3">
                            <div className="font-black text-brand-black">{order.tran_id}</div>
                            <Link
                              to={`/admin/orders/${order.id}`}
                              className="mt-1 inline-flex items-center gap-1 text-[11px] font-bold text-[#005D7E] hover:underline"
                            >
                              <ClipboardList className="h-3 w-3" />
                              Prepare order
                            </Link>
                          </td>
                          <td className="px-4 py-3">
                            {(() => {
                              const items = order.order_items || [];
                              if (items.length === 0) {
                                return (
                                  <span className="text-[11px] italic text-stone-400">
                                    No item snapshots
                                  </span>
                                );
                              }
                              return (
                                <div className="space-y-0.5">
                                  {items.map((item) => (
                                    <div key={item.id}>
                                      <div className="font-semibold text-stone-800">
                                        {item.quantity}× {item.product_name_snapshot}
                                      </div>
                                      {item.variant_snapshot && (
                                        <div className="text-[11px] text-stone-500">
                                          {formatVariantSnapshot(item.variant_snapshot)}
                                        </div>
                                      )}
                                    </div>
                                  ))}
                                </div>
                              );
                            })()}
                          </td>
                          <td className="px-4 py-3">
                            <div className="font-semibold text-stone-800">
                              {order.customer_name}
                            </div>
                            <div className="text-[11px] text-stone-500">
                              {order.customer_phone}
                            </div>
                          </td>
                          <td className="px-4 py-3 text-stone-700">
                            {(() => {
                              const rawMapUrl =
                                order.map_url ||
                                (typeof order.shipping_lat === 'number' &&
                                typeof order.shipping_lng === 'number'
                                  ? `https://www.google.com/maps?q=${order.shipping_lat},${order.shipping_lng}`
                                  : null);
                              const safeMapUrl =
                                rawMapUrl && /^https?:\/\//i.test(rawMapUrl) ? rawMapUrl : null;
                              return safeMapUrl ? (
                                <a
                                  href={safeMapUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center gap-1 whitespace-nowrap font-bold text-[#005D7E] hover:underline"
                                >
                                  <MapPin className="h-3 w-3" />
                                  Map
                                  <ExternalLink className="h-3 w-3" />
                                </a>
                              ) : (
                                <span className="line-clamp-1 max-w-[180px] text-stone-500">
                                  {order.shipping_address || formatUsd(order.shipping_fee)}
                                </span>
                              );
                            })()}
                          </td>
                          <td className="whitespace-nowrap px-4 py-3 font-bold text-stone-800">
                            {formatUsd(order.total_amount)}
                          </td>
                          <td className="whitespace-nowrap px-4 py-3">
                            <PaymentStatusBadge status={order.payment_status} />
                          </td>
                          <td className="whitespace-nowrap px-4 py-3">
                            <OrderStatusBadge status={order.order_status} />
                          </td>
                          <td className="whitespace-nowrap px-4 py-3 text-stone-500">
                            {formatDateTime(order.created_at)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </>
        )}
      </SectionState>
    </div>
  );
};
