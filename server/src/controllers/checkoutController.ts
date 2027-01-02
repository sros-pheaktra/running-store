import { Request, Response } from 'express';
import { supabaseAdmin } from '../config/supabase';
import { bakongConfig } from '../config/bakong';
import { generateBakongDeeplink, generateBakongKhqr } from '../services/bakongService';
import { PaymentSyncError, syncBakongPayment, PaymentSyncResult } from '../services/paymentSync';
import {
  buildCartSignature,
  buildPendingCheckoutResponse,
  cancelPendingOrder,
  expireAbandonedPendingOrders,
  findOrderByIdempotencyKey,
  findPendingOrderByTranId,
  getPendingOrderExpiresMs,
  isMissingPendingOrderSchemaError,
  isPendingOrderReusable,
  listPendingOrdersForUser,
  normalizeIdempotencyKey,
  PendingOrderRow,
  reserveOrderStock,
  StockReservationError,
} from '../services/pendingOrders';
import { AuthenticatedRequest } from '../middleware/authMiddleware';
import {
  PaymentProofStorageError,
  removePaymentProofImage,
  uploadPaymentProofImage,
} from '../services/paymentProofStorage';
import {
  isMissingPaymentReviewSchemaError,
  paymentReviewSchemaMessage,
} from '../services/paymentReview';
import {
  queueAdminPaymentProofSubmittedNotification,
  queueOrderStatusNotification,
} from '../services/telegramNotifications';
import { calculateShippingFee, getStoreSettings } from '../services/storeSettings';
import {
  isSyntheticTelegramEmail,
  isValidEmail,
  normalizeReceiptEmail,
} from '../services/userIdentity';

interface CartRequestItem {
  variant_id: string;
  quantity: number;
}

function parseOptionalCoordinate(value: unknown, min: number, max: number): number | null {
  if (value === undefined || value === null || value === '') return null;
  const num = Number(value);
  return Number.isFinite(num) && num >= min && num <= max ? num : null;
}

function parseOptionalMapUrl(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim().slice(0, 1000);
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return null;
    return parsed.toString();
  } catch {
    return null;
  }
}

async function releaseOrderIdempotencyKey(orderId: string): Promise<void> {
  const { error } = await supabaseAdmin
    .from('orders')
    .update({ idempotency_key: null })
    .eq('id', orderId);
  if (error && !isMissingPendingOrderSchemaError(error)) {
    console.warn('[checkout] Could not release idempotency key:', error.message);
  }
}

