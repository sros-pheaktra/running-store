import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowRight,
  Boxes,
  CalendarDays,
  CheckCircle2,
  Clock,
  DollarSign,
  Images,
  Loader2,
  Package,
  Plus,
  RefreshCw,
  Send,
  ShoppingBag,
  TrendingUp,
  Users,
} from 'lucide-react';
import { adminFetch } from './adminApi';
import {
  AdminOrder,
  AdminSection,
  OverviewData,
  PaymentRecheckResult,
} from './types';
import {
  OrderStatusBadge,
  PaymentStatusBadge,
  SectionState,
  formatDateTime,
  formatUsd,
} from './AdminBadges';
import { useAdminRealtime } from './useAdminRealtime';
import { useToast } from './Toast';
import {
  TELEGRAM_USER_FALLBACK,
  formatTelegramUsername,
} from '../../lib/identity';

function getOrderTelegramDisplay(order: AdminOrder): string | null {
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

type PeriodKey = 'today' | '7d' | '30d' | 'all';
type StockFilter = 'all' | 'low' | 'out';

function normalizeOverview(raw: Partial<OverviewData>): OverviewData {
  const totalOrders = Number(raw.total_orders || 0);
  const paidOrders = Number(raw.paid_orders || 0);
  const totalRevenue = Number(raw.total_revenue || 0);
  const fallbackPeriod = {
    revenue: totalRevenue,
    paid_orders: paidOrders,
    orders: totalOrders,
    aov: paidOrders > 0 ? Number((totalRevenue / paidOrders).toFixed(2)) : 0,
  };
  const periods = {
    today: raw.periods?.today || {
      revenue: 0,
      paid_orders: 0,
      orders: Number(raw.orders_today || 0),
      aov: 0,
    },
    last_7_days: raw.periods?.last_7_days || fallbackPeriod,
    last_30_days: raw.periods?.last_30_days || fallbackPeriod,
    all_time: raw.periods?.all_time || fallbackPeriod,
  };
  const customers = raw.customers || {
    active_customers: Number(raw.active_users || 0),
    new_customers_7d: 0,
    new_customers_30d: 0,
    returning_buyers: 0,
    telegram_users: 0,
  };
  const systemHealth: OverviewData['system_health'] = raw.system_health || {
    api: { status: 'operational', host: 'api.glit.store' },
    payment: {
      status: 'operational',
      webhook_path: '/api/webhooks/bakong',
      reconciliation_enabled: true,
      reconciliation_running: false,
      paused: false,
      cooldown_until: null,
      quota_used: 0,
      quota_limit: 100,
      last_run_at: null,
      last_error: null,
    },
    telegram: { status: 'not_configured', configured: false, username: null },
    overall: 'degraded',
  };

  return {
    total_revenue: totalRevenue,
    paid_orders: paidOrders,
    low_stock_count: Number(raw.low_stock_count || 0),
    total_orders: totalOrders,
    orders_today: Number(raw.orders_today || 0),
    active_users: Number(raw.active_users || 0),
    low_stock_variants: raw.low_stock_variants || [],
    recent_orders: raw.recent_orders || [],
    periods,
    aov: raw.aov ?? periods.last_30_days.aov,
    pending_verification_count: Number(raw.pending_verification_count || 0),
    customers,
    action_queue: raw.action_queue || {
      paid_unfulfilled_count: 0,
      paid_unfulfilled: [],
      stuck_payments_count: 0,
      stuck_payments: [],
    },
    daily_revenue: raw.daily_revenue || [],
    all_time_daily_revenue:
      raw.all_time_daily_revenue || raw.daily_revenue || [],
    top_products: raw.top_products || [],
    system_health: systemHealth,
  };
}

const PERIOD_OPTIONS: Array<{ value: PeriodKey; label: string }> = [
  { value: 'today', label: 'Today' },
  { value: '7d', label: '7D' },
  { value: '30d', label: '30D' },
  { value: 'all', label: 'All' },
];

function aggregateMonthly(
  points: OverviewData['daily_revenue']
): OverviewData['daily_revenue'] {
  const buckets = new Map<string, OverviewData['daily_revenue'][number]>();
  for (const point of points) {
    const monthKey = point.date.slice(0, 7);
    if (!/^\d{4}-\d{2}$/.test(monthKey)) continue;
    const current = buckets.get(monthKey) || {
      date: monthKey,
      revenue: 0,
      paid_orders: 0,
      orders: 0,
    };
    current.revenue += Number(point.revenue || 0);
    current.paid_orders += Number(point.paid_orders || 0);
    current.orders += Number(point.orders || 0);
    buckets.set(monthKey, current);
  }
  return Array.from(buckets.values())
    .sort((a, b) => a.date.localeCompare(b.date))
    .map((bucket) => ({
      ...bucket,
      revenue: Number(bucket.revenue.toFixed(2)),
    }));
}

function nextFulfillmentStep(
  status: string
): { status: string; label: string; shortLabel: string } | null {
  switch (status) {
    case 'PENDING_VERIFICATION':
      return { status: 'PROCESSING', label: 'Start Processing', shortLabel: 'Process' };
    case 'PROCESSING':
    case 'PACKED':
      return { status: 'SHIPPED', label: 'Mark Shipped', shortLabel: 'Ship' };
    case 'SHIPPED':
      return { status: 'DELIVERED', label: 'Mark Delivered', shortLabel: 'Deliver' };
    default:
      return null;
  }
}

function formatDayLabel(dateKey: string): string {
  if (/^\d{4}-\d{2}$/.test(dateKey)) {
    const date = new Date(`${dateKey}-01T00:00:00Z`);
    if (Number.isNaN(date.getTime())) return dateKey;
    return date.toLocaleDateString('en-US', {
      month: 'short',
      year: '2-digit',
      timeZone: 'UTC',
    });
  }
  const date = new Date(`${dateKey}T00:00:00Z`);
  if (Number.isNaN(date.getTime())) return dateKey;
  return date.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  });
}

