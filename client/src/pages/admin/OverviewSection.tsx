import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowRight,
  BarChart3,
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

/**
 * Keeps the dashboard safe if the API response is missing newer fields
 * (for example when a local client is pointed at an older deployed API).
 */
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
  { value: 'all', label: 'All Time' },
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
      return {
        status: 'PROCESSING',
        label: 'Start Processing',
        shortLabel: 'Process',
      };
    case 'PROCESSING':
      return { status: 'SHIPPED', label: 'Mark Shipped', shortLabel: 'Ship' };
    case 'PACKED':
      return { status: 'SHIPPED', label: 'Mark Shipped', shortLabel: 'Ship' };
    case 'SHIPPED':
      return {
        status: 'DELIVERED',
        label: 'Mark Delivered',
        shortLabel: 'Deliver',
      };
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
  badge: string;
  label: string;
} {
  if (status === 'operational') {
    return {
      dot: 'bg-emerald-500',
      badge: 'bg-emerald-50 text-emerald-800 ring-emerald-200',
      label: 'Operational',
    };
  }
  if (status === 'disabled' || status === 'not_configured') {
    return {
      dot: 'bg-stone-400',
      badge: 'bg-stone-100 text-stone-600 ring-stone-200',
      label: status === 'disabled' ? 'Disabled' : 'Not configured',
    };
  }
  return {
    dot: 'bg-red-500',
    badge: 'bg-red-50 text-red-700 ring-red-200',
    label: 'Degraded',
  };
}