export async function createCheckout(req: AuthenticatedRequest, res: Response) {
  try {
    const {
      customer_name,
      customer_phone,
      shipping_address,
      shipping_lat,
      shipping_lng,
      map_url,
      items,
    } = req.body;

    if (!customer_name || !customer_phone || !shipping_address || !Array.isArray(items) || items.length === 0) {
      return res.status(400).json({ success: false, message: 'Missing required checkout fields or empty cart' });
    }

    // 0. Release any expired TTL stock holds before checking availability.
    await expireAbandonedPendingOrders(100);

    const idempotencyKey = normalizeIdempotencyKey(
      req.headers['idempotency-key'] ?? req.body?.idempotency_key ?? req.body?.idempotencyKey
    );

    const rawCustomerEmail = String(
      req.body.customer_email ?? req.body.customerEmail ?? req.body.receipt_email ?? ''
    ).trim();
    let customerEmail: string | null = null;
    if (rawCustomerEmail) {
      if (
        !isValidEmail(rawCustomerEmail) ||
        isSyntheticTelegramEmail(rawCustomerEmail) ||
        !(customerEmail = normalizeReceiptEmail(rawCustomerEmail))
      ) {
        return res.status(400).json({
          success: false,
          message: 'Please enter a valid real email address for receipts, or leave it blank.',
        });
      }
    }

    const lat = parseOptionalCoordinate(shipping_lat, -90, 90);
    const lng = parseOptionalCoordinate(shipping_lng, -180, 180);
    const hasCoords = lat !== null && lng !== null;
    const cleanMapUrl =
      parseOptionalMapUrl(map_url) ||
      (hasCoords ? `https://www.google.com/maps?q=${lat.toFixed(6)},${lng.toFixed(6)}` : null);

    // 1. Fetch authoritative variant & parent product pricing from Supabase
    const variantIds = Array.from(
      new Set((items as CartRequestItem[]).map((i) => i.variant_id).filter(Boolean))
    );
    const { data: dbVariants, error: variantError } = await supabaseAdmin
      .from('product_variants')
      .select('id, size, color, sku, stock_quantity, product:products(id, name, base_price, is_active)')
      .in('id', variantIds);

    if (variantError || !dbVariants || dbVariants.length !== variantIds.length) {
      return res.status(400).json({ success: false, message: 'One or more cart items are invalid or unavailable' });
    }

    // 2. Validate quantities & calculate authoritative subtotal. Stock is
    //    checked after any stale pending reservations are released below.
    let subtotal = 0;
    const requestedQtyByVariant = new Map<string, number>();
    const orderItemsToInsert: Array<{
      variant_id: string;
      product_name_snapshot: string;
      variant_snapshot: string;
      quantity: number;
      unit_price: number;
    }> = [];

    for (const reqItem of items as CartRequestItem[]) {
      if (!Number.isInteger(reqItem.quantity) || reqItem.quantity <= 0) {
        return res.status(400).json({ success: false, message: 'Invalid item quantity' });
      }

      const variant: any = dbVariants.find((v) => v.id === reqItem.variant_id);
      const product = Array.isArray(variant?.product) ? variant.product[0] : variant?.product;

      if (!variant || !product || !product.is_active) {
        return res.status(400).json({ success: false, message: 'Product is no longer available' });
      }

      requestedQtyByVariant.set(
        variant.id,
        (requestedQtyByVariant.get(variant.id) || 0) + reqItem.quantity
      );

      const unitPrice = Number(product.base_price);
      subtotal += unitPrice * reqItem.quantity;

      orderItemsToInsert.push({
        variant_id: variant.id,
        product_name_snapshot: product.name,
        variant_snapshot: `Size: ${variant.size} | Color: ${variant.color}`,
        quantity: reqItem.quantity,
        unit_price: unitPrice,
      });
    }

    // 3. Shipping fee from live admin settings (supports free-shipping threshold) & grand total
    const storeSettings = await getStoreSettings();
    const shippingFee = calculateShippingFee(subtotal, storeSettings);
    const totalAmount = Number((subtotal + shippingFee).toFixed(2));
    const promoCode = String(
      req.body?.promo_code ?? req.body?.promoCode ?? req.body?.promo ?? ''
    )
      .trim()
      .slice(0, 64);

    // 4. Build the cart signature used to decide whether a pending order can
    //    be reused (sorted variant_id:qty + promo code + delivery fee/address).
    const cartSignature = buildCartSignature({
      items: items as CartRequestItem[],
      promoCode,
      shippingFee,
      shippingAddress: shipping_address,
    });

    // 4b. Idempotency guard per checkout attempt (prevents double-tap
    //     duplicates). It runs before the stock check because a retried
    //     attempt's own pending order already holds the reserved stock.
    if (idempotencyKey) {
      try {
        const existingByKey = await findOrderByIdempotencyKey(idempotencyKey);
        if (existingByKey) {
          if (
            existingByKey.payment_status === 'PENDING' &&
            existingByKey.order_status === 'PENDING_VERIFICATION'
          ) {
            const expired = getPendingOrderExpiresMs(existingByKey) <= Date.now();
            if (!expired && existingByKey.cart_signature === cartSignature) {
              const reusedResponse = await buildPendingCheckoutResponse(existingByKey, {
                reused: true,
              });
              if (reusedResponse && reusedResponse.remaining_seconds > 0) {
                return res.json({ success: true, data: reusedResponse });
              }
            }
            // Expired or cart changed: cancel the old reservation, release its
            // reserved stock and free the key so this request can create/select
            // a fresh pending order.
            await cancelPendingOrder(
              existingByKey.id,
              expired ? 'QR_EXPIRED' : 'CART_CHANGED'
            );
            await releaseOrderIdempotencyKey(existingByKey.id);
          } else if (
            existingByKey.order_status === 'CANCELLED' ||
            existingByKey.payment_status === 'FAILED'
          ) {
            await releaseOrderIdempotencyKey(existingByKey.id);
          } else {
            return res.status(409).json({
              success: false,
              message: 'This checkout attempt has already been paid. Please refresh and try again.',
            });
          }
        }
      } catch (err) {
        if (!isMissingPendingOrderSchemaError(err)) throw err;
      }
    }

    // 5. Look for this user's active pending orders. Guests can only resume a
    //    specific pending order whose tran_id is kept in their browser.
    const pendingTranId = String(
      req.body?.pending_tran_id ?? req.body?.pendingTranId ?? ''
    ).trim();
    let pendingSchemaAvailable = true;
    let pendingOrders: PendingOrderRow[] = [];
    try {
      if (req.user?.id) {
        pendingOrders = await listPendingOrdersForUser(req.user.id);
        if (pendingTranId) {
          const storedPending = await findPendingOrderByTranId(pendingTranId);
          if (
            storedPending &&
            (storedPending.user_id === null || storedPending.user_id === req.user.id) &&
            !pendingOrders.some((order) => order.id === storedPending.id)
          ) {
            pendingOrders.push(storedPending);
          }
        }
      } else if (pendingTranId) {
        const guestPending = await findPendingOrderByTranId(pendingTranId);
        if (guestPending && guestPending.user_id === null) {
          pendingOrders = [guestPending];
        }
      }
    } catch (err) {
      if (isMissingPendingOrderSchemaError(err)) {
        pendingSchemaAvailable = false;
      } else {
        throw err;
      }
    }

    const nowMs = Date.now();
    let reusableOrder: PendingOrderRow | null = null;
    const ordersToCancel: Array<{ order: PendingOrderRow; reason: string }> = [];

    for (const pendingOrder of pendingOrders) {
      if (
        pendingSchemaAvailable &&
        isPendingOrderReusable(pendingOrder, cartSignature, nowMs) &&
        !reusableOrder
      ) {
        reusableOrder = pendingOrder;
      } else {
        const expired = getPendingOrderExpiresMs(pendingOrder) <= nowMs;
        ordersToCancel.push({
          order: pendingOrder,
          reason: expired ? 'QR_EXPIRED' : 'CART_CHANGED',
        });
      }
    }

    if (reusableOrder) {
      if (!reusableOrder.user_id && req.user?.id) {
        // Link a guest pending order when the shopper signs in before resuming it.
        const { error: linkError } = await supabaseAdmin
          .from('orders')
          .update({ user_id: req.user.id })
          .eq('id', reusableOrder.id)
          .is('user_id', null);
        if (linkError) {
          console.warn('Could not link guest pending order to user:', linkError.message);
        } else {
          reusableOrder.user_id = req.user.id;
        }
      }

      const pendingResponse = await buildPendingCheckoutResponse(reusableOrder, {
        reused: true,
      });
      if (pendingResponse && pendingResponse.remaining_seconds > 0) {
        for (const { order: oldOrder, reason } of ordersToCancel) {
          try {
            await cancelPendingOrder(oldOrder.id, reason);
          } catch (cancelError) {
            console.warn('Could not cancel stale pending order:', cancelError);
          }
        }
        return res.json({ success: true, data: pendingResponse });
      }

      const expired = getPendingOrderExpiresMs(reusableOrder) <= nowMs;
      ordersToCancel.push({
        order: reusableOrder,
        reason: expired ? 'QR_EXPIRED' : 'CART_CHANGED',
      });
      reusableOrder = null;
    }

    // Release changed/expired pending reservations before validating stock for
    // the replacement order so the restored inventory is available again.
    for (const { order: oldOrder, reason } of ordersToCancel) {
      try {
        await cancelPendingOrder(oldOrder.id, reason);
      } catch (cancelError) {
        console.warn('Could not cancel stale pending order:', cancelError);
      }
    }

    // 5b. Re-read live stock after cancellations and verify availability.
    const { data: freshStockRows, error: freshStockError } = await supabaseAdmin
      .from('product_variants')
      .select('id, stock_quantity')
      .in('id', variantIds);
    if (freshStockError || !freshStockRows) {
      throw new Error(freshStockError?.message || 'Could not verify product stock');
    }
    const stockByVariant = new Map<string, number>();
    for (const row of freshStockRows) {
      stockByVariant.set(String(row.id), Number(row.stock_quantity) || 0);
    }
    for (const [variantId, requestedQty] of requestedQtyByVariant.entries()) {
      const available = stockByVariant.get(variantId) ?? 0;
      if (available < requestedQty) {
        const variant: any = dbVariants.find((v) => v.id === variantId);
        const product = Array.isArray(variant?.product) ? variant.product[0] : variant?.product;
        return res.status(400).json({
          success: false,
          message: `Insufficient stock for ${product?.name || 'item'} (${variant?.size || ''} / ${variant?.color || ''}). Available: ${available}`,
        });
      }
    }

    // 6. No reusable pending order: generate a fresh transaction + KHQR.
    const tranId = `GLIT${Date.now().toString().slice(-10)}${Math.floor(100 + Math.random() * 900)}`;
    const qrResult = await generateBakongKhqr({ tranId, amount: totalAmount });
    const bakongDeeplink = await generateBakongDeeplink(qrResult.qrString);
    const expiresAtIso = new Date(qrResult.expiresAt).toISOString();

    // 7. Insert PENDING order awaiting manual payment proof / admin approval.
    const orderPayload: Record<string, unknown> = {
      tran_id: tranId,
      user_id: req.user?.id || null,
      customer_name,
      customer_phone,
      customer_email: customerEmail,
      shipping_address,
      shipping_lat: hasCoords ? lat : null,
      shipping_lng: hasCoords ? lng : null,
      map_url: cleanMapUrl,
      shipping_fee: shippingFee,
      total_amount: totalAmount,
      currency: 'USD',
      payment_status: 'PENDING',
      payment_provider: 'BAKONG_KHQR',
      payment_md5: qrResult.md5,
      order_status: 'PENDING_VERIFICATION',
    };
    if (pendingSchemaAvailable) {
      orderPayload.cart_signature = cartSignature;
      orderPayload.khqr_string = qrResult.qrString;
      orderPayload.khqr_md5 = qrResult.md5;
      orderPayload.expires_at = expiresAtIso;
      if (bakongDeeplink) orderPayload.khqr_deeplink = bakongDeeplink;
      if (idempotencyKey) orderPayload.idempotency_key = idempotencyKey;
    }

    let { data: createdOrder, error: orderError } = await supabaseAdmin
      .from('orders')
      .insert(orderPayload)
      .select('id, tran_id')
      .single();

    // Keep checkout working if the optional customer_email migration has not
    // been applied yet. The email will simply be omitted until it is applied.
    if (orderError && /customer_email/i.test(orderError.message || '')) {
      delete orderPayload.customer_email;
      const retry = await supabaseAdmin
        .from('orders')
        .insert(orderPayload)
        .select('id, tran_id')
        .single();
      createdOrder = retry.data;
      orderError = retry.error;
    }

    // Keep legacy databases functional until the pending-order KHQR migration
    // is applied; reuse is simply disabled until then.
    if (
      orderError &&
      /cart_signature|khqr_string|khqr_md5|khqr_deeplink|expires_at|idempotency_key/i.test(
        orderError.message || ''
      )
    ) {
      delete orderPayload.cart_signature;
      delete orderPayload.khqr_string;
      delete orderPayload.khqr_md5;
      delete orderPayload.khqr_deeplink;
      delete orderPayload.expires_at;
      delete orderPayload.idempotency_key;
      pendingSchemaAvailable = false;
      const retry = await supabaseAdmin
        .from('orders')
        .insert(orderPayload)
        .select('id, tran_id')
        .single();
      createdOrder = retry.data;
      orderError = retry.error;
    }

    // Handle concurrent double-tap race on unique idempotency_key
    if (orderError && orderError.code === '23505' && idempotencyKey) {
      const winner = await findOrderByIdempotencyKey(idempotencyKey);
      if (
        winner &&
        winner.payment_status === 'PENDING' &&
        winner.order_status === 'PENDING_VERIFICATION'
      ) {
        const winnerResponse = await buildPendingCheckoutResponse(winner, { reused: true });
        if (winnerResponse && winnerResponse.remaining_seconds > 0) {
          return res.json({ success: true, data: winnerResponse });
        }
      }
      return res.status(409).json({
        success: false,
        message: 'Another checkout attempt is still being processed. Please try again.',
      });
    }

    if (orderError || !createdOrder) {
      const msg = orderError?.message || 'Failed to create order record';
      if (/payment_md5|payment_provider/i.test(msg)) {
        throw new Error(
          'Bakong payment columns are missing. Apply supabase/migrations/20261225000000_bakong_khqr_payment.sql first.'
        );
      }
      if (/delivery_zone/i.test(msg)) {
        throw new Error(
          'Old delivery_zone column is still required. Apply supabase/migrations/20261226000000_flat_shipping_map_location.sql first.'
        );
      }
      if (
        /PENDING_VERIFICATION|orders_order_status_check|orders_payment_status_check|currency/i.test(
          msg
        )
      ) {
        throw new Error(paymentReviewSchemaMessage(msg));
      }
      throw new Error(msg);
    }

    // 8. Insert order_items snapshots
    const itemsWithOrderId = orderItemsToInsert.map((item) => ({
      ...item,
      order_id: createdOrder.id,
    }));

    const { error: itemsError } = await supabaseAdmin.from('order_items').insert(itemsWithOrderId);
    if (itemsError) {
      // Best-effort cleanup so the customer does not keep an empty order shell.
      await supabaseAdmin.from('orders').delete().eq('id', createdOrder.id);
      throw itemsError;
    }

    // 9. Reserve stock with TTL so concurrent buyers cannot oversell while proof is pending.
    try {
      await reserveOrderStock(createdOrder.id);
    } catch (reserveErr: any) {
      await supabaseAdmin.from('orders').delete().eq('id', createdOrder.id);
      const statusCode = reserveErr instanceof StockReservationError ? reserveErr.statusCode : 409;
      return res.status(statusCode).json({
        success: false,
        message: reserveErr?.message || 'Insufficient stock to reserve this order.',
      });
    }

    // Notify Telegram-linked buyers that the order is awaiting payment.
    queueOrderStatusNotification({
      orderId: createdOrder.id,
      tranId: createdOrder.tran_id,
      userId: req.user?.id || null,
      stage: 'PENDING',
    });

    const remainingSeconds = Math.max(
      0,
      Math.ceil((qrResult.expiresAt - Date.now()) / 1000)
    );

    return res.status(201).json({
      success: true,
      data: {
        order_id: createdOrder.id,
        orderId: createdOrder.id,
        tran_id: tranId,
        tranId,
        subtotal: Number(subtotal.toFixed(2)),
        shipping_fee: shippingFee,
        total_amount: totalAmount,
        currency: 'USD',
        payment_status: 'PENDING',
        order_status: 'PENDING_VERIFICATION',
        qrImage: qrResult.qrImage,
        qr_image: qrResult.qrImage,
        qrString: qrResult.qrString,
        qr_string: qrResult.qrString,
        qr_payload: qrResult.qrString,
        md5: qrResult.md5,
        khqr_md5: qrResult.md5,
        bakong_deeplink: bakongDeeplink,
        expiresAt: expiresAtIso,
        expires_at: expiresAtIso,
        remaining_seconds: remainingSeconds,
        remainingSeconds,
        reused: false,
      },
    });
  } catch (err: any) {
    console.error('Checkout creation error:', err);
    return res.status(500).json({ success: false, message: err.message });
  }
}

