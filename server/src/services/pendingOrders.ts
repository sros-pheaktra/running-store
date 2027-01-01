import crypto from 'crypto';
import { supabaseAdmin } from '../config/supabase';
import { renderBakongQrImage } from './bakongService';

export const PENDING_ORDER_MIGRATION =
  'supabase/migrations/20270101000200_pending_order_khqr.sql';

const PENDING_ORDER_SCHEMA_PATTERN =
  /cart_signature|khqr_string|khqr_md5|khqr_deeplink|expires_at|cancelled_at|cancellation_reason|cancel_pending_order|idempotency_key|receipt_locked_at|reserve_order_stock|expire_abandoned_pending_orders/i;

export class StockReservationError extends Error {
  statusCode: number;

  constructor(message: string, statusCode = 409) {
    super(message);
    this.name = 'StockReservationError';
    this.statusCode = statusCode;
  }
}

export function normalizeIdempotencyKey(value: unknown): string | null {
  const clean = String(value || '')
    .trim()
    .replace(/[^a-zA-Z0-9._:-]/g, '');
  if (!clean || clean.length < 8) return null;
  return clean.slice(0, 128);
}

export interface PendingCartItem {
  variant_id: string;
  quantity: number;
}

export interface PendingOrderRow {
  id: string;
  tran_id: string;
  user_id: string | null;
  shipping_fee: number | string;
  total_amount: number | string;
  currency?: string | null;
  payment_status: string;
  order_status: string;
  payment_md5?: string | null;
  cart_signature?: string | null;
  khqr_string?: string | null;
  khqr_md5?: string | null;
  khqr_deeplink?: string | null;
  expires_at?: string | null;
  stock_deducted_at?: string | null;
  created_at?: string | null;
}

export interface PendingCheckoutResponse {
  order_id: string;
  orderId: string;
  tran_id: string;
  tranId: string;
  subtotal: number;
  shipping_fee: number;
  total_amount: number;
  currency: string;
  payment_status: string;
  order_status: string;
  qrImage: string;
  qr_image: string;
  qrString: string;
  qr_string: string;
  qr_payload: string;
  md5: string;
  khqr_md5: string;
  bakong_deeplink?: string;
  expiresAt: string;
  expires_at: string;
  remaining_seconds: number;
  remainingSeconds: number;
}

const PENDING_ORDER_SELECT = `
  id,
  tran_id,
  user_id,
  shipping_fee,
  total_amount,
  currency,
  payment_status,
  order_status,
  payment_md5,
  cart_signature,
  khqr_string,
  khqr_md5,
  khqr_deeplink,
  expires_at,
  stock_deducted_at,
  created_at
`;

export function isMissingPendingOrderSchemaError(error: unknown): boolean {
  const anyErr = error as { message?: string; code?: string } | null;
  const code = String(anyErr?.code || '');
  const message = String(anyErr?.message || '');
  if (code === 'PGRST202' || code === '42883') return true;
  if (/could not find the function|function .* does not exist/i.test(message)) return true;
  if (/column .* does not exist/i.test(message) && PENDING_ORDER_SCHEMA_PATTERN.test(message)) {
    return true;
  }
  if (/violates check constraint/i.test(message) && PENDING_ORDER_SCHEMA_PATTERN.test(message)) {
    return true;
  }
  return false;
}

function normalizeAddress(value: unknown): string {
  return String(value || '')
    .trim()
    .replace(/\s+/g, ' ')
    .toLowerCase();
}

/**
 * Computes a stable cart signature from sorted variant_id:qty pairs plus
 * promo code, delivery fee and normalized delivery address.
 */
