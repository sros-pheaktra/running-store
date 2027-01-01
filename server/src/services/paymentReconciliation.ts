import { supabaseAdmin } from '../config/supabase';
import {
  BakongCheckResult,
  checkBakongTransactionsByHashList,
  checkBakongTransactionsByMd5List,
} from './bakongService';
import { syncBakongPayment } from './paymentSync';
import { getBakongQuotaStatus, isBakongPaused } from './bakongQuota';
import { expireAbandonedPendingOrders } from './pendingOrders';

export interface ReconciliationSummary {
  checked: number;
  paid: number;
  failed: number;
  stillPending: number;
  gatewayErrors: number;
  method: 'hash_list' | 'md5_list' | 'hash_list+md5_list' | 'single' | 'none';
  gatewayError?: string;
  quota?: ReturnType<typeof getBakongQuotaStatus>;
}

const DEFAULT_INTERVAL_MS = 5 * 60_000; // conservative: Bakong public API allows 100 requests/day
const ABANDONED_CLEANUP_INTERVAL_MS = 60_000;
const COOLDOWN_ON_OUTAGE_MS = 6 * 60 * 60 * 1000;
const BATCH_LIMIT = 50;

let timer: ReturnType<typeof setInterval> | null = null;
let cleanupTimer: ReturnType<typeof setInterval> | null = null;
let running = false;
let nextAllowedAt = 0;
let lastRunAt: string | null = null;
let lastSummary: ReconciliationSummary | null = null;
let lastError: string | null = null;

export interface PaymentReconciliationStatus {
  enabled: boolean;
  intervalMs: number;
  running: boolean;
  paused: boolean;
  lastRunAt: string | null;
  lastError: string | null;
  lastSummary: {
    checked: number;
    paid: number;
    failed: number;
    stillPending: number;
    gatewayErrors: number;
    method: ReconciliationSummary['method'];
  } | null;
  quota: ReturnType<typeof getBakongQuotaStatus>;
}

const isGatewayOutage = (msg?: string) =>
  /HTTP 5\d\d|unavailable|fetch failed|network|timeout|ECONN/i.test(String(msg || ''));

/**
 * Reconciles recent PENDING Bakong KHQR orders using batch endpoints (up to 50):
 * - /v1/check_transaction_by_hash_list for orders with a stored full tx hash
 * - /v1/check_transaction_by_md5_list for newly generated KHQRs
 * Falls back to single-order verification if batch endpoints are unavailable.
 */
