import { Response } from 'express';
import { supabaseAdmin } from '../config/supabase';
import { paywayConfig } from '../config/payway';
import {
  buildPayWayPurchaseFields,
  generatePayWayQr,
  PayWayItem,
} from '../services/paywayService';
import { AuthenticatedRequest } from '../middleware/authMiddleware';

interface CartRequestItem {
  variant_id: string;
  quantity: number;
}

export async function createCheckout(req: AuthenticatedRequest, res: Response) {
  try {
    const {
      customer_name,
      customer_phone,
      delivery_zone,
      shipping_address,
      items,
      payment_option = 'abapay_khqr',
    } = req.body;

    if (!customer_name || !customer_phone || !shipping_address || !Array.isArray(items) || items.length === 0) {
      return res.status(400).json({ success: false, message: 'Missing required checkout fields or empty cart' });
    }

    if (!['PHNOM_PENH', 'PROVINCE'].includes(delivery_zone)) {
      return res.status(400).json({ success: false, message: 'Invalid delivery_zone (must be PHNOM_PENH or PROVINCE)' });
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
    const paywayItems: PayWayItem[] = [];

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

      paywayItems.push({
        name: `${product.name} (${variant.size})`,
        quantity: String(reqItem.quantity),
        price: unitPrice.toFixed(2),
      });
    }

    // 3. Calculate localized shipping fee & grand total
    const shippingFee =
      delivery_zone === 'PHNOM_PENH'
        ? paywayConfig.shippingFees.PHNOM_PENH
        : paywayConfig.shippingFees.PROVINCE;
    const totalAmount = Number((subtotal + shippingFee).toFixed(2));

    // 4. Generate unique <= 20 char tran_id for ABA PayWay
    const tranId = `RUN${Date.now().toString().slice(-10)}${Math.floor(100 + Math.random() * 900)}`;

    // 5. Insert PENDING order
    const { data: createdOrder, error: orderError } = await supabaseAdmin
      .from('orders')
      .insert({
        tran_id: tranId,
        user_id: req.user?.id || null,
        customer_name,
        customer_phone,
        delivery_zone,
        shipping_address,
        shipping_fee: shippingFee,
        total_amount: totalAmount,
        payment_status: 'PENDING',
        order_status: 'PROCESSING',
      })
      .select('id, tran_id')
      .single();

    if (orderError || !createdOrder) {
      throw new Error(orderError?.message || 'Failed to create order record');
    }

    // 6. Insert order_items snapshots
    const itemsWithOrderId = orderItemsToInsert.map((item) => ({
      ...item,
      order_id: createdOrder.id,
    }));

    const { error: itemsError } = await supabaseAdmin.from('order_items').insert(itemsWithOrderId);
    if (itemsError) throw itemsError;

   // 7. Generate ABA PayWay KHQR (or signed card fields)
    const serverBaseUrl = `${req.protocol}://${req.get('host')}`;
    const returnUrl = `${serverBaseUrl}/api/webhooks/payway`;
    const continueSuccessUrl = `${paywayConfig.clientUrl}/order-confirmation/${tranId}`;

    if (payment_option === 'abapay_khqr') {
      const qrResult = await generatePayWayQr({
        tranId,
        amount: totalAmount,
        items: paywayItems,
        customerName: customer_name,
        customerPhone: customer_phone,
        returnUrl,
      });

      return res.status(201).json({
        success: true,
        data: {
          tran_id: tranId,
          subtotal: Number(subtotal.toFixed(2)),
          shipping_fee: shippingFee,
          total_amount: totalAmount,
          ...qrResult,
        },
      });
    }

    const paywayFields = buildPayWayPurchaseFields({
      tranId,
      amount: totalAmount,
      items: paywayItems,
      customerName: customer_name,
      customerPhone: customer_phone,
      paymentOption: 'cards',
      returnUrl,
      continueSuccessUrl,
    });

    return res.status(201).json({
      success: true,
      data: {
        tran_id: tranId,
        subtotal: Number(subtotal.toFixed(2)),
        shipping_fee: shippingFee,
        total_amount: totalAmount,
        payway_fields: paywayFields,
      },
    });
  } catch (err: any) {
    console.error('Checkout creation error:', err);
    return res.status(500).json({ success: false, message: err.message });
  }
}