export function buildCartSignature(input: {
  items: PendingCartItem[];
  promoCode?: unknown;
  shippingFee: number;
  shippingAddress: unknown;
}): string {
  const quantityByVariant = new Map<string, number>();
  for (const item of input.items || []) {
    const variantId = String(item?.variant_id || '').trim();
    const quantity = Number(item?.quantity);
    if (!variantId || !Number.isInteger(quantity) || quantity <= 0) continue;
    quantityByVariant.set(variantId, (quantityByVariant.get(variantId) || 0) + quantity);
  }

  const items = Array.from(quantityByVariant.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([variantId, quantity]) => `${variantId}:${quantity}`);

  const payload = JSON.stringify({
    v: 1,
    items,
    promo_code: String(input.promoCode || '').trim().toUpperCase(),
    shipping_fee: Number(input.shippingFee || 0).toFixed(2),
    shipping_address: normalizeAddress(input.shippingAddress),
  });

  return crypto.createHash('sha256').update(payload).digest('hex');
}

export function getPendingOrderExpiresMs(order: Pick<PendingOrderRow, 'expires_at'>): number {
  const parsed = Date.parse(String(order.expires_at || ''));
  return Number.isFinite(parsed) ? parsed : 0;
}

export function isPendingOrderReusable(
  order: PendingOrderRow,
  cartSignature: string,
  nowMs = Date.now()
): boolean {
  if (order.payment_status !== 'PENDING' || order.order_status !== 'PENDING_VERIFICATION') {
    return false;
  }
  if (!order.cart_signature || order.cart_signature !== cartSignature) return false;
  if (!order.khqr_string) return false;
  if (!String(order.khqr_md5 || order.payment_md5 || '').trim()) return false;
  return getPendingOrderExpiresMs(order) > nowMs;
}

export async function listPendingOrdersForUser(userId: string): Promise<PendingOrderRow[]> {
  const { data, error } = await supabaseAdmin
    .from('orders')
    .select(PENDING_ORDER_SELECT)
    .eq('user_id', userId)
    .eq('payment_status', 'PENDING')
    .eq('order_status', 'PENDING_VERIFICATION')
    .order('created_at', { ascending: false });

  if (error) throw error;
  return (Array.isArray(data) ? data : []) as PendingOrderRow[];
}

export async function findPendingOrderByTranId(
  tranId: string
): Promise<PendingOrderRow | null> {
  const { data, error } = await supabaseAdmin
    .from('orders')
    .select(PENDING_ORDER_SELECT)
    .eq('tran_id', tranId)
    .eq('payment_status', 'PENDING')
    .eq('order_status', 'PENDING_VERIFICATION')
    .maybeSingle();

  if (error) throw error;
  return (data as PendingOrderRow | null) || null;
}

export async function findOrderByIdempotencyKey(
  idempotencyKey: string
): Promise<PendingOrderRow | null> {
  const { data, error } = await supabaseAdmin
    .from('orders')
    .select(PENDING_ORDER_SELECT)
    .eq('idempotency_key', idempotencyKey)
    .maybeSingle();

  if (error) throw error;
  return (data as PendingOrderRow | null) || null;
}

/**
 * Atomically reserves inventory for a newly created PENDING order using a TTL.
 * Stock is released automatically by expireAbandonedPendingOrders() or
 * cancelPendingOrder() if the buyer does not submit proof/pay before expires_at.
 */
export async function reserveOrderStock(orderId: string): Promise<void> {
  const { error: rpcError } = await supabaseAdmin.rpc('reserve_order_stock', {
    p_order_id: orderId,
  });

  if (!rpcError) return;

  if (!isMissingPendingOrderSchemaError(rpcError)) {
    const msg = rpcError.message || 'Could not reserve stock for this order';
    throw new StockReservationError(
      msg,
      /insufficient stock|not found|cancelled|failed/i.test(msg) ? 409 : 500
    );
  }

  // Fallback when reserve_order_stock RPC has not been applied yet:
  // use deduct_variant_stock + set stock_deducted_at.
  const { error: deductError } = await supabaseAdmin.rpc('deduct_variant_stock', {
    p_order_id: orderId,
  });
  if (deductError) {
    throw new StockReservationError(
      deductError.message || 'Insufficient stock to reserve order',
      /insufficient stock|not found/i.test(deductError.message || '') ? 409 : 500
    );
  }

  await supabaseAdmin
    .from('orders')
    .update({ stock_deducted_at: new Date().toISOString() })
    .eq('id', orderId)
    .is('stock_deducted_at', null);
}