function HealthPill({ health }: { health: OverviewData['system_health'] }) {
  const tone = healthTone(health.overall);
  const label =
    health.overall === 'operational' ? 'Systems healthy' : 'System degraded';
  const title = [
    `API (${health.api.host}): ${health.api.status}`,
    `Payments: ${health.payment.status}`,
    `Telegram: ${health.telegram.status}`,
  ].join(' · ');
  return (
    <span
      title={title}
      className={`inline-flex items-center gap-2 rounded-full px-3 py-1.5 text-[11px] font-extrabold ring-1 ring-inset ${tone.badge}`}
    >
      <span className={`h-2 w-2 rounded-full ${tone.dot}`} />
      {label}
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
        ? 'Last 30 days'
        : period === 'all'
          ? 'All time'
          : 'Last 7 days';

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
        `Reconciliation checked ${summary.checked} order(s): ${summary.paid} paid, ${summary.failed} failed, ${summary.stillPending} pending.`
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
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-black tracking-tight text-brand-black sm:text-3xl">
            Overview
          </h1>
          <p className="mt-0.5 text-xs font-semibold text-stone-500">
            Store performance, orders needing attention, and system status.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {data && <HealthPill health={data.system_health} />}
          <div
            role="group"
            aria-label="Revenue period"
            className="inline-flex rounded-xl border border-stone-200 bg-white p-1 shadow-sm"
          >
            {PERIOD_OPTIONS.map((option) => (
              <button
                key={option.value}
                type="button"
                onClick={() => setPeriod(option.value)}
                aria-pressed={period === option.value}
                className={`rounded-lg px-3 py-1.5 text-[11px] font-extrabold transition ${
                  period === option.value
                    ? 'bg-brand-black text-brand-volt'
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
            {/* 1. KPI Summary Cards */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-5">
              <div className="rounded-2xl border border-stone-200 bg-white p-5">
                <div className="flex items-start justify-between gap-3">
                  <span className="text-[11px] font-extrabold uppercase tracking-wider text-stone-400">
                    Paid Revenue
                  </span>
                  <span className="rounded-lg bg-emerald-100 p-2 text-emerald-700">
                    <DollarSign className="h-4 w-4" />
                  </span>
                </div>
                <div className="mt-3 text-3xl font-black text-brand-black">
                  {formatUsd(periodStats.revenue)}
                </div>
                <div className="mt-1 text-[11px] font-semibold text-stone-500">
                  {periodLabel} · {periodStats.paid_orders} paid{' '}
                  {periodStats.paid_orders === 1 ? 'order' : 'orders'}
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
                  {periodStats.orders}
                </div>
                <div className="mt-1 text-[11px] font-semibold text-stone-500">
                  {periodLabel} ·{' '}
                  {Math.max(periodStats.orders - periodStats.paid_orders, 0)} not
                  paid
                </div>
              </div>

              <div className="rounded-2xl border border-stone-200 bg-white p-5">
                <div className="flex items-start justify-between gap-3">
                  <span className="text-[11px] font-extrabold uppercase tracking-wider text-stone-400">
                    Pending Verification
                  </span>
                  <span className="rounded-lg bg-amber-100 p-2 text-amber-700">
                    <Clock className="h-4 w-4" />
                  </span>
                </div>
                <div className="mt-3 text-3xl font-black text-brand-black">
                  {data.pending_verification_count}
                </div>
                <div className="mt-1 text-[11px] font-semibold text-stone-500">
                  Awaiting payment confirmation / KHQR
                </div>
              </div>

              <div className="rounded-2xl border border-stone-200 bg-white p-5">
                <div className="flex items-start justify-between gap-3">
                  <span className="text-[11px] font-extrabold uppercase tracking-wider text-stone-400">
                    Average Order Value
                  </span>
                  <span className="rounded-lg bg-violet-100 p-2 text-violet-700">
                    <TrendingUp className="h-4 w-4" />
                  </span>
                </div>
                <div className="mt-3 text-3xl font-black text-brand-black">
                  {formatUsd(periodStats.aov)}
                </div>
                <div className="mt-1 text-[11px] font-semibold text-stone-500">
                  Per paid order · {periodLabel}
                </div>
              </div>

              <div className="rounded-2xl border border-stone-200 bg-white p-5">
                <div className="flex items-start justify-between gap-3">
                  <span className="text-[11px] font-extrabold uppercase tracking-wider text-stone-400">
                    Active Customers
                  </span>
                  <span className="rounded-lg bg-stone-100 p-2 text-stone-700">
                    <Users className="h-4 w-4" />
                  </span>
                </div>
                <div className="mt-3 text-3xl font-black text-brand-black">
                  {data.customers.active_customers}
                </div>
                <div className="mt-1 text-[11px] font-semibold text-stone-500">
                  +{data.customers.new_customers_30d} new (30d) ·{' '}
                  {data.customers.returning_buyers} returning
                </div>
                <div className="mt-1.5 inline-flex items-center gap-1 rounded-full bg-sky-50 px-2 py-0.5 text-[10px] font-extrabold text-sky-700 ring-1 ring-sky-200">
                  <Send className="h-3 w-3" />
                  {data.customers.telegram_users} Telegram users
                </div>
              </div>
            </div>

            {/* 2. Action Queue */}
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-base font-black text-brand-black">
                    Needs Attention
                  </h2>
                  <p className="text-[11px] font-semibold text-stone-500">
                    Action queue for fulfillment, payments, and inventory.
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
                {/* Orders to Fulfill */}
                <div className="rounded-2xl border border-stone-200 bg-white">
                  <div className="flex items-start justify-between gap-3 border-b border-stone-100 p-4">
                    <div className="flex items-start gap-2.5">
                      <span className="rounded-lg bg-sky-100 p-2 text-sky-700">
                        <Package className="h-4 w-4" />
                      </span>
                      <div>
                        <h3 className="text-sm font-black text-brand-black">
                          Orders to Fulfill
                        </h3>
                        <p className="text-[11px] font-semibold text-stone-500">
                          Paid orders not yet delivered
                        </p>
                      </div>
                    </div>
                    <span className="rounded-full bg-sky-100 px-2 py-0.5 text-[10px] font-extrabold text-sky-800">
                      {data.action_queue.paid_unfulfilled_count}
                    </span>
                  </div>
                  <div className="space-y-2 p-4">
                    {data.action_queue.paid_unfulfilled.length === 0 ? (
                      <div className="flex items-center gap-2 rounded-xl bg-emerald-50 px-3 py-2.5 text-xs font-bold text-emerald-800">
                        <CheckCircle2 className="h-4 w-4 shrink-0" />
                        All paid orders are fulfilled.
                      </div>
                    ) : (
                      data.action_queue.paid_unfulfilled.map((order) => {
                        const step = nextFulfillmentStep(order.order_status);
                        const busy = busyOrderId === order.id;
                        return (
                          <div
                            key={order.id}
                            className="rounded-xl border border-stone-200 bg-stone-50/60 p-3"
                          >
                            <div className="flex items-start justify-between gap-2">
                              <div className="min-w-0">
                                <Link
                                  to={`/admin/orders/${order.id}`}
                                  className="block truncate text-xs font-black text-brand-black hover:underline"
                                >
                                  {order.tran_id}
                                </Link>
                                <div className="truncate text-[11px] font-semibold text-stone-500">
                                  {order.customer_name}
                                  {getOrderTelegramDisplay(order)
                                    ? ` · ${getOrderTelegramDisplay(order)}`
                                    : ''}
                                </div>
                              </div>
                              <span className="shrink-0 text-xs font-black text-brand-black">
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
                                  className="inline-flex items-center gap-1 rounded-lg bg-brand-black px-2.5 py-1.5 text-[11px] font-extrabold text-brand-volt transition hover:bg-brand-slate disabled:opacity-50"
                                  title={step.label}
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
                        className="w-full rounded-lg px-2 py-1.5 text-[11px] font-bold text-stone-500 transition hover:bg-stone-100 hover:text-brand-black"
                      >
                        +
                        {data.action_queue.paid_unfulfilled_count -
                          data.action_queue.paid_unfulfilled.length}{' '}
                        more in Orders
                      </button>
                    )}
                  </div>
                </div>

                {/* Unverified / Stuck Payments */}
                <div className="rounded-2xl border border-stone-200 bg-white">
                  <div className="flex items-start justify-between gap-3 border-b border-stone-100 p-4">
                    <div className="flex items-start gap-2.5">
                      <span className="rounded-lg bg-amber-100 p-2 text-amber-700">
                        <AlertTriangle className="h-4 w-4" />
                      </span>
                      <div>
                        <h3 className="text-sm font-black text-brand-black">
                          Unverified / Stuck Payments
                        </h3>
                        <p className="text-[11px] font-semibold text-stone-500">
                          Manual check or KHQR verification needed
                        </p>
                      </div>
                    </div>
                    <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-extrabold text-amber-800">
                      {data.action_queue.stuck_payments_count}
                    </span>
                  </div>
                  <div className="space-y-2 p-4">
                    <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-stone-200 bg-stone-50/70 px-3 py-2">
                      <div className="flex min-w-0 items-center gap-2">
                        <span
                          className={`h-2 w-2 shrink-0 rounded-full ${
                            healthTone(data.system_health.payment.status).dot
                          }`}
                        />
                        <div className="min-w-0">
                          <div className="truncate text-[11px] font-extrabold text-stone-800">
                            Reconciliation:{' '}
                            {
                              healthTone(data.system_health.payment.status)
                                .label
                            }
                          </div>
                          <div className="text-[10px] font-semibold text-stone-500">
                            Quota {data.system_health.payment.quota_used}/
                            {data.system_health.payment.quota_limit} today
                            {data.system_health.payment.last_run_at
                              ? ` · last run ${formatDateTime(
                                  data.system_health.payment.last_run_at
                                )}`
                              : ''}
                          </div>
                        </div>
                      </div>
                      {canManagePayments && (
                        <button
                          type="button"
                          onClick={() => void handleRunReconciliation()}
                          disabled={reconciling}
                          className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-stone-300 bg-white px-2 py-1.5 text-[10px] font-extrabold text-stone-700 transition hover:bg-stone-100 disabled:opacity-50"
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
                      <div className="flex items-center gap-2 rounded-xl bg-emerald-50 px-3 py-2.5 text-xs font-bold text-emerald-800">
                        <CheckCircle2 className="h-4 w-4 shrink-0" />
                        No unverified or stuck payments.
                      </div>
                    ) : (
                      data.action_queue.stuck_payments.map((order) => {
                        const busy = recheckingId === order.id;
                        return (
                          <div
                            key={order.id}
                            className="rounded-xl border border-stone-200 bg-stone-50/60 p-3"
                          >
                            <div className="flex items-start justify-between gap-2">
                              <div className="min-w-0">
                                <Link
                                  to={`/admin/orders/${order.id}`}
                                  className="block truncate text-xs font-black text-brand-black hover:underline"
                                >
                                  {order.tran_id}
                                </Link>
                                <div className="truncate text-[11px] font-semibold text-stone-500">
                                  {order.customer_name} ·{' '}
                                  {formatDateTime(order.created_at)}
                                </div>
                              </div>
                              <span className="shrink-0 text-xs font-black text-brand-black">
                                {formatUsd(order.total_amount)}
                              </span>
                            </div>
                            <div className="mt-2 flex items-center justify-between gap-2">
                              <PaymentStatusBadge
                                status={order.payment_status}
                              />
                              {canManagePayments && (
                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={() =>
                                    void handleRecheckPayment(order)
                                  }
                                  className="inline-flex items-center gap-1 rounded-lg border border-stone-300 bg-white px-2 py-1.5 text-[10px] font-extrabold text-stone-700 transition hover:bg-stone-100 disabled:opacity-50"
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

                {/* Low Stock Alerts */}
                <div className="rounded-2xl border border-stone-200 bg-white">
                  <div className="flex items-start justify-between gap-3 border-b border-stone-100 p-4">
                    <div className="flex items-start gap-2.5">
                      <span className="rounded-lg bg-red-100 p-2 text-red-700">
                        <Boxes className="h-4 w-4" />
                      </span>
                      <div>
                        <h3 className="text-sm font-black text-brand-black">
                          Low Stock Alerts
                        </h3>
                        <p className="text-[11px] font-semibold text-stone-500">
                          Variants with 3 or fewer left
                        </p>
                      </div>
                    </div>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-extrabold ${
                        data.low_stock_count > 0
                          ? 'bg-red-100 text-red-700'
                          : 'bg-emerald-100 text-emerald-800'
                      }`}
                    >
                      {data.low_stock_count}
                    </span>
                  </div>
                  <div className="space-y-2 p-4">
                    {data.low_stock_variants.length === 0 ? (
                      <div className="flex items-center gap-2 rounded-xl bg-emerald-50 px-3 py-2.5 text-xs font-bold text-emerald-800">
                        <CheckCircle2 className="h-4 w-4 shrink-0" />
                        Stock levels look healthy.
                      </div>
                    ) : (
                      data.low_stock_variants.slice(0, 6).map((variant) => (
                        <div
                          key={variant.id}
                          className="flex items-center justify-between gap-3 rounded-xl border border-stone-200 bg-stone-50/60 px-3 py-2.5 text-xs"
                        >
                          <div className="min-w-0">
                            <div className="truncate font-bold text-stone-800">
                              {variant.product_name}
                            </div>
                            <div className="truncate text-[11px] text-stone-500">
                              {variant.size} · {variant.color} · {variant.sku}
                            </div>
                          </div>
                          <span
                            className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-extrabold ${
                              variant.stock_quantity === 0
                                ? 'bg-red-100 text-red-700'
                                : 'bg-amber-100 text-amber-800'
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
                      className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-stone-200 bg-white px-3 py-2 text-[11px] font-extrabold text-stone-700 transition hover:border-stone-400 hover:bg-stone-50"
                    >
                      <Boxes className="h-3.5 w-3.5" />
                      Restock low inventory
                    </button>
                  </div>
                </div>
              </div>
            </div>

            {/* 3. Sales & Product Insights */}
            <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
              {/* Revenue Trend Chart */}
              <div className="rounded-2xl border border-stone-200 bg-white xl:col-span-2">
                <div className="flex flex-wrap items-start justify-between gap-2 border-b border-stone-100 p-4 sm:p-5">
                  <div>
                    <h2 className="flex items-center gap-2 text-base font-black text-brand-black">
                      <BarChart3 className="h-4 w-4 text-stone-500" />
                      Revenue Trend
                    </h2>
                    <p className="mt-0.5 text-[11px] font-semibold text-stone-500">
                      {period === 'all'
                        ? chartWindow.some((point) => /^\d{4}-\d{2}$/.test(point.date))
                          ? 'Paid revenue by month across all time'
                          : 'Paid revenue by day across all time'
                        : `Paid revenue for the last ${
                            period === '30d' ? '30' : '7'
                          } days`}
                    </p>
                  </div>
                  <div className="text-right">
                    <div className="text-sm font-black text-brand-black">
                      {formatUsd(chartTotal)}
                    </div>
                    <div className="text-[10px] font-bold text-stone-500">
                      {chartPaidOrders} paid{' '}
                      {chartPaidOrders === 1 ? 'order' : 'orders'}
                    </div>
                  </div>
                </div>
                <div className="p-4 sm:p-5">
                  <div className="flex h-48 items-end gap-1 sm:gap-1.5">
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
                          title={`${label}: ${formatUsd(
                            point.revenue
                          )} · ${point.paid_orders} paid order(s) · ${
                            point.orders
                          } total`}
                        >
                          <div className="relative flex w-full flex-1 items-end justify-center">
                            <div
                              className={`w-full max-w-[28px] rounded-t-md transition-all ${
                                point.revenue > 0
                                  ? 'bg-brand-black group-hover:bg-brand-orange'
                                  : 'bg-stone-200'
                              }`}
                              style={{
                                height: `${
                                  point.revenue > 0
                                    ? Math.max(height, 4)
                                    : 2
                                }%`,
                              }}
                            />
                          </div>
                          <span
                            className={`h-3 whitespace-nowrap text-[9px] font-bold text-stone-400 ${
                              showLabel ? '' : 'invisible'
                            }`}
                          >
                            {showLabel ? label : '\u00A0'}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                  <div className="mt-2 flex items-center justify-between text-[10px] font-bold text-stone-400">
                    <span className="inline-flex items-center gap-1.5">
                      <span className="h-2 w-2 rounded-sm bg-brand-black" />
                      Paid revenue
                    </span>
                    <span>
                      Peak {chartMax > 0 ? formatUsd(chartMax) : '$0.00'}
                    </span>
                  </div>
                </div>
              </div>

              {/* Top-Selling Products */}
              <div className="rounded-2xl border border-stone-200 bg-white">
                <div className="border-b border-stone-100 p-4 sm:p-5">
                  <h2 className="flex items-center gap-2 text-base font-black text-brand-black">
                    <TrendingUp className="h-4 w-4 text-stone-500" />
                    Top-Selling Products
                  </h2>
                  <p className="mt-0.5 text-[11px] font-semibold text-stone-500">
                    By units sold on paid orders
                  </p>
                </div>
                <div className="p-4 sm:p-5">
                  {data.top_products.length === 0 ? (
                    <div className="rounded-xl border border-dashed border-stone-200 p-5 text-center text-xs font-semibold text-stone-500">
                      No paid product sales yet.
                    </div>
                  ) : (
                    <div className="space-y-3.5">
                      {data.top_products.map((product, index) => {
                        const maxUnits = Math.max(
                          ...data.top_products.map((item) => item.units_sold),
                          1
                        );
                        const width = Math.max(
                          Math.round((product.units_sold / maxUnits) * 100),
                          4
                        );
                        return (
                          <div key={product.name}>
                            <div className="flex items-start justify-between gap-2">
                              <div className="flex min-w-0 items-start gap-2">
                                <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-md bg-stone-100 text-[10px] font-black text-stone-600">
                                  {index + 1}
                                </span>
                                <span className="truncate text-xs font-bold text-stone-800">
                                  {product.name}
                                </span>
                              </div>
                              <div className="shrink-0 text-right">
                                <div className="text-xs font-black text-brand-black">
                                  {formatUsd(product.revenue)}
                                </div>
                                <div className="text-[10px] font-bold text-stone-500">
                                  {product.units_sold}{' '}
                                  {product.units_sold === 1 ? 'unit' : 'units'}
                                </div>
                              </div>
                            </div>
                            <div className="mt-1.5 ml-7 h-1.5 overflow-hidden rounded-full bg-stone-100">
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

            {/* Recent Orders Table */}
            <div className="overflow-hidden rounded-2xl border border-stone-200 bg-white">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-stone-200 px-5 py-4">
                <div>
                  <h2 className="text-base font-black text-brand-black">
                    Recent Orders
                  </h2>
                  <p className="text-[11px] font-semibold text-stone-500">
                    Latest orders across the store.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigateSection?.('orders')}
                  className="inline-flex items-center gap-1 rounded-lg border border-stone-200 bg-white px-3 py-1.5 text-[11px] font-extrabold text-stone-700 transition hover:border-stone-400 hover:bg-stone-50"
                >
                  View all orders
                  <ArrowRight className="h-3 w-3" />
                </button>
              </div>

              {data.recent_orders.length === 0 ? (
                <div className="p-8 text-center text-sm text-stone-500">
                  No orders have been placed yet.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="min-w-full divide-y divide-stone-200 text-left text-xs">
                    <thead className="bg-stone-50 text-[10px] font-extrabold uppercase tracking-wider text-stone-500">
                      <tr>
                        <th scope="col" className="px-4 py-3 sm:px-5">
                          Order ID
                        </th>
                        <th scope="col" className="px-4 py-3">
                          Customer
                        </th>
                        <th scope="col" className="px-4 py-3">
                          Items
                        </th>
                        <th scope="col" className="px-4 py-3 text-right">
                          Total
                        </th>
                        <th scope="col" className="px-4 py-3">
                          Payment
                        </th>
                        <th scope="col" className="px-4 py-3">
                          Fulfillment
                        </th>
                        <th scope="col" className="px-4 py-3">
                          Timestamp
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-stone-100">
                      {data.recent_orders.map((order) => {
                        const items = order.order_items || [];
                        return (
                          <tr
                            key={order.id}
                            onClick={() => navigate(`/admin/orders/${order.id}`)}
                            className="cursor-pointer hover:bg-stone-50/70"
                          >
                            <td className="whitespace-nowrap px-4 py-3 align-top sm:px-5">
                              <Link
                                to={`/admin/orders/${order.id}`}
                                onClick={(event) => event.stopPropagation()}
                                className="font-black text-brand-black underline decoration-stone-300 underline-offset-2 hover:text-brand-orange hover:decoration-brand-orange"
                              >
                                {order.tran_id}
                              </Link>
                            </td>
                            <td className="px-4 py-3 align-top">
                              <div className="font-bold text-stone-800">
                                {order.customer_name}
                              </div>
                              <div className="text-[11px] text-stone-500">
                                {getOrderTelegramDisplay(order) ||
                                  order.customer_phone}
                              </div>
                            </td>
                            <td className="max-w-[220px] px-4 py-3 align-top">
                              {items.length === 0 ? (
                                <span className="text-[11px] italic text-stone-400">
                                  No item snapshots
                                </span>
                              ) : (
                                <div className="space-y-0.5">
                                  {items.map((item) => (
                                    <div
                                      key={item.id}
                                      className="truncate text-[11px] font-semibold text-stone-700"
                                      title={item.product_name_snapshot}
                                    >
                                      {item.quantity}×{' '}
                                      {item.product_name_snapshot}
                                    </div>
                                  ))}
                                </div>
                              )}
                            </td>
                            <td className="whitespace-nowrap px-4 py-3 text-right align-top font-black text-brand-black">
                              {formatUsd(order.total_amount)}
                            </td>
                            <td className="whitespace-nowrap px-4 py-3 align-top">
                              <PaymentStatusBadge
                                status={order.payment_status}
                              />
                            </td>
                            <td className="whitespace-nowrap px-4 py-3 align-top">
                              <OrderStatusBadge status={order.order_status} />
                            </td>
                            <td className="whitespace-nowrap px-4 py-3 align-top text-stone-500">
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

            {/* 4. Quick Management Shortcuts & System Health */}
            <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
              <div className="rounded-2xl border border-stone-200 bg-white xl:col-span-2">
                <div className="border-b border-stone-100 p-4 sm:p-5">
                  <h2 className="text-base font-black text-brand-black">
                    Quick Management
                  </h2>
                  <p className="mt-0.5 text-[11px] font-semibold text-stone-500">
                    Jump straight to common store tasks.
                  </p>
                </div>
                <div
                  className={`grid grid-cols-1 gap-3 p-4 sm:p-5 ${
                    canManageContent ? 'sm:grid-cols-3' : 'sm:grid-cols-2'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() =>
                      onNavigateSection?.('catalog', { createProduct: true })
                    }
                    className="group flex items-start gap-3 rounded-xl border border-stone-200 bg-stone-50/60 p-3.5 text-left transition hover:border-brand-black hover:bg-white"
                  >
                    <span className="rounded-lg bg-brand-black p-2 text-brand-volt">
                      <Plus className="h-4 w-4" />
                    </span>
                    <span className="min-w-0">
                      <span className="block text-xs font-black text-brand-black">
                        Add Product
                      </span>
                      <span className="mt-0.5 block text-[11px] font-semibold leading-relaxed text-stone-500">
                        Create a new listing with variants and photos.
                      </span>
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      onNavigateSection?.('stock', { stockFilter: 'low' })
                    }
                    className="group flex items-start gap-3 rounded-xl border border-stone-200 bg-stone-50/60 p-3.5 text-left transition hover:border-brand-black hover:bg-white"
                  >
                    <span className="rounded-lg bg-amber-100 p-2 text-amber-700">
                      <Boxes className="h-4 w-4" />
                    </span>
                    <span className="min-w-0">
                      <span className="block text-xs font-black text-brand-black">
                        Restock Inventory
                      </span>
                      <span className="mt-0.5 block text-[11px] font-semibold leading-relaxed text-stone-500">
                        Update variant stock and fix low-stock alerts.
                      </span>
                    </span>
                  </button>

                  {canManageContent && (
                    <button
                      type="button"
                      onClick={() => onNavigateSection?.('content')}
                      className="group flex items-start gap-3 rounded-xl border border-stone-200 bg-stone-50/60 p-3.5 text-left transition hover:border-brand-black hover:bg-white"
                    >
                      <span className="rounded-lg bg-violet-100 p-2 text-violet-700">
                        <Images className="h-4 w-4" />
                      </span>
                      <span className="min-w-0">
                        <span className="block text-xs font-black text-brand-black">
                          Home Content & Promo Events
                        </span>
                        <span className="mt-0.5 block text-[11px] font-semibold leading-relaxed text-stone-500">
                          Update event banner, hero slides, and announcements.
                        </span>
                      </span>
                    </button>
                  )}
                </div>
              </div>

              <div className="rounded-2xl border border-stone-200 bg-white">
                <div className="flex items-center justify-between gap-2 border-b border-stone-100 p-4 sm:p-5">
                  <div>
                    <h2 className="text-base font-black text-brand-black">
                      System Health
                    </h2>
                    <p className="mt-0.5 text-[11px] font-semibold text-stone-500">
                      Live service indicators
                    </p>
                  </div>
                  <HealthPill health={data.system_health} />
                </div>
                <div className="space-y-2.5 p-4 sm:p-5">
                  {(
                    [
                      {
                        key: 'api',
                        label: `API (${data.system_health.api.host})`,
                        status: data.system_health.api.status,
                        detail: 'Overview endpoint responding',
                        icon: CalendarDays,
                      },
                      {
                        key: 'payment',
                        label: 'Payment webhook & reconciliation',
                        status: data.system_health.payment.status,
                        detail:
                          data.system_health.payment.status === 'degraded'
                            ? data.system_health.payment.paused
                              ? `Paused until ${
                                  data.system_health.payment.cooldown_until
                                    ? formatDateTime(
                                        data.system_health.payment.cooldown_until
                                      )
                                    : 'reset'
                                }`
                              : data.system_health.payment.last_error ||
                                'Needs attention'
                            : data.system_health.payment.status === 'disabled'
                              ? 'Background reconciliation disabled'
                              : `Webhook ready · quota ${data.system_health.payment.quota_used}/${data.system_health.payment.quota_limit}`,
                        icon: RefreshCw,
                      },
                      {
                        key: 'telegram',
                        label: 'Telegram Bot',
                        status:
                          data.system_health.telegram.status === 'operational'
                            ? 'operational'
                            : data.system_health.telegram.status,
                        detail:
                          data.system_health.telegram.status === 'operational'
                            ? data.system_health.telegram.username
                              ? `@${data.system_health.telegram.username.replace(
                                  /^@/,
                                  ''
                                )} online`
                              : 'Bot connected'
                            : data.system_health.telegram.status ===
                                'not_configured'
                              ? 'TELEGRAM_BOT_TOKEN not configured'
                              : 'Bot unreachable',
                        icon: Send,
                      },
                    ] as const
                  ).map((item) => {
                    const tone = healthTone(item.status);
                    const Icon = item.icon;
                    return (
                      <div
                        key={item.key}
                        className="flex items-center justify-between gap-3 rounded-xl border border-stone-200 bg-stone-50/60 px-3 py-2.5"
                      >
                        <div className="flex min-w-0 items-center gap-2.5">
                          <Icon className="h-4 w-4 shrink-0 text-stone-400" />
                          <div className="min-w-0">
                            <div className="truncate text-xs font-bold text-stone-800">
                              {item.label}
                            </div>
                            <div className="truncate text-[10px] font-semibold text-stone-500">
                              {item.detail}
                            </div>
                          </div>
                        </div>
                        <span
                          className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-2 py-0.5 text-[10px] font-extrabold ring-1 ring-inset ${tone.badge}`}
                        >
                          <span
                            className={`h-1.5 w-1.5 rounded-full ${tone.dot}`}
                          />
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