export async function reconcilePendingPayments(options?: {
  limit?: number;
  bypassCooldown?: boolean;
}): Promise<ReconciliationSummary> {
  if (running) {
    return { checked: 0, paid: 0, failed: 0, stillPending: 0, gatewayErrors: 0, method: 'none' };
  }
  running = true;

  const summary: ReconciliationSummary = {
    checked: 0,
    paid: 0,
    failed: 0,
    stillPending: 0,
    gatewayErrors: 0,
    method: 'none',
  };

  try {
    summary.quota = getBakongQuotaStatus();
    if (isBakongPaused()) {
      summary.gatewayErrors += 1;
      summary.gatewayError =
        'Bakong API is paused (daily limit or outage); skipping verification to preserve quota.';
      return summary;
    }
    if (!options?.bypassCooldown && Date.now() < nextAllowedAt) {
      return summary;
    }

    const since = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
    const limit = Math.min(Math.max(options?.limit ?? BATCH_LIMIT, 1), 50);

    const { data: orders, error } = await supabaseAdmin
      .from('orders')
      .select('id, tran_id, payment_status, payment_md5, payment_hash, total_amount')
      .eq('payment_status', 'PENDING')
      .eq('payment_provider', 'BAKONG_KHQR')
      .gte('created_at', since)
      .order('created_at', { ascending: true })
      .limit(limit);

    if (error) {
      summary.gatewayErrors += 1;
      summary.gatewayError = error.message;
      return summary;
    }

    const pending = (orders || []).filter((o) => o.payment_md5 || o.payment_hash);
    if (pending.length === 0) return summary;

    const hashOrders = pending.filter((o) => /^[a-f0-9]{64}$/i.test(String(o.payment_hash || '').trim()));
    const md5Orders = pending.filter((o) => o.payment_md5);

    const overrides = new Map<string, BakongCheckResult>();
    const methods: Array<'hash_list' | 'md5_list'> = [];

    const [hashSettled, md5Settled] = await Promise.allSettled([
      hashOrders.length > 0
        ? checkBakongTransactionsByHashList(hashOrders.map((o) => String(o.payment_hash)))
        : Promise.resolve([]),
      md5Orders.length > 0
        ? checkBakongTransactionsByMd5List(md5Orders.map((o) => String(o.payment_md5)))
        : Promise.resolve([]),
    ]);

    if (hashSettled.status === 'fulfilled' && hashOrders.length > 0) {
      methods.push('hash_list');
      const hashToOrder = new Map(
        hashOrders.map((o) => [String(o.payment_hash).trim().toLowerCase(), o])
      );
      for (const item of hashSettled.value) {
        const order = hashToOrder.get(item.hash.toLowerCase());
        if (!order) continue;
        overrides.set(order.tran_id, {
          isPaid: item.isPaid,
          notFound: item.notFound,
          rawResponse: item.isPaid ? { data: item.rawResponse } : item.rawResponse,
        });
      }
    } else if (hashSettled.status === 'rejected') {
      summary.gatewayError = hashSettled.reason?.message || 'Bakong hash-list check failed';
    }

    if (md5Settled.status === 'fulfilled' && md5Orders.length > 0) {
      methods.push('md5_list');
      const md5ToOrder = new Map(
        md5Orders.map((o) => [String(o.payment_md5).toLowerCase(), o])
      );
      for (const item of md5Settled.value) {
        const order = md5ToOrder.get(item.md5.toLowerCase());
        if (!order || overrides.has(order.tran_id)) continue; // prefer full-hash result
        overrides.set(order.tran_id, {
          isPaid: item.isPaid,
          notFound: item.notFound,
          rawResponse: item.isPaid ? { data: item.rawResponse } : item.rawResponse,
        });
      }
    } else if (md5Settled.status === 'rejected') {
      summary.gatewayError = md5Settled.reason?.message || summary.gatewayError || 'Bakong MD5-list check failed';
    }

    if (methods.length > 0) {
      summary.method = methods.length === 2 ? 'hash_list+md5_list' : methods[0];
      for (const [tranId, result] of overrides.entries()) {
        summary.checked += 1;
        try {
          const syncResult = await syncBakongPayment(tranId, result);
          if (syncResult.payment_status === 'PAID') summary.paid += 1;
          else if (syncResult.payment_status === 'FAILED') summary.failed += 1;
          else summary.stillPending += 1;
        } catch (err: any) {
          summary.gatewayErrors += 1;
          summary.gatewayError = err?.message || summary.gatewayError;
        }
      }
      nextAllowedAt = isGatewayOutage(summary.gatewayError)
        ? Date.now() + COOLDOWN_ON_OUTAGE_MS
        : 0;
      return summary;
    }

    // Only fall back to single-order checks for non-gateway errors. When the
    // gateway itself is unavailable or the daily quota is hit, retrying each
    // order individually would burn the entire 100-request/day allowance.
    if (isGatewayOutage(summary.gatewayError) || isBakongPaused()) {
      nextAllowedAt = Date.now() + COOLDOWN_ON_OUTAGE_MS;
      summary.gatewayErrors += 1;
      return summary;
    }

    summary.method = 'single';
    summary.gatewayErrors += 1;
    for (const order of pending) {
      summary.checked += 1;
      try {
        const result = await syncBakongPayment(order.tran_id);
        if (result.payment_status === 'PAID') summary.paid += 1;
        else if (result.payment_status === 'FAILED') summary.failed += 1;
        else summary.stillPending += 1;
      } catch (err: any) {
        summary.gatewayErrors += 1;
        summary.gatewayError = err?.message || summary.gatewayError;
        if (isGatewayOutage(err?.message)) break;
      }
    }
    nextAllowedAt = isGatewayOutage(summary.gatewayError)
      ? Date.now() + COOLDOWN_ON_OUTAGE_MS
      : 0;
    return summary;
  } finally {
    running = false;
    lastRunAt = new Date().toISOString();
    lastSummary = { ...summary };
    lastError = summary.gatewayError || null;
  }
}

/** Lightweight runtime state for admin system health. */
export function getPaymentReconciliationStatus(): PaymentReconciliationStatus {
  const quota = getBakongQuotaStatus();
  return {
    enabled: process.env.PAYMENT_RECONCILE_DISABLED !== 'true',
    intervalMs: Number(process.env.PAYMENT_RECONCILE_INTERVAL_MS) || DEFAULT_INTERVAL_MS,
    running,
    paused: quota.paused,
    lastRunAt,
    lastError,
    lastSummary: lastSummary
      ? {
          checked: lastSummary.checked,
          paid: lastSummary.paid,
          failed: lastSummary.failed,
          stillPending: lastSummary.stillPending,
          gatewayErrors: lastSummary.gatewayErrors,
          method: lastSummary.method,
        }
      : null,
    quota,
  };
}

/** Starts a periodic background reconciliation loop for pending Bakong orders. */
export function startPaymentReconciliation() {
  if (!cleanupTimer) {
    void expireAbandonedPendingOrders().catch((err) => {
      console.warn('[payments] initial abandoned-order cleanup error:', err?.message || err);
    });
    cleanupTimer = setInterval(() => {
      void expireAbandonedPendingOrders().catch((err) => {
        console.warn('[payments] abandoned-order cleanup error:', err?.message || err);
      });
    }, ABANDONED_CLEANUP_INTERVAL_MS);
    cleanupTimer.unref?.();
    console.log(
      `[payments] abandoned-order TTL cleanup enabled (every ${ABANDONED_CLEANUP_INTERVAL_MS}ms)`
    );
  }

  if (process.env.PAYMENT_RECONCILE_DISABLED === 'true') return;
  if (timer) return;

  const intervalMs = Number(process.env.PAYMENT_RECONCILE_INTERVAL_MS) || DEFAULT_INTERVAL_MS;
  timer = setInterval(() => {
    void reconcilePendingPayments().catch((err) => {
      console.warn('[payments] reconciliation error:', err?.message || err);
    });
  }, intervalMs);
  timer.unref?.();
  console.log(`[payments] background reconciliation enabled (every ${intervalMs}ms)`);
}