/**
 * Expires abandoned PENDING (awaiting proof) orders past their TTL and
 * restores any reserved stock back to available inventory.
 */
export async function expireAbandonedPendingOrders(
  limit = 100
): Promise<{ expiredCount: number; expiredTranIds: string[] }> {
  const { data: rpcData, error: rpcError } = await supabaseAdmin.rpc(
    'expire_abandoned_pending_orders',
    { p_limit: limit }
  );

  if (!rpcError) {
    const row = (Array.isArray(rpcData) ? rpcData[0] : rpcData) as
      | { expired_count?: number; expired_tran_ids?: string[] }
      | null;
    return {
      expiredCount: Number(row?.expired_count || 0),
      expiredTranIds: Array.isArray(row?.expired_tran_ids) ? row.expired_tran_ids : [],
    };
  }

  if (!isMissingPendingOrderSchemaError(rpcError)) {
    console.warn('[pending-orders] Failed to expire abandoned orders:', rpcError.message);
    return { expiredCount: 0, expiredTranIds: [] };
  }

  // Fallback if expire_abandoned_pending_orders RPC is not applied yet.
  const nowIso = new Date().toISOString();
  const { data: expiredOrders, error: queryError } = await supabaseAdmin
    .from('orders')
    .select('id, tran_id')
    .eq('payment_status', 'PENDING')
    .eq('order_status', 'PENDING_VERIFICATION')
    .not('expires_at', 'is', null)
    .lte('expires_at', nowIso)
    .order('expires_at', { ascending: true })
    .limit(limit);

  if (queryError) {
    if (!isMissingPendingOrderSchemaError(queryError)) {
      console.warn('[pending-orders] Expired order query error:', queryError.message);
    }
    return { expiredCount: 0, expiredTranIds: [] };
  }

  const expiredTranIds: string[] = [];
  for (const row of expiredOrders || []) {
    try {
      const result = await cancelPendingOrder(row.id, 'RESERVATION_EXPIRED');
      if (result.cancelled && result.tranId) {
        expiredTranIds.push(result.tranId);
      }
    } catch (err: any) {
      console.warn('[pending-orders] Could not expire order:', row.tran_id, err?.message);
    }
  }

  return {
    expiredCount: expiredTranIds.length,
    expiredTranIds,
  };
}

export async function buildPendingCheckoutResponse(
  order: PendingOrderRow,
  options?: { reused?: boolean }
): Promise<(PendingCheckoutResponse & { reused: boolean }) | null> {
  const qrString = String(order.khqr_string || '').trim();
  const md5 = String(order.khqr_md5 || order.payment_md5 || '').trim().toLowerCase();
  const expiresMs = getPendingOrderExpiresMs(order);
  if (!qrString || !md5 || !expiresMs) return null;

  let qrImage: string;
  try {
    qrImage = await renderBakongQrImage(qrString);
  } catch (err) {
    console.warn('[pending-orders] Could not render stored KHQR image:', err);
    return null;
  }

  const totalAmount = Number(order.total_amount);
  const shippingFee = Number(order.shipping_fee);
  const expiresIso = new Date(expiresMs).toISOString();
  const remainingSeconds = Math.max(0, Math.ceil((expiresMs - Date.now()) / 1000));

  return {
    order_id: order.id,
    orderId: order.id,
    tran_id: order.tran_id,
    tranId: order.tran_id,
    subtotal: Number(
      (Number.isFinite(totalAmount) && Number.isFinite(shippingFee)
        ? Math.max(0, totalAmount - shippingFee)
        : 0
      ).toFixed(2)
    ),
    shipping_fee: Number.isFinite(shippingFee)
      ? Number(shippingFee.toFixed(2))
      : 0,
    total_amount: Number.isFinite(totalAmount) ? Number(totalAmount.toFixed(2)) : 0,
    currency: String(order.currency || 'USD'),
    payment_status: order.payment_status,
    order_status: order.order_status,
    qrImage,
    qr_image: qrImage,
    qrString,
    qr_string: qrString,
    qr_payload: qrString,
    md5,
    khqr_md5: md5,
    ...(order.khqr_deeplink ? { bakong_deeplink: order.khqr_deeplink } : {}),
    expiresAt: expiresIso,
    expires_at: expiresIso,
    remaining_seconds: remainingSeconds,
    remainingSeconds,
    reused: Boolean(options?.reused),
  };
}

