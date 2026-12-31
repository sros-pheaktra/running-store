import { Request, Response } from 'express';
import { supabaseAdmin } from '../config/supabase';
import { bakongConfig } from '../config/bakong';
import { generateBakongDeeplink, generateBakongKhqr } from '../services/bakongService';
import { PaymentSyncError, syncBakongPayment, PaymentSyncResult } from '../services/paymentSync';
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
import { queueOrderStatusNotification } from '../services/telegramNotifications';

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

    // 2. Validate stock & calculate authoritative subtotal
    let subtotal = 0;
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

      if (variant.stock_quantity < reqItem.quantity) {
        return res.status(400).json({
          success: false,
          message: `Insufficient stock for ${product.name} (${variant.size} / ${variant.color}). Available: ${variant.stock_quantity}`,
        });
      }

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

    // 3. Flat shipping fee across Phnom Penh and Provinces & grand total
    const shippingFee = bakongConfig.shippingFee;
    const totalAmount = Number((subtotal + shippingFee).toFixed(2));

    // 4. Generate unique transaction reference for this storefront
    const tranId = `GLIT${Date.now().toString().slice(-10)}${Math.floor(100 + Math.random() * 900)}`;

    // 5. Generate dynamic Bakong KHQR for the exact order total + store its MD5.
    //    No payment verification call is made during checkout creation.
    const qrResult = await generateBakongKhqr({ tranId, amount: totalAmount });
    const bakongDeeplink = await generateBakongDeeplink(qrResult.qrString);
    const expiresAtIso = new Date(qrResult.expiresAt).toISOString();

    // 6. Insert PENDING order awaiting manual payment proof / admin approval.
    const { data: createdOrder, error: orderError } = await supabaseAdmin
      .from('orders')
      .insert({
        tran_id: tranId,
        user_id: req.user?.id || null,
        customer_name,
        customer_phone,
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
      })
      .select('id, tran_id')
      .single();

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

    // 7. Insert order_items snapshots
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

    // Notify Telegram-linked buyers that the order is awaiting payment.
    queueOrderStatusNotification({
      orderId: createdOrder.id,
      tranId: createdOrder.tran_id,
      userId: req.user?.id || null,
      stage: 'PENDING',
    });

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
        bakong_deeplink: bakongDeeplink,
        expiresAt: expiresAtIso,
        expires_at: expiresAtIso,
      },
    });
  } catch (err: any) {
    console.error('Checkout creation error:', err);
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
      .select('tran_id, payment_status')
      .eq('tran_id', tranId)
      .maybeSingle();

    if (currentError || !currentOrder) {
      return res.status(404).json({ success: false, message: 'Order not found' });
    }

    const currentStatus = String(currentOrder.payment_status || 'PENDING');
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
        'id, tran_id, payment_status, order_status, payment_reference, payment_proof_url, payment_proof_path'
      )
      .eq('tran_id', tranId)
      .maybeSingle();

    let order: any = detailedOrder.data;
    let fetchError: any = detailedOrder.error;
    if (fetchError && isMissingPaymentReviewSchemaError(fetchError)) {
      const baseOrder = await supabaseAdmin
        .from('orders')
        .select('id, tran_id, payment_status, order_status')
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
    if (order.order_status === 'CANCELLED') {
      return res.status(409).json({
        success: false,
        message: 'This order was cancelled and can no longer accept payment proof.',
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