export async function getPendingCheckout(req: AuthenticatedRequest, res: Response) {
  try {
    const tranId = String(req.query?.tran_id ?? req.query?.tranId ?? '').trim();
    const userId = req.user?.id || null;
    let order: PendingOrderRow | null = null;

    try {
      if (tranId) {
        const candidate = await findPendingOrderByTranId(tranId);
        if (candidate && (!candidate.user_id || candidate.user_id === userId)) {
          order = candidate;
        }
      }
      if (!order && userId) {
        const orders = await listPendingOrdersForUser(userId);
        const nowMs = Date.now();
        order =
          orders.find(
            (entry) => getPendingOrderExpiresMs(entry) > nowMs && Boolean(entry.khqr_string)
          ) || null;
      }
    } catch (err) {
      if (isMissingPendingOrderSchemaError(err)) {
        return res.json({ success: true, data: null });
      }
      throw err;
    }

    if (!order) {
      return res.json({ success: true, data: null });
    }

    const session = await buildPendingCheckoutResponse(order, { reused: true });
    if (!session || session.remaining_seconds <= 0) {
      return res.json({ success: true, data: null });
    }
    return res.json({ success: true, data: session });
  } catch (err: any) {
    console.error('Get pending checkout error:', err);
    return res.status(500).json({ success: false, message: err.message });
  }
}