/**
 * Cancels a PENDING order through the atomic RPC (restoring reserved stock only
 * when stock had actually been deducted). Falls back to a guarded update when
 * the migration RPC is not available yet.
 */
export async function cancelPendingOrder(
  orderId: string,
  reason: string
): Promise<{ tranId: string; cancelled: boolean }> {
  const { data, error } = await supabaseAdmin.rpc('cancel_pending_order', {
    p_order_id: orderId,
    p_reason: reason,
  });

  if (!error) {
    const row = (Array.isArray(data) ? data[0] : data) as
      | { tran_id?: string; cancelled?: boolean }
      | null;
    return {
      tranId: String(row?.tran_id || ''),
      cancelled: Boolean(row?.cancelled),
    };
  }

  if (!isMissingPendingOrderSchemaError(error)) {
    throw new Error(error.message || 'Failed to cancel pending order');
  }

  let orderResult = await supabaseAdmin
    .from('orders')
    .select('id, tran_id, payment_status, order_status, stock_deducted_at')
    .eq('id', orderId)
    .maybeSingle();

  if (orderResult.error && isMissingPendingOrderSchemaError(orderResult.error)) {
    orderResult = await supabaseAdmin
      .from('orders')
      .select('id, tran_id, payment_status, order_status')
      .eq('id', orderId)
      .maybeSingle();
  }

  const order = orderResult.data as
    | {
        id: string;
        tran_id: string;
        payment_status: string;
        order_status: string;
        stock_deducted_at?: string | null;
      }
    | null;
  if (orderResult.error || !order) {
    throw new Error(orderResult.error?.message || 'Order not found');
  }

  if (
    order.payment_status !== 'PENDING' ||
    order.order_status === 'CANCELLED' ||
    order.order_status === 'PAID' ||
    order.order_status === 'COMPLETED'
  ) {
    return { tranId: order.tran_id, cancelled: false };
  }

  let stockRestored = false;
  if (order.stock_deducted_at) {
    const restore = await supabaseAdmin.rpc('restore_variant_stock', {
      p_order_id: orderId,
    });
    if (restore.error) {
      throw new Error(restore.error.message || 'Could not release reserved stock');
    }
    stockRestored = true;
  }

  const fullUpdate: Record<string, unknown> = {
    payment_status: 'FAILED',
    order_status: 'CANCELLED',
    cancelled_at: new Date().toISOString(),
    cancellation_reason: reason.slice(0, 50),
    ...(stockRestored ? { stock_deducted_at: null } : {}),
  };

  let updateResult = await supabaseAdmin
    .from('orders')
    .update(fullUpdate)
    .eq('id', orderId)
    .eq('payment_status', 'PENDING')
    .eq('order_status', 'PENDING_VERIFICATION')
    .select('tran_id')
    .maybeSingle();

  if (updateResult.error && isMissingPendingOrderSchemaError(updateResult.error)) {
    updateResult = await supabaseAdmin
      .from('orders')
      .update({ payment_status: 'FAILED', order_status: 'CANCELLED' })
      .eq('id', orderId)
      .eq('payment_status', 'PENDING')
      .eq('order_status', 'PENDING_VERIFICATION')
      .select('tran_id')
      .maybeSingle();
  }

  if (updateResult.error) {
    throw new Error(updateResult.error.message || 'Failed to cancel pending order');
  }

  return {
    tranId: order.tran_id,
    cancelled: Boolean(updateResult.data),
  };
}
