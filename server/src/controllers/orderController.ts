import { Request, Response } from 'express';
import { supabaseAdmin } from '../config/supabase';
import { AuthenticatedRequest } from '../middleware/authMiddleware';
import { isMissingPaymentReviewSchemaError } from '../services/paymentReview';

const CUSTOMER_ORDER_SELECT_BASE = `
  id,
  tran_id,
  customer_name,
  customer_phone,
  shipping_address,
  shipping_lat,
  shipping_lng,
  map_url,
  shipping_fee,
  total_amount,
  payment_status,
  order_status,
  created_at,
  items:order_items(
    id,
    variant_id,
    product_name_snapshot,
    variant_snapshot,
    quantity,
    unit_price
  )
`;

const CUSTOMER_ORDER_SELECT = `
  id,
  tran_id,
  customer_name,
  customer_phone,
  shipping_address,
  shipping_lat,
  shipping_lng,
  map_url,
  shipping_fee,
  total_amount,
  currency,
  payment_status,
  payment_provider,
  payment_reference,
  payment_proof_url,
  payment_payer_name,
  payment_bank_name,
  payment_bank_note,
  payment_submitted_at,
  payment_rejection_reason,
  payment_reviewed_at,
  payment_confirmed_at,
  order_status,
  created_at,
  items:order_items(
    id,
    variant_id,
    product_name_snapshot,
    variant_snapshot,
    quantity,
    unit_price
  )
`;

interface ReorderInfo {
  variant_id: string;
  product_id: string;
  name: string;
  name_km: string | null;
  sku: string;
  size: string;
  color: string;
  price: number;
  stock_quantity: number;
  image: string;
  product_active: boolean;
  category: string | null;
  department: string | null;
}

/**
 * Attach the current variant/product details needed to build a cart line from
 * historical order items. Order rows only keep snapshots, so prices, stock and
 * images are resolved live at read time.
 */
async function attachReorderInfo<T extends { items?: any[] }>(orders: T[]): Promise<T[]> {
  if (!Array.isArray(orders) || orders.length === 0) return orders;

  const variantIds = Array.from(
    new Set(
      orders
        .flatMap((order) => order.items || [])
        .map((item) => String(item?.variant_id || '').trim())
        .filter(Boolean)
    )
  );

  if (variantIds.length === 0) {
    return orders.map((order) => ({
      ...order,
      items: (order.items || []).map((item) => ({ ...item, reorder: null })),
    }));
  }

  const { data: variants, error } = await supabaseAdmin
    .from('product_variants')
    .select(
      'id, product_id, size, color, sku, stock_quantity, image_url, price_override, product:products(id, name, name_km, base_price, category, department, is_active, image_url, color_images)'
    )
    .in('id', variantIds);

  if (error) {
    console.warn('Could not load reorder variant details:', error.message);
  }

  const reorderByVariant = new Map<string, ReorderInfo>();
  for (const variant of (variants || []) as any[]) {
    const product = Array.isArray(variant?.product) ? variant.product[0] : variant?.product;
    if (!variant?.id || !product) continue;

    const overrideRaw = variant.price_override;
    const override =
      overrideRaw !== null && overrideRaw !== undefined && String(overrideRaw).trim() !== ''
        ? Number(overrideRaw)
        : Number.NaN;
    const basePrice = Number(product.base_price) || 0;
    const price = Number.isFinite(override) && override > 0 ? override : basePrice;

    const colorImages = Array.isArray(product.color_images) ? product.color_images : [];
    const matchingColorImage = colorImages.find(
      (entry: any) =>
        String(entry?.color || '').trim().toLowerCase() ===
        String(variant.color || '').trim().toLowerCase()
    )?.image_url;
    const image =
      String(variant.image_url || '').trim() ||
      String(matchingColorImage || '').trim() ||
      String(product.image_url || '').trim() ||
      '';

    reorderByVariant.set(String(variant.id), {
      variant_id: String(variant.id),
      product_id: String(variant.product_id || product.id || ''),
      name: String(product.name || ''),
      name_km: product.name_km || null,
      sku: String(variant.sku || ''),
      size: String(variant.size || ''),
      color: String(variant.color || ''),
      price,
      stock_quantity: Math.max(0, Math.floor(Number(variant.stock_quantity) || 0)),
      image,
      product_active: product.is_active !== false,
      category: product.category || null,
      department: product.department || null,
    });
  }

  return orders.map((order) => ({
    ...order,
    items: (order.items || []).map((item) => ({
      ...item,
      reorder: item?.variant_id
        ? reorderByVariant.get(String(item.variant_id)) || null
        : null,
    })),
  }));
}

export async function listMyOrders(req: AuthenticatedRequest, res: Response) {
  try {
    if (!req.user?.id) {
      return res.status(401).json({ success: false, message: 'Authentication required' });
    }

    const first = await supabaseAdmin
      .from('orders')
      .select(CUSTOMER_ORDER_SELECT)
      .eq('user_id', req.user.id)
      .order('created_at', { ascending: false });

    let data: any = first.data;
    let error: any = first.error;

    if (error && isMissingPaymentReviewSchemaError(error)) {
      const retry = await supabaseAdmin
        .from('orders')
        .select(CUSTOMER_ORDER_SELECT_BASE)
        .eq('user_id', req.user.id)
        .order('created_at', { ascending: false });
      data = retry.data;
      error = retry.error;
    }

    if (error) throw new Error(error.message);

    const ordersWithReorder = await attachReorderInfo(Array.isArray(data) ? data : []);
    return res.json({ success: true, data: ordersWithReorder });
  } catch (err: any) {
    console.error('List customer orders error:', err);
    return res.status(500).json({ success: false, message: err.message });
  }
}

export async function getOrderByTranId(req: Request, res: Response) {
  try {
    const { tranId } = req.params;

    const first = await supabaseAdmin
      .from('orders')
      .select(CUSTOMER_ORDER_SELECT)
      .eq('tran_id', tranId)
      .maybeSingle();

    let data: any = first.data;
    let error: any = first.error;

    if (error && isMissingPaymentReviewSchemaError(error)) {
      const retry = await supabaseAdmin
        .from('orders')
        .select(CUSTOMER_ORDER_SELECT_BASE)
        .eq('tran_id', tranId)
        .maybeSingle();
      data = retry.data;
      error = retry.error;
    }

    if (error || !data) {
      return res.status(404).json({ success: false, message: 'Order not found' });
    }

    const [orderWithReorder] = await attachReorderInfo([data]);
    return res.json({ success: true, data: orderWithReorder || data });
  } catch (err: any) {
    return res.status(500).json({ success: false, message: err.message });
  }
}