export async function cancelPendingCheckout(req: AuthenticatedRequest, res: Response) {
  try {
    const tranId = String(req.body?.tran_id ?? req.body?.tranId ?? '').trim();
    const userId = req.user?.id || null;
    let order: PendingOrderRow | null = null;

    try {
      if (tranId) {
        const candidate = await findPendingOrderByTranId(tranId);
        if (candidate) {
          if (candidate.user_id && candidate.user_id !== userId) {
            return res.status(403).json({ success: false, message: 'Not allowed to cancel this order' });
          }
          order = candidate;
        } else {
          const { data: existing } = await supabaseAdmin
            .from('orders')
            .select('tran_id, payment_status, order_status')
            .eq('tran_id', tranId)
            .maybeSingle();
          if (existing?.payment_status === 'PAID') {
            return res.status(409).json({
              success: false,
              message: 'This order has already been paid.',
            });
          }
          if (existing?.order_status === 'CANCELLED') {
            return res.json({
              success: true,
              data: {
                tran_id: tranId,
                payment_status: existing.payment_status,
                order_status: 'CANCELLED',
                cancelled: false,
              },
            });
          }
          return res.status(404).json({
            success: false,
            message: 'Pending order not found',
          });
        }
      } else if (userId) {
        const orders = await listPendingOrdersForUser(userId);
        order = orders[0] || null;
      }
    } catch (err) {
      if (isMissingPendingOrderSchemaError(err)) {
        return res.status(404).json({ success: false, message: 'Pending order not found' });
      }
      throw err;
    }

    if (!order) {
      return res.status(400).json({
        success: false,
        message: 'tran_id is required to cancel a guest pending order',
      });
    }
    if (order.user_id && order.user_id !== userId) {
      return res.status(403).json({ success: false, message: 'Not allowed to cancel this order' });
    }

    const result = await cancelPendingOrder(order.id, 'USER_CANCELLED');
    if (!result.cancelled) {
      return res.status(409).json({
        success: false,
        message: 'This order can no longer be cancelled.',
      });
    }

    return res.json({
      success: true,
      data: {
        tran_id: order.tran_id,
        payment_status: 'FAILED',
        order_status: 'CANCELLED',
        cancelled: true,
      },
    });
  } catch (err: any) {
    console.error('Cancel pending checkout error:', err);
    return res.status(500).json({ success: false, message: err.message });
  }
}