function healthTone(status: string): {
  dot: string;
  text: string;
  label: string;
} {
  if (status === 'operational') {
    return { dot: 'bg-emerald-500', text: 'text-emerald-700', label: 'Healthy' };
  }
  if (status === 'disabled' || status === 'not_configured') {
    return {
      dot: 'bg-stone-400',
      text: 'text-stone-500',
      label: status === 'disabled' ? 'Disabled' : 'Unset',
    };
  }
  return { dot: 'bg-red-500', text: 'text-red-700', label: 'Degraded' };
}

function HealthIndicator({ health }: { health: OverviewData['system_health'] }) {
  const tone = healthTone(health.overall);
  const title = [
    `API (${health.api.host}): ${health.api.status}`,
    `Payments: ${health.payment.status}`,
    `Telegram: ${health.telegram.status}`,
  ].join(' · ');
  return (
    <span
      title={title}
      className="inline-flex items-center gap-1.5 rounded-full border border-stone-200/80 bg-white px-2.5 py-1 text-[11px] font-medium text-stone-600"
    >
      <span className={`h-1.5 w-1.5 rounded-full ${tone.dot}`} />
      {health.overall === 'operational' ? 'Systems healthy' : 'Degraded'}
    </span>
  );
}

export const OverviewSection: React.FC<{
  onNavigateSection?: (
    section: AdminSection,
    options?: { createProduct?: boolean; stockFilter?: StockFilter }
  ) => void;
  canManagePayments?: boolean;
  canManageContent?: boolean;
}> = ({
  onNavigateSection,
  canManagePayments = true,
  canManageContent = true,
}) => {
  const { showToast } = useToast();
  const navigate = useNavigate();
  const [data, setData] = useState<OverviewData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [period, setPeriod] = useState<PeriodKey>('today');
  const [busyOrderId, setBusyOrderId] = useState<string | null>(null);
  const [recheckingId, setRecheckingId] = useState<string | null>(null);
  const [reconciling, setReconciling] = useState(false);

  const load = useCallback(async (showLoader = true) => {
    if (showLoader) {
      setLoading(true);
      setError(null);
    }
    try {
      const result = await adminFetch<Partial<OverviewData>>('/admin/overview');
      setData(normalizeOverview(result || {}));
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
    tables: [
      'orders',
      'order_items',
      'products',
      'product_variants',
      'event_slides',
    ],
    onUpdate: () => load(false),
  });

  const periodStats = useMemo(() => {
    if (!data) return null;
    if (period === 'today') return data.periods.today;
    if (period === '30d') return data.periods.last_30_days;
    if (period === 'all') return data.periods.all_time;
    return data.periods.last_7_days;
  }, [data, period]);

  const periodLabel =
    period === 'today'
      ? 'Today'
      : period === '30d'
        ? '30d'
        : period === 'all'
          ? 'All time'
          : '7d';

  const chartWindow = useMemo(() => {
    if (!data) return [];
    if (period === 'all') {
      const allTimeSeries = data.all_time_daily_revenue;
      return allTimeSeries.length > 45
        ? aggregateMonthly(allTimeSeries)
        : allTimeSeries;
    }
    const days = period === '30d' ? 30 : 7;
    return data.daily_revenue.slice(-days);
  }, [data, period]);

  const chartMax = useMemo(
    () => Math.max(...chartWindow.map((point) => point.revenue), 0),
    [chartWindow]
  );
  const chartTotal = useMemo(
    () => chartWindow.reduce((sum, point) => sum + point.revenue, 0),
    [chartWindow]
  );
  const chartPaidOrders = useMemo(
    () => chartWindow.reduce((sum, point) => sum + point.paid_orders, 0),
    [chartWindow]
  );

  const handleUpdateOrder = async (order: AdminOrder) => {
    const step = nextFulfillmentStep(order.order_status);
    if (!step) return;
    setBusyOrderId(order.id);
    try {
      await adminFetch(`/admin/orders/${order.id}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ order_status: step.status }),
      });
      showToast(`${order.tran_id} marked as ${step.label.replace(/^Mark /, '')}.`);
      await load(false);
    } catch (err: any) {
      showToast(err?.message || 'Failed to update order status.', 'error');
    } finally {
      setBusyOrderId(null);
    }
  };

  const handleRecheckPayment = async (order: AdminOrder) => {
    setRecheckingId(order.id);
    try {
      const result = await adminFetch<PaymentRecheckResult>(
        `/admin/payments/${encodeURIComponent(order.tran_id)}/recheck`,
        { method: 'POST', body: JSON.stringify({}) }
      );
      showToast(result.message || `Rechecked ${order.tran_id}.`);
      await load(false);
    } catch (err: any) {
      showToast(err?.message || 'Failed to recheck payment.', 'error');
    } finally {
      setRecheckingId(null);
    }
  };

  const handleRunReconciliation = async () => {
    setReconciling(true);
    try {
      const summary = await adminFetch<{
        checked: number;
        paid: number;
        failed: number;
        stillPending: number;
        gatewayErrors: number;
      }>('/admin/payments/recheck-pending', {
        method: 'POST',
        body: JSON.stringify({}),
      });
      showToast(
        `Checked ${summary.checked}: ${summary.paid} paid, ${summary.failed} failed, ${summary.stillPending} pending.`
      );
      await load(false);
    } catch (err: any) {
      showToast(err?.message || 'Failed to run reconciliation.', 'error');
    } finally {
      setReconciling(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-brand-black">
            Overview
          </h1>
          <p className="mt-1 text-xs text-stone-500">
            Revenue, fulfillment queue, and service health.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {data && <HealthIndicator health={data.system_health} />}
          <div
            role="group"
            aria-label="Revenue period"
            className="inline-flex rounded-lg border border-stone-200/80 bg-white p-0.5"
          >
            {PERIOD_OPTIONS.map((option) => (
              <button
                key={option.value}
                type="button"
                onClick={() => setPeriod(option.value)}
                aria-pressed={period === option.value}
                className={`rounded-md px-2.5 py-1 text-[11px] font-medium transition ${
                  period === option.value
                    ? 'bg-brand-black text-white'
                    : 'text-stone-500 hover:text-brand-black'
                }`}
              >
                {option.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      <SectionState loading={loading && !data} error={error} onRetry={load}>
        {data && periodStats && (
          <>
            {/* 1. KPI Row */}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-5">
              {[
                {
                  label: 'Revenue',
                  value: formatUsd(periodStats.revenue),
                  sub: `${periodLabel} · ${periodStats.paid_orders} paid`,
                  icon: DollarSign,
                },
                {
                  label: 'Orders',
                  value: String(periodStats.orders),
                  sub: `${Math.max(periodStats.orders - periodStats.paid_orders, 0)} unpaid`,
                  icon: ShoppingBag,
                },
                {
                  label: 'Pending verify',
                  value: String(data.pending_verification_count),
                  sub: 'Awaiting KHQR check',
                  icon: Clock,
                },
                {
                  label: 'Avg order',
                  value: formatUsd(periodStats.aov),
                  sub: `Paid · ${periodLabel}`,
                  icon: TrendingUp,
                },
                {
                  label: 'Customers',
                  value: String(data.customers.active_customers),
                  sub: `+${data.customers.new_customers_30d} (30d) · ${data.customers.telegram_users} TG`,
                  icon: Users,
                },
              ].map((kpi) => {
                const Icon = kpi.icon;
                return (
                  <div
                    key={kpi.label}
                    className="rounded-xl border border-stone-200/80 bg-white px-4 py-3.5"
                  >
                    <div className="flex items-center justify-between text-[11px] text-stone-400">
                      <span>{kpi.label}</span>
                      <Icon className="h-3.5 w-3.5" />
                    </div>
                    <div className="mt-2 text-2xl font-bold tabular-nums text-brand-black">
                      {kpi.value}
                    </div>
                    <div className="mt-0.5 text-[11px] text-stone-400">{kpi.sub}</div>
                  </div>
                );
              })}
            </div>

            {/* 2. Action Queue */}
            <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
              {/* Orders to Fulfill */}
              <div className="rounded-xl border border-stone-200/80 bg-white">
                <div className="flex items-center justify-between border-b border-stone-100 px-4 py-3">
                  <div className="flex items-center gap-2">
                    <Package className="h-3.5 w-3.5 text-stone-400" />
                    <h2 className="text-xs font-semibold text-brand-black">
                      To fulfill
                    </h2>
                  </div>
                  <span className="text-xs tabular-nums text-stone-400">
                    {data.action_queue.paid_unfulfilled_count}
                  </span>
                </div>
                <div className="space-y-2 p-3.5">
                  {data.action_queue.paid_unfulfilled.length === 0 ? (
                    <div className="flex items-center gap-2 rounded-lg bg-stone-50 px-3 py-2.5 text-xs text-stone-500">
                      <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                      All paid orders fulfilled.
                    </div>
                  ) : (
                    data.action_queue.paid_unfulfilled.map((order) => {
                      const step = nextFulfillmentStep(order.order_status);
                      const busy = busyOrderId === order.id;
                      return (
                        <div
                          key={order.id}
                          className="rounded-lg border border-stone-100 bg-stone-50/50 p-2.5"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <Link
                                to={`/admin/orders/${order.id}`}
                                className="block truncate font-mono text-xs font-semibold text-brand-black hover:underline"
                              >
                                {order.tran_id}
                              </Link>
                              <div className="truncate text-[11px] text-stone-500">
                                {order.customer_name}
                                {getOrderTelegramDisplay(order)
                                  ? ` · ${getOrderTelegramDisplay(order)}`
                                  : ''}
                              </div>
                            </div>
                            <span className="shrink-0 text-xs font-semibold tabular-nums text-brand-black">
                              {formatUsd(order.total_amount)}
                            </span>
                          </div>
                          <div className="mt-2 flex items-center justify-between gap-2">
                            <OrderStatusBadge status={order.order_status} />
                            {step && (
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => void handleUpdateOrder(order)}
                                className="inline-flex items-center gap-1 rounded-md bg-brand-black px-2 py-1 text-[11px] font-medium text-white transition hover:bg-stone-800 disabled:opacity-50"
                              >
                                {busy ? (
                                  <Loader2 className="h-3 w-3 animate-spin" />
                                ) : (
                                  <ArrowRight className="h-3 w-3" />
                                )}
                                {step.shortLabel}
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })
                  )}
                  {data.action_queue.paid_unfulfilled_count >
                    data.action_queue.paid_unfulfilled.length && (
                    <button
                      type="button"
                      onClick={() => onNavigateSection?.('orders')}
                      className="w-full rounded-lg py-1.5 text-[11px] text-stone-500 transition hover:bg-stone-50 hover:text-brand-black"
                    >
                      View all in orders
                    </button>
                  )}
                </div>
              </div>

              {/* Unverified Payments */}
              <div className="rounded-xl border border-stone-200/80 bg-white">
                <div className="flex items-center justify-between border-b border-stone-100 px-4 py-3">
                  <div className="flex items-center gap-2">
                    <AlertTriangle className="h-3.5 w-3.5 text-stone-400" />
                    <h2 className="text-xs font-semibold text-brand-black">
                      Payments to check
                    </h2>
                  </div>
                  <span className="text-xs tabular-nums text-stone-400">
                    {data.action_queue.stuck_payments_count}
                  </span>
                </div>
                <div className="space-y-2 p-3.5">
                  <div className="flex items-center justify-between gap-2 rounded-lg border border-stone-100 bg-stone-50/70 px-3 py-2">
                    <div className="min-w-0 text-[11px]">
                      <div className="font-medium text-stone-700">
                        Quota {data.system_health.payment.quota_used}/
                        {data.system_health.payment.quota_limit}
                      </div>
                      {data.system_health.payment.last_run_at && (
                        <div className="truncate text-[10px] text-stone-400">
                          Last run {formatDateTime(data.system_health.payment.last_run_at)}
                        </div>
                      )}
                    </div>
                    {canManagePayments && (
                      <button
                        type="button"
                        onClick={() => void handleRunReconciliation()}
                        disabled={reconciling}
                        className="inline-flex shrink-0 items-center gap-1 rounded-md border border-stone-200 bg-white px-2 py-1 text-[10px] font-medium text-stone-700 transition hover:border-brand-black disabled:opacity-50"
                      >
                        {reconciling ? (
                          <Loader2 className="h-3 w-3 animate-spin" />
                        ) : (
                          <RefreshCw className="h-3 w-3" />
                        )}
                        Recheck all
                      </button>
                    )}
                  </div>

                  {data.action_queue.stuck_payments.length === 0 ? (
                    <div className="flex items-center gap-2 rounded-lg bg-stone-50 px-3 py-2.5 text-xs text-stone-500">
                      <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                      No stuck payments.
                    </div>
                  ) : (
                    data.action_queue.stuck_payments.map((order) => {
                      const busy = recheckingId === order.id;
                      return (
                        <div
                          key={order.id}
                          className="rounded-lg border border-stone-100 bg-stone-50/50 p-2.5"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <Link
                                to={`/admin/orders/${order.id}`}
                                className="block truncate font-mono text-xs font-semibold text-brand-black hover:underline"
                              >
                                {order.tran_id}
                              </Link>
                              <div className="truncate text-[11px] text-stone-500">
                                {order.customer_name} ·{' '}
                                {formatDateTime(order.created_at)}
                              </div>
                            </div>
                            <span className="shrink-0 text-xs font-semibold tabular-nums text-brand-black">
                              {formatUsd(order.total_amount)}
                            </span>
                          </div>
                          <div className="mt-2 flex items-center justify-between gap-2">
                            <PaymentStatusBadge status={order.payment_status} />
                            {canManagePayments && (
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => void handleRecheckPayment(order)}
                                className="inline-flex items-center gap-1 rounded-md border border-stone-200 bg-white px-2 py-1 text-[10px] font-medium text-stone-700 transition hover:border-brand-black disabled:opacity-50"
                              >
                                {busy ? (
                                  <Loader2 className="h-3 w-3 animate-spin" />
                                ) : (
                                  <RefreshCw className="h-3 w-3" />
                                )}
                                Recheck
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>

              {/* Low Stock */}
              <div className="rounded-xl border border-stone-200/80 bg-white">
                <div className="flex items-center justify-between border-b border-stone-100 px-4 py-3">
                  <div className="flex items-center gap-2">
                    <Boxes className="h-3.5 w-3.5 text-stone-400" />
                    <h2 className="text-xs font-semibold text-brand-black">
                      Low stock
                    </h2>
                  </div>
                  <span className="text-xs tabular-nums text-stone-400">
                    {data.low_stock_count}
                  </span>
                </div>
                <div className="space-y-2 p-3.5">
                  {data.low_stock_variants.length === 0 ? (
                    <div className="flex items-center gap-2 rounded-lg bg-stone-50 px-3 py-2.5 text-xs text-stone-500">
                      <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                      Stock levels healthy.
                    </div>
                  ) : (
                    data.low_stock_variants.slice(0, 5).map((variant) => (
                      <div
                        key={variant.id}
                        className="flex items-center justify-between gap-2 rounded-lg border border-stone-100 bg-stone-50/50 px-3 py-2 text-xs"
                      >
                        <div className="min-w-0">
                          <div className="truncate font-medium text-brand-black">
                            {variant.product_name}
                          </div>
                          <div className="truncate text-[11px] text-stone-400">
                            {variant.size} · {variant.color}
                          </div>
                        </div>
                        <span
                          className={`shrink-0 text-[11px] font-medium tabular-nums ${
                            variant.stock_quantity === 0
                              ? 'text-red-600'
                              : 'text-amber-700'
                          }`}
                        >
                          {variant.stock_quantity} left
                        </span>
                      </div>
                    ))
                  )}
                  <button
                    type="button"
                    onClick={() =>
                      onNavigateSection?.('stock', { stockFilter: 'low' })
                    }
                    className="w-full rounded-lg border border-stone-200/80 py-1.5 text-[11px] font-medium text-stone-600 transition hover:border-brand-black hover:text-brand-black"
                  >
                    Manage stock
                  </button>
                </div>
              </div>
            </div>

            {/* 3. Revenue Chart & Top Products */}
            <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
              <div className="rounded-xl border border-stone-200/80 bg-white xl:col-span-2">
                <div className="flex items-baseline justify-between border-b border-stone-100 px-5 py-3.5">
                  <div>
                    <h2 className="text-xs font-semibold text-brand-black">
                      Revenue
                    </h2>
                    <p className="text-[11px] text-stone-400">
                      {period === 'all'
                        ? 'All-time paid revenue'
                        : `Paid · ${periodLabel}`}
                    </p>
                  </div>
                  <div className="text-right">
                    <div className="text-sm font-semibold tabular-nums text-brand-black">
                      {formatUsd(chartTotal)}
                    </div>
                    <div className="text-[10px] text-stone-400">
                      {chartPaidOrders} paid
                    </div>
                  </div>
                </div>
                <div className="p-5">
                  <div className="flex h-44 items-end gap-1 sm:gap-1.5">
                    {chartWindow.map((point, index) => {
                      const height =
                        chartMax > 0
                          ? Math.round((point.revenue / chartMax) * 100)
                          : 0;
                      const label = formatDayLabel(point.date);
                      const showLabel =
                        chartWindow.length <= 7 ||
                        index === 0 ||
                        index === chartWindow.length - 1 ||
                        index % 5 === 0;
                      return (
                        <div
                          key={point.date}
                          className="group flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-1"
                          title={`${label}: ${formatUsd(point.revenue)} · ${point.paid_orders} paid`}
                        >
                          <div className="flex w-full flex-1 items-end justify-center">
                            <div
                              className={`w-full max-w-[24px] rounded-t transition-colors ${
                                point.revenue > 0
                                  ? 'bg-brand-black group-hover:bg-stone-600'
                                  : 'bg-stone-100'
                              }`}
                              style={{
                                height: `${
                                  point.revenue > 0 ? Math.max(height, 5) : 2
                                }%`,
                              }}
                            />
                          </div>
                          <span
                            className={`h-3 whitespace-nowrap text-[9px] text-stone-400 ${
                              showLabel ? '' : 'invisible'
                            }`}
                          >
                            {showLabel ? label : '\u00A0'}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>

              <div className="rounded-xl border border-stone-200/80 bg-white">
                <div className="border-b border-stone-100 px-5 py-3.5">
                  <h2 className="text-xs font-semibold text-brand-black">
                    Top products
                  </h2>
                  <p className="text-[11px] text-stone-400">By units on paid orders</p>
                </div>
                <div className="p-5">
                  {data.top_products.length === 0 ? (
                    <p className="py-6 text-center text-xs text-stone-400">
                      No paid sales yet.
                    </p>
                  ) : (
                    <div className="space-y-3">
                      {data.top_products.map((product, index) => {
                        const maxUnits = Math.max(
                          ...data.top_products.map((item) => item.units_sold),
                          1
                        );
                        const width = Math.max(
                          Math.round((product.units_sold / maxUnits) * 100),
                          6
                        );
                        return (
                          <div key={product.name}>
                            <div className="flex items-baseline justify-between gap-2 text-xs">
                              <span className="truncate text-stone-700">
                                <span className="mr-1.5 font-mono text-[10px] text-stone-400">
                                  {index + 1}.
                                </span>
                                {product.name}
                              </span>
                              <span className="shrink-0 tabular-nums text-[11px] text-stone-500">
                                {product.units_sold}u · {formatUsd(product.revenue)}
                              </span>
                            </div>
                            <div className="mt-1 h-1 overflow-hidden rounded-full bg-stone-100">
                              <div
                                className="h-full rounded-full bg-brand-black"
                                style={{ width: `${width}%` }}
                              />
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* 4. Recent Orders */}
            <div className="overflow-hidden rounded-xl border border-stone-200/80 bg-white">
              <div className="flex items-center justify-between border-b border-stone-100 px-5 py-3.5">
                <h2 className="text-xs font-semibold text-brand-black">
                  Recent orders
                </h2>
                <button
                  type="button"
                  onClick={() => onNavigateSection?.('orders')}
                  className="inline-flex items-center gap-1 text-xs font-medium text-stone-500 transition hover:text-brand-black"
                >
                  All orders
                  <ArrowRight className="h-3 w-3" />
                </button>
              </div>

              {data.recent_orders.length === 0 ? (
                <div className="p-8 text-center text-xs text-stone-400">
                  No orders yet.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="min-w-full divide-y divide-stone-100 text-left text-xs">
                    <thead className="text-[11px] font-medium text-stone-400">
                      <tr>
                        <th className="px-5 py-2.5">Order</th>
                        <th className="px-4 py-2.5">Customer</th>
                        <th className="hidden px-4 py-2.5 md:table-cell">Items</th>
                        <th className="px-4 py-2.5 text-right">Total</th>
                        <th className="px-4 py-2.5">Payment</th>
                        <th className="px-4 py-2.5">Status</th>
                        <th className="hidden px-5 py-2.5 sm:table-cell">Time</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-stone-100">
                      {data.recent_orders.map((order) => {
                        const items = order.order_items || [];
                        return (
                          <tr
                            key={order.id}
                            onClick={() => navigate(`/admin/orders/${order.id}`)}
                            className="cursor-pointer transition hover:bg-stone-50/70"
                          >
                            <td className="whitespace-nowrap px-5 py-3">
                              <Link
                                to={`/admin/orders/${order.id}`}
                                onClick={(e) => e.stopPropagation()}
                                className="font-mono font-medium text-brand-black hover:underline"
                              >
                                {order.tran_id}
                              </Link>
                            </td>
                            <td className="px-4 py-3">
                              <div className="font-medium text-brand-black">
                                {order.customer_name}
                              </div>
                              <div className="text-[11px] text-stone-400">
                                {getOrderTelegramDisplay(order) || order.customer_phone}
                              </div>
                            </td>
                            <td className="hidden max-w-[200px] px-4 py-3 text-[11px] text-stone-500 md:table-cell">
                              {items.length === 0 ? (
                                <span className="text-stone-300">—</span>
                              ) : (
                                <div className="truncate">
                                  {items
                                    .map((i) => `${i.quantity}× ${i.product_name_snapshot}`)
                                    .join(', ')}
                                </div>
                              )}
                            </td>
                            <td className="whitespace-nowrap px-4 py-3 text-right font-semibold tabular-nums text-brand-black">
                              {formatUsd(order.total_amount)}
                            </td>
                            <td className="whitespace-nowrap px-4 py-3">
                              <PaymentStatusBadge status={order.payment_status} />
                            </td>
                            <td className="whitespace-nowrap px-4 py-3">
                              <OrderStatusBadge status={order.order_status} />
                            </td>
                            <td className="hidden whitespace-nowrap px-5 py-3 text-[11px] text-stone-400 sm:table-cell">
                              {formatDateTime(order.created_at)}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            {/* 5. Shortcuts & Health */}
            <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
              <div className="rounded-xl border border-stone-200/80 bg-white p-4 xl:col-span-2">
                <div className="mb-3 text-xs font-semibold text-brand-black">
                  Shortcuts
                </div>
                <div
                  className={`grid grid-cols-1 gap-2.5 ${
                    canManageContent ? 'sm:grid-cols-3' : 'sm:grid-cols-2'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() =>
                      onNavigateSection?.('catalog', { createProduct: true })
                    }
                    className="flex items-center gap-2.5 rounded-lg border border-stone-200/80 p-3 text-left transition hover:border-brand-black"
                  >
                    <Plus className="h-4 w-4 shrink-0 text-stone-500" />
                    <div className="min-w-0">
                      <div className="text-xs font-medium text-brand-black">
                        New product
                      </div>
                      <div className="truncate text-[11px] text-stone-400">
                        Variants & photos
                      </div>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      onNavigateSection?.('stock', { stockFilter: 'low' })
                    }
                    className="flex items-center gap-2.5 rounded-lg border border-stone-200/80 p-3 text-left transition hover:border-brand-black"
                  >
                    <Boxes className="h-4 w-4 shrink-0 text-stone-500" />
                    <div className="min-w-0">
                      <div className="text-xs font-medium text-brand-black">
                        Restock
                      </div>
                      <div className="truncate text-[11px] text-stone-400">
                        Low-stock items
                      </div>
                    </div>
                  </button>

                  {canManageContent && (
                    <button
                      type="button"
                      onClick={() => onNavigateSection?.('content')}
                      className="flex items-center gap-2.5 rounded-lg border border-stone-200/80 p-3 text-left transition hover:border-brand-black"
                    >
                      <Images className="h-4 w-4 shrink-0 text-stone-500" />
                      <div className="min-w-0">
                        <div className="text-xs font-medium text-brand-black">
                          Home content
                        </div>
                        <div className="truncate text-[11px] text-stone-400">
                          Slides & promos
                        </div>
                      </div>
                    </button>
                  )}
                </div>
              </div>

              <div className="rounded-xl border border-stone-200/80 bg-white p-4">
                <div className="mb-3 text-xs font-semibold text-brand-black">
                  Services
                </div>
                <div className="divide-y divide-stone-100">
                  {(
                    [
                      {
                        key: 'api',
                        label: data.system_health.api.host,
                        status: data.system_health.api.status,
                        icon: CalendarDays,
                      },
                      {
                        key: 'payment',
                        label: 'Bakong webhook',
                        status: data.system_health.payment.status,
                        icon: RefreshCw,
                      },
                      {
                        key: 'telegram',
                        label: data.system_health.telegram.username
                          ? `@${data.system_health.telegram.username.replace(/^@/, '')}`
                          : 'Telegram bot',
                        status: data.system_health.telegram.status,
                        icon: Send,
                      },
                    ] as const
                  ).map((item) => {
                    const tone = healthTone(item.status);
                    const Icon = item.icon;
                    return (
                      <div
                        key={item.key}
                        className="flex items-center justify-between py-2 text-xs"
                      >
                        <span className="flex items-center gap-2 truncate text-stone-600">
                          <Icon className="h-3.5 w-3.5 shrink-0 text-stone-400" />
                          <span className="truncate">{item.label}</span>
                        </span>
                        <span className={`inline-flex items-center gap-1.5 text-[11px] ${tone.text}`}>
                          <span className={`h-1.5 w-1.5 rounded-full ${tone.dot}`} />
                          {tone.label}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          </>
        )}
      </SectionState>
    </div>
  );
};