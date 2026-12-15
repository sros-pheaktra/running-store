import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  DollarSign,
  MapPin,
  QrCode,
  RefreshCw,
} from 'lucide-react';
import { adminFetch } from './adminApi';
import { OverviewData } from './types';
import {
  OrderStatusBadge,
  PaymentStatusBadge,
  SectionState,
  formatDateTime,
  formatUsd,
} from './AdminBadges';

export const OverviewSection: React.FC = () => {
  const [data, setData] = useState<OverviewData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const result = await adminFetch<OverviewData>('/admin/overview');
      setData(result);
    } catch (err: any) {
      setError(err?.message || 'Failed to load overview data.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const totalZoneOrders = (data?.phnom_penh_orders || 0) + (data?.province_orders || 0);
  const phnomPenhPct = totalZoneOrders
    ? Math.round(((data?.phnom_penh_orders || 0) / totalZoneOrders) * 100)
    : 0;
  const provincePct = totalZoneOrders ? 100 - phnomPenhPct : 0;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-black tracking-tight text-brand-black sm:text-3xl">
            Overview
          </h1>
          <p className="mt-1 text-sm text-stone-600">
            Store performance, paid orders, inventory alerts, and delivery split.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void load()}
          disabled={loading}
          className="inline-flex items-center gap-1.5 rounded-xl border border-stone-300 bg-white px-3.5 py-2 text-xs font-bold text-stone-700 transition hover:bg-stone-50 disabled:opacity-50"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
          Refresh
        </button>
      </div>

      <SectionState loading={loading && !data} error={error} onRetry={load}>
        {data && (
          <>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
              <div className="rounded-2xl border border-stone-200 bg-white p-5">
                <div className="flex items-start justify-between gap-3">
                  <span className="text-[11px] font-extrabold uppercase tracking-wider text-stone-400">
                    Total Revenue (USD)
                  </span>
                  <span className="rounded-lg bg-emerald-100 p-2 text-emerald-700">
                    <DollarSign className="h-4 w-4" />
                  </span>
                </div>
                <div className="mt-3 text-3xl font-black text-brand-black">
                  {formatUsd(data.total_revenue)}
                </div>
                <p className="mt-1 text-xs text-stone-500">Sum of paid orders</p>
              </div>

              <div className="rounded-2xl border border-stone-200 bg-white p-5">
                <div className="flex items-start justify-between gap-3">
                  <span className="text-[11px] font-extrabold uppercase tracking-wider text-stone-400">
                    Paid KHQR Orders
                  </span>
                  <span className="rounded-lg bg-sky-100 p-2 text-sky-700">
                    <QrCode className="h-4 w-4" />
                  </span>
                </div>
                <div className="mt-3 text-3xl font-black text-brand-black">
                  {data.paid_orders}
                </div>
                <p className="mt-1 text-xs text-stone-500">
                  Confirmed payments out of {data.total_orders} orders
                </p>
              </div>

              <div className="rounded-2xl border border-stone-200 bg-white p-5">
                <div className="flex items-start justify-between gap-3">
                  <span className="text-[11px] font-extrabold uppercase tracking-wider text-stone-400">
                    Low-Stock Variants
                  </span>
                  <span
                    className={`rounded-lg p-2 ${
                      data.low_stock_count > 0
                        ? 'bg-amber-100 text-amber-700'
                        : 'bg-stone-100 text-stone-500'
                    }`}
                  >
                    <AlertTriangle className="h-4 w-4" />
                  </span>
                </div>
                <div
                  className={`mt-3 text-3xl font-black ${
                    data.low_stock_count > 0 ? 'text-amber-700' : 'text-brand-black'
                  }`}
                >
                  {data.low_stock_count}
                </div>
                <p className="mt-1 text-xs text-stone-500">Variants with stock &le; 3</p>
              </div>

              <div className="rounded-2xl border border-stone-200 bg-white p-5">
                <div className="flex items-start justify-between gap-3">
                  <span className="text-[11px] font-extrabold uppercase tracking-wider text-stone-400">
                    Delivery Split
                  </span>
                  <span className="rounded-lg bg-stone-100 p-2 text-stone-600">
                    <MapPin className="h-4 w-4" />
                  </span>
                </div>
                <div className="mt-3 flex items-baseline gap-2">
                  <span className="text-2xl font-black text-brand-black">
                    {data.phnom_penh_orders}
                  </span>
                  <span className="text-xs font-bold text-stone-400">Phnom Penh</span>
                  <span className="text-xs text-stone-300">/</span>
                  <span className="text-2xl font-black text-brand-black">
                    {data.province_orders}
                  </span>
                  <span className="text-xs font-bold text-stone-400">Provinces</span>
                </div>
                <div className="mt-3 flex h-2 overflow-hidden rounded-full bg-stone-100">
                  <div
                    className="h-full bg-brand-black transition-all"
                    style={{ width: `${phnomPenhPct}%` }}
                  />
                  <div
                    className="h-full bg-brand-volt transition-all"
                    style={{ width: `${provincePct}%` }}
                  />
                </div>
                <div className="mt-2 flex justify-between text-[11px] font-semibold text-stone-500">
                  <span>Phnom Penh {phnomPenhPct}%</span>
                  <span>Provinces {provincePct}%</span>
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
                <p className="mt-0.5 text-xs text-stone-500">
                  Latest {data.recent_orders.length} order{data.recent_orders.length === 1 ? '' : 's'}
                </p>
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
                        <th className="px-4 py-3">Customer</th>
                        <th className="px-4 py-3">Zone</th>
                        <th className="px-4 py-3">Total</th>
                        <th className="px-4 py-3">Payment</th>
                        <th className="px-4 py-3">Order Status</th>
                        <th className="px-4 py-3">Date</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-stone-100">
                      {data.recent_orders.map((order) => (
                        <tr key={order.id} className="hover:bg-stone-50/70">
                          <td className="whitespace-nowrap px-5 py-3 font-black text-brand-black">
                            {order.tran_id}
                          </td>
                          <td className="px-4 py-3">
                            <div className="font-semibold text-stone-800">
                              {order.customer_name}
                            </div>
                            <div className="text-[11px] text-stone-500">
                              {order.customer_phone}
                            </div>
                          </td>
                          <td className="whitespace-nowrap px-4 py-3 text-stone-700">
                            {order.delivery_zone === 'PHNOM_PENH' ? 'Phnom Penh' : 'Provinces'}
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