const VERIFY_COOLDOWN_MS = 20_000;

type VerifyCacheEntry =
  | { expiresAt: number; result: PaymentSyncResult }
  | { expiresAt: number; error: { statusCode: number; message: string } };

const verifyCache = new Map<string, VerifyCacheEntry>();

function getCachedVerify(tranId: string): VerifyCacheEntry | null {
  const entry = verifyCache.get(tranId);
  if (!entry) return null;
  if (entry.expiresAt <= Date.now()) {
    verifyCache.delete(tranId);
    return null;
  }
  return entry;
}

function setCachedVerify(tranId: string, entry: VerifyCacheEntry) {
  if (verifyCache.size > 500) verifyCache.clear();
  verifyCache.set(tranId, entry);
}

/**
 * Optional manual "Check payment status" action. Throttled per tranId and cached
 * briefly so a customer cannot burn the Bakong API quota by tapping repeatedly.
 */
export async function verifyCheckoutPayment(req: Request, res: Response) {
  try {
    const tranId = String(req.body?.tran_id || req.params?.tranId || '').trim();
    const hash = String(req.body?.hash || req.query?.hash || '');
    const md5 = String(req.body?.md5 || req.query?.md5 || '');
    const shortHash = String(req.body?.short_hash || req.body?.shortHash || req.query?.short_hash || '');
    const fromAccountId = String(req.body?.from_account_id || req.body?.bank_id || req.query?.from_account_id || '');
    if (!tranId) {
      return res.status(400).json({ success: false, message: 'tran_id is required' });
    }

    // Always return the freshest local manual-review status without calling Bakong.
    const { data: currentOrder, error: currentError } = await supabaseAdmin
      .from('orders')
      .select('id, tran_id, payment_status, order_status, expires_at')
      .eq('tran_id', tranId)
      .maybeSingle();

    if (currentError || !currentOrder) {
      return res.status(404).json({ success: false, message: 'Order not found' });
    }

    const currentStatus = String(currentOrder.payment_status || 'PENDING');
    if (
      currentStatus === 'PENDING' &&
      currentOrder.order_status === 'PENDING_VERIFICATION' &&
      currentOrder.expires_at &&
      Date.parse(String(currentOrder.expires_at)) <= Date.now()
    ) {
      await cancelPendingOrder(currentOrder.id, 'RESERVATION_EXPIRED');
      return res.json({
        success: true,
        data: {
          tran_id: tranId,
          payment_status: 'FAILED',
          is_paid: false,
          already_paid: false,
          message: 'Payment reservation expired. Reserved stock has been released.',
        },
      });
    }
    if (currentStatus === 'FAILED' || currentOrder.order_status === 'CANCELLED') {
      return res.json({
        success: true,
        data: {
          tran_id: tranId,
          payment_status: 'FAILED',
          is_paid: false,
          already_paid: false,
          message: 'This order was cancelled or expired.',
        },
      });
    }
    if (currentStatus === 'PAID') {
      return res.json({
        success: true,
        data: {
          tran_id: tranId,
          payment_status: 'PAID',
          is_paid: true,
          already_paid: true,
          message: 'Order already marked PAID',
        },
      });
    }
    if (
      currentStatus === 'SUBMITTED_FOR_REVIEW' ||
      currentStatus === 'NEEDS_PROOF'
    ) {
      return res.json({
        success: true,
        data: {
          tran_id: tranId,
          payment_status: currentStatus,
          is_paid: false,
          already_paid: false,
          message:
            currentStatus === 'SUBMITTED_FOR_REVIEW'
              ? 'Payment proof is under review by our team.'
              : 'More payment proof is needed. Please resubmit your proof.',
        },
      });
    }

    // Optional proof fields should still be accepted from the manual check button.
    const hasProofInput = Boolean(hash || md5 || shortHash || fromAccountId);
    if (!hasProofInput) {
      const cached = getCachedVerify(tranId);
      if (cached) {
        if ('result' in cached) {
          return res.json({ success: true, data: cached.result });
        }
        return res.status(cached.error.statusCode).json({
          success: false,
          message: cached.error.message,
        });
      }
    }

    try {
      const result = await syncBakongPayment(tranId, undefined, hash, md5, shortHash, fromAccountId);
      if (!hasProofInput) {
        setCachedVerify(tranId, { expiresAt: Date.now() + VERIFY_COOLDOWN_MS, result });
      }
      return res.json({ success: true, data: result });
    } catch (err: any) {
      const statusCode = err instanceof PaymentSyncError ? err.statusCode : 500;
      const message = err?.message || 'Payment status check failed';
      if (!hasProofInput) {
        setCachedVerify(tranId, {
          expiresAt: Date.now() + VERIFY_COOLDOWN_MS,
          error: { statusCode, message },
        });
      }
      return res.status(statusCode).json({ success: false, message });
    }
  } catch (err: any) {
    console.error('Verify payment error:', err);
    return res.status(500).json({ success: false, message: err.message || 'Failed to check payment status' });
  }
}

