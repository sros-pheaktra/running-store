import { Request, Response } from 'express';
import { supabaseAdmin } from '../config/supabase';
import { bakongConfig } from '../config/bakong';
import { generateBakongDeeplink, generateBakongKhqr } from '../services/bakongService';
import { PaymentSyncError, syncBakongPayment } from '../services/paymentSync';
import { AuthenticatedRequest } from '../middleware/authMiddleware';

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

    if (!hasCoords && !cleanMapUrl) {
      return res.status(400).json({
        success: false,
        message: 'Please select your delivery location on Google Maps',
      });
    }

    // 1. Fetch authoritative variant & parent product pricing from Supabase
    const variantIds = items.map((i: CartRequestItem) => i.variant_id);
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

    // 5. Generate dynamic Bakong KHQR for the exact order total + store its MD5
    const qrResult = await generateBakongKhqr({ tranId, amount: totalAmount });
    const bakongDeeplink = await generateBakongDeeplink(qrResult.qrString);

    // 6. Insert PENDING order with payment_md5 for Bakong verification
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
        payment_status: 'PENDING',
        payment_provider: 'BAKONG_KHQR',
        payment_md5: qrResult.md5,
        order_status: 'PROCESSING',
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
      throw new Error(msg);
    }

    // 7. Insert order_items snapshots
    const itemsWithOrderId = orderItemsToInsert.map((item) => ({
      ...item,
      order_id: createdOrder.id,
    }));

    const { error: itemsError } = await supabaseAdmin.from('order_items').insert(itemsWithOrderId);
    if (itemsError) throw itemsError;

    return res.status(201).json({
      success: true,
      data: {
        tran_id: tranId,
        subtotal: Number(subtotal.toFixed(2)),
        shipping_fee: shippingFee,
        total_amount: totalAmount,
        qrImage: qrResult.qrImage,
        qrString: qrResult.qrString,
        md5: qrResult.md5,
        bakong_deeplink: bakongDeeplink,
      },
    });
  } catch (err: any) {
    console.error('Checkout creation error:', err);
    return res.status(500).json({ success: false, message: err.message });
  }
}

/**
 * Called by the client while the KHQR modal / order confirmation page is open.
 * Checks the order's MD5 with Bakong Open API and syncs PAID/FAILED idempotently.
 */
export async function verifyCheckoutPayment(req: Request, res: Response) {
  try {
    const tranId = String(req.body?.tran_id || req.params?.tranId || '');
    const hash = String(req.body?.hash || req.query?.hash || '');
    const md5 = String(req.body?.md5 || req.query?.md5 || '');
    const shortHash = String(req.body?.short_hash || req.body?.shortHash || req.query?.short_hash || '');
    const fromAccountId = String(req.body?.from_account_id || req.body?.bank_id || req.query?.from_account_id || '');
    if (!tranId) {
      return res.status(400).json({ success: false, message: 'tran_id is required' });
    }
    const result = await syncBakongPayment(tranId, undefined, hash, md5, shortHash, fromAccountId);
    return res.json({ success: true, data: result });
  } catch (err: any) {
    const statusCode = err instanceof PaymentSyncError ? err.statusCode : 500;
    return res.status(statusCode).json({ success: false, message: err.message });
  }
}

export async function submitPaymentProof(req: Request, res: Response) {
  try {
    const tranId = String(req.body?.tran_id || '').trim();
    const bankName = String(req.body?.bank_name || '').trim().slice(0, 100);
    const accountNumber = String(req.body?.account_number || '').trim().slice(0, 100);
    const hash = String(req.body?.hash || req.body?.short_hash || '').trim().toLowerCase().slice(0, 128);

    if (!tranId) {
      return res.status(400).json({ success: false, message: 'tran_id is required' });
    }
    if (!bankName || !accountNumber || !hash) {
      return res.status(400).json({
        success: false,
        message: 'Bank name, account number, and Bakong hash are required.',
      });
    }
    if (!/^[a-f0-9]{8}$|^[a-f0-9]{32}$|^[a-f0-9]{64}$/.test(hash)) {
      return res.status(400).json({
        success: false,
        message: 'Hash must be 8, 32, or 64 hexadecimal characters.',
      });
    }

    const { data: order, error: fetchError } = await supabaseAdmin
      .from('orders')
      .select('id, tran_id, payment_status')
      .eq('tran_id', tranId)
      .maybeSingle();

    if (fetchError || !order) {
      return res.status(404).json({ success: false, message: 'Order not found' });
    }
    if (order.payment_status === 'PAID') {
      return res.json({ success: true, data: { tran_id: tranId, payment_status: 'PAID', message: 'Order is already paid.' } });
    }

    const note = JSON.stringify({
      type: 'PAYMENT_PROOF',
      bank_name: bankName,
      account_number: accountNumber,
      hash,
      submitted_at: new Date().toISOString(),
    });

    const { error: updateError } = await supabaseAdmin
      .from('orders')
      .update({ payment_note: note })
      .eq('id', order.id);

    if (updateError) throw new Error(updateError.message);

    return res.json({
      success: true,
      data: {
        tran_id: tranId,
        payment_status: order.payment_status,
        message: 'Payment proof submitted. Admin will verify your payment manually.',
      },
    });
  } catch (err: any) {
    console.error('Submit payment proof error:', err);
    return res.status(500).json({ success: false, message: err.message || 'Failed to submit payment proof' });
  }
}