export async function submitPaymentProof(req: Request, res: Response) {
  try {
    const tranId = String(req.body?.tran_id || req.body?.tranId || '').trim();
    const rawReference =
      req.body?.reference_id ??
      req.body?.reference ??
      req.body?.transaction_id ??
      req.body?.transaction_hash ??
      req.body?.hash ??
      '';
    let reference = String(rawReference || '').trim().slice(0, 255);
    if (/^[a-fA-F0-9]{8,64}$/.test(reference)) reference = reference.toLowerCase();

    const rawScreenshot =
      req.body?.screenshot_base64 ??
      req.body?.screenshot_data ??
      req.body?.screenshot ??
      req.body?.payment_screenshot ??
      '';
    const screenshotData = typeof rawScreenshot === 'string' ? rawScreenshot.trim() : '';
    const screenshotFileName = String(
      req.body?.screenshot_file_name ?? req.body?.screenshot_name ?? req.body?.filename ?? ''
    ).slice(0, 200);
    const screenshotContentType = String(
      req.body?.screenshot_content_type ?? req.body?.content_type ?? ''
    ).slice(0, 100);

    const payerName = String(req.body?.payer_name || '').trim().slice(0, 255) || null;
    const bankName = String(req.body?.bank_name || '').trim().slice(0, 120) || null;
    const accountNumber = String(req.body?.account_number || '').trim().slice(0, 120) || null;
    const bankNote = String(req.body?.bank_note || req.body?.note || '').trim().slice(0, 1000) || null;

    if (!tranId) {
      return res.status(400).json({ success: false, message: 'tran_id is required' });
    }

    // Fetch order; gracefully fall back to base columns before the review migration is applied.
    const detailedOrder = await supabaseAdmin
      .from('orders')
      .select(
        'id, tran_id, total_amount, currency, customer_name, customer_phone, payment_status, order_status, expires_at, payment_reference, payment_proof_url, payment_proof_path'
      )
      .eq('tran_id', tranId)
      .maybeSingle();

    let order: any = detailedOrder.data;
    let fetchError: any = detailedOrder.error;
    if (fetchError && (isMissingPaymentReviewSchemaError(fetchError) || isMissingPendingOrderSchemaError(fetchError))) {
      const baseOrder = await supabaseAdmin
        .from('orders')
        .select('id, tran_id, total_amount, customer_name, customer_phone, payment_status, order_status')
        .eq('tran_id', tranId)
        .maybeSingle();
      order = baseOrder.data;
      fetchError = baseOrder.error;
    }

    if (fetchError || !order) {
      return res.status(404).json({ success: false, message: 'Order not found' });
    }
    if (order.payment_status === 'PAID') {
      return res.json({
        success: true,
        data: {
          tran_id: tranId,
          payment_status: 'PAID',
          already_paid: true,
          message: 'Order is already paid.',
        },
      });
    }
    if (order.order_status === 'CANCELLED' || order.payment_status === 'FAILED') {
      return res.status(409).json({
        success: false,
        message: 'This order was cancelled or expired and can no longer accept payment proof.',
      });
    }

    // Server-side TTL & state transition guard: only active PENDING / NEEDS_PROOF / SUBMITTED_FOR_REVIEW
    // orders can accept proof; expired PENDING orders release their stock and must be re-placed.
    if (
      order.payment_status === 'PENDING' &&
      order.expires_at &&
      Date.parse(String(order.expires_at)) <= Date.now()
    ) {
      await cancelPendingOrder(order.id, 'RESERVATION_EXPIRED');
      return res.status(409).json({
        success: false,
        message: 'Your payment reservation expired and stock was released. Please place a new order.',
      });
    }
    if (
      !['PENDING', 'PENDING_VERIFICATION', 'NEEDS_PROOF', 'SUBMITTED_FOR_REVIEW'].includes(
        String(order.payment_status || '')
      )
    ) {
      return res.status(409).json({
        success: false,
        message: `Invalid payment state transition from ${order.payment_status}.`,
      });
    }

    const hasNewScreenshot = Boolean(screenshotData);
    if (!reference && !hasNewScreenshot) {
      return res.status(400).json({
        success: false,
        message: 'Please enter a transaction/reference ID or upload a payment screenshot.',
      });
    }

    let uploaded: { path: string; url: string; contentType: string } | null = null;
    if (hasNewScreenshot) {
      try {
        uploaded = await uploadPaymentProofImage({
          tranId,
          data: screenshotData,
          fileName: screenshotFileName,
          contentType: screenshotContentType,
        });
      } catch (err) {
        if (err instanceof PaymentProofStorageError) {
          return res.status(err.statusCode).json({ success: false, message: err.message });
        }
        throw err;
      }
    }

    const now = new Date().toISOString();
    const nextReference = reference || order.payment_reference || null;
    const nextProofUrl = uploaded?.url || order.payment_proof_url || null;
    const nextProofPath = uploaded?.path || order.payment_proof_path || null;

    const proofPayload = {
      type: 'PAYMENT_PROOF',
      reference_id: nextReference,
      hash: nextReference,
      bank_name: bankName,
      account_number: accountNumber,
      payer_name: payerName,
      bank_note: bankNote,
      screenshot_url: nextProofUrl,
      submitted_at: now,
    };

    const { error: updateError } = await supabaseAdmin
      .from('orders')
      .update({
        payment_status: 'SUBMITTED_FOR_REVIEW',
        payment_reference: nextReference,
        payment_proof_url: nextProofUrl,
        payment_proof_path: nextProofPath,
        payment_payer_name: payerName,
        payment_bank_name: bankName,
        payment_account_number: accountNumber,
        payment_bank_note: bankNote,
        payment_submitted_at: now,
        payment_rejection_reason: null,
        payment_note: JSON.stringify(proofPayload),
      })
      .eq('id', order.id);

    if (updateError) {
      if (uploaded?.path) await removePaymentProofImage(uploaded.path);
      if (isMissingPaymentReviewSchemaError(updateError)) {
        return res.status(500).json({
          success: false,
          message: paymentReviewSchemaMessage(updateError.message),
        });
      }
      throw new Error(updateError.message);
    }

    // Clean up the previous screenshot when a customer replaces it.
    if (
      uploaded?.path &&
      order.payment_proof_path &&
      order.payment_proof_path !== uploaded.path
    ) {
      void removePaymentProofImage(order.payment_proof_path);
    }

    // Notify admins / Telegram ops ONLY on proof_submitted with order ID, amount, and proof image.
    queueAdminPaymentProofSubmittedNotification({
      orderId: order.id,
      tranId,
      totalAmount: Number(order.total_amount || 0),
      currency: String(order.currency || 'USD'),
      customerName: order.customer_name,
      customerPhone: order.customer_phone,
      paymentReference: nextReference,
      paymentProofUrl: nextProofUrl,
      payerName,
      bankName,
    });

    return res.json({
      success: true,
      data: {
        tran_id: tranId,
        payment_status: 'SUBMITTED_FOR_REVIEW',
        payment_reference: nextReference,
        payment_proof_url: nextProofUrl,
        payment_submitted_at: now,
        already_paid: false,
        message: 'Payment proof submitted. Our team will review it manually.',
      },
    });
  } catch (err: any) {
    console.error('Submit payment proof error:', err);
    return res.status(500).json({
      success: false,
      message: err.message || 'Failed to submit payment proof',
    });
  }
}
