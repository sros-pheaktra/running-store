import { Request, Response } from 'express';
import { supabaseAdmin } from '../config/supabase';
import { paywayConfig } from '../config/payway';
import { PaymentSyncError, syncPayWayPayment } from '../services/paymentSync';

const ALLOWED_SIZES = ['XS', 'S', 'M', 'L', 'XL', 'S/M', 'L/XL', 'OS'];
const ACCESSORY_CATEGORIES = ['Accessories & Belts', 'Hydration & Packs'];
const ALLOWED_AUDIENCES = ['Unisex', 'Men', 'Women', 'Accessories'];

const COLOR_HEX_MAP: Record<string, string> = {
  black: '#0F1115',
  'volt black': '#0F1115',
  'signal orange': '#FF5500',
  'midnight slate': '#1E242B',
  'slate grey': '#64748B',
  'slate gray': '#64748B',
  'deep teal': '#115E59',
  plum: '#7E22CE',
  'smoke grey': '#6B7280',
  'smoke gray': '#6B7280',
  volt: '#A3E635',
  stone: '#D6D3D1',
  white: '#FFFFFF',
  navy: '#1E3A8A',
  grey: '#6B7280',
  gray: '#6B7280',
};

function normalizeSize(raw: unknown): string {
  const value = String(raw ?? 'M').trim().toUpperCase();
  if (/^(OS|ONE SIZE|ONE-SIZE)$/.test(value)) return 'OS';
  if (!ALLOWED_SIZES.includes(value)) {
    throw new Error(`Invalid size "${raw}". Allowed sizes: ${ALLOWED_SIZES.join(', ')}`);
  }
  return value;
}

function resolveColorHex(color: string, explicitHex?: unknown): string {
  if (typeof explicitHex === 'string' && /^#[0-9A-F]{6}$/i.test(explicitHex.trim())) {
    return explicitHex.trim().toUpperCase();
  }
  return COLOR_HEX_MAP[color.trim().toLowerCase()] || '#0F1115';
}

function placeholderImageUrl(name: string): string {
  return `https://placehold.co/800x800/0F1115/A3E635?text=${encodeURIComponent(name)}`;
}

export async function uploadProductImage(req: Request, res: Response) {
  try {
    const { fileName, base64Data, contentType = 'image/jpeg' } = req.body;

    if (!fileName || !base64Data) {
      return res.status(400).json({ success: false, message: 'fileName and base64Data are required' });
    }

    const rawData = String(base64Data);
    const dataUrlMatch = rawData.match(/^data:([^;]+);base64,(.*)$/s);
    const resolvedContentType = dataUrlMatch ? dataUrlMatch[1] : String(contentType);
    if (!/^image\/(jpeg|jpg|png|webp|gif|avif)$/i.test(resolvedContentType)) {
      return res.status(400).json({
        success: false,
        message: 'Unsupported image type. Use JPG, PNG, WebP, GIF, or AVIF.',
      });
    }

    const cleanBase64 = (dataUrlMatch ? dataUrlMatch[2] : rawData).replace(/\s/g, '');
    const buffer = Buffer.from(cleanBase64, 'base64');
    if (!buffer.length) {
      return res.status(400).json({ success: false, message: 'Uploaded image is empty.' });
    }
    const maxBytes = 20 * 1024 * 1024;
    if (buffer.length > maxBytes) {
      return res.status(413).json({
        success: false,
        message: 'Image must be 20MB or smaller.',
      });
    }

    const safeName = String(fileName).replace(/[^a-zA-Z0-9._-]/g, '-');
    const storagePath = `products/${Date.now()}-${safeName}`;

    const { error: uploadError } = await supabaseAdmin.storage
      .from('product-images')
      .upload(storagePath, buffer, {
        contentType: resolvedContentType === 'image/jpg' ? 'image/jpeg' : resolvedContentType,
        upsert: true,
      });

    if (uploadError) {
      throw new Error(uploadError.message);
    }

    const { data: publicUrlData } = supabaseAdmin.storage
      .from('product-images')
      .getPublicUrl(storagePath);

    return res.status(201).json({
      success: true,
      data: {
        path: storagePath,
        publicUrl: publicUrlData.publicUrl,
      },
    });
  } catch (err: any) {
    console.error('Admin image upload error:', err);
    return res.status(500).json({ success: false, message: err.message });
  }
}

export async function createProductWithVariants(req: Request, res: Response) {
  try {
    const {
      name,
      category,
      department,
      audience,
      description,
      description_km,
      base_price,
      image_url,
      fabric_details,
      size_guide_json,
      is_active = true,
      variants = [],
    } = req.body;

    if (!name || !category || base_price === undefined) {
      return res.status(400).json({
        success: false,
        message: 'name, category, and base_price are required',
      });
    }

    const price = Number(base_price);
    if (!Number.isFinite(price) || price < 0) {
      return res.status(400).json({
        success: false,
        message: 'base_price must be a valid non-negative number',
      });
    }

    const normalizedCategory = String(category).trim();
    const rawDepartment = String(department || '').trim().toUpperCase();
    const resolvedDepartment =
      rawDepartment === 'APPAREL' || rawDepartment === 'ACCESSORIES'
        ? rawDepartment
        : ACCESSORY_CATEGORIES.includes(normalizedCategory)
          ? 'ACCESSORIES'
          : 'APPAREL';

    const resolvedAudience = ALLOWED_AUDIENCES.includes(String(audience))
      ? String(audience)
      : resolvedDepartment === 'ACCESSORIES'
        ? 'Accessories'
        : 'Unisex';

    const productName = String(name).trim();
    const fallbackImage = image_url || placeholderImageUrl(productName);
    const skuPrefix = productName
      .toUpperCase()
      .replace(/[^A-Z0-9]+/g, '-')
      .replace(/(^-|-$)/g, '')
      .slice(0, 14);

    const { data: product, error: productError } = await supabaseAdmin
      .from('products')
      .insert({
        name: productName,
        description: description?.trim() || '',
        description_km: description_km?.trim() || null,
        category: normalizedCategory,
        department: resolvedDepartment,
        audience: resolvedAudience,
        base_price: price,
        fabric_details: fabric_details?.trim() || null,
        size_guide_json:
          size_guide_json && typeof size_guide_json === 'object' ? size_guide_json : {},
        is_active: Boolean(is_active),
      })
      .select('*')
      .single();

    if (productError || !product) {
      throw new Error(productError?.message || 'Failed to create product');
    }

    const rawVariants: any[] =
      Array.isArray(variants) && variants.length > 0
        ? variants
        : [{ size: 'M', color: 'Black', stock_quantity: 10 }];

    const seen = new Set<string>();
    let variantRows: Array<Record<string, unknown>>;
    try {
      variantRows = rawVariants.map((v: any, idx: number) => {
        const size = normalizeSize(v.size);
        const color = String(v.color || 'Black').trim() || 'Black';
        const key = `${size}::${color.toLowerCase()}`;
        if (seen.has(key)) {
          throw new Error(`Duplicate variant for size ${size} and color ${color}`);
        }
        seen.add(key);

        const stock = Number(v.stock_quantity ?? 0);
        return {
          product_id: product.id,
          size,
          color,
          color_hex: resolveColorHex(color, v.color_hex),
          sku:
            String(v.sku || '').trim() ||
            `${skuPrefix || 'KP'}-${idx + 1}-${size.replace('/', '')}-${Math.floor(
              1000 + Math.random() * 9000
            )}`.slice(0, 100),
          stock_quantity: Number.isFinite(stock) ? Math.max(0, Math.floor(stock)) : 0,
          image_url: String(v.image_url || '').trim() || fallbackImage,
        };
      });
    } catch (validationError: any) {
      await supabaseAdmin.from('products').delete().eq('id', product.id);
      return res.status(400).json({ success: false, message: validationError.message });
    }

    const { data: createdVariants, error: variantError } = await supabaseAdmin
      .from('product_variants')
      .insert(variantRows)
      .select('*');

    if (variantError) {
      // Avoid leaving an orphaned product when its variants cannot be saved
      await supabaseAdmin.from('products').delete().eq('id', product.id);
      throw new Error(variantError.message);
    }

    return res.status(201).json({
      success: true,
      data: {
        ...product,
        variants: createdVariants || [],
      },
    });
  } catch (err: any) {
    console.error('Create product error:', err);
    return res.status(500).json({ success: false, message: err.message });
  }
}

export async function listAdminProducts(_req: Request, res: Response) {
  try {
    const { data, error } = await supabaseAdmin
      .from('products')
      .select('*, variants:product_variants(*)')
      .order('created_at', { ascending: false });

    if (error) throw new Error(error.message);

    return res.json({ success: true, data: data || [] });
  } catch (err: any) {
    console.error('List admin products error:', err);
    return res.status(500).json({ success: false, message: err.message });
  }
}

export async function updateVariantStock(req: Request, res: Response) {
  try {
    const { variantId } = req.params;
    const rawStock = req.body?.stock_quantity;
    const stock = Number(rawStock);

    if (!variantId) {
      return res.status(400).json({ success: false, message: 'variantId is required' });
    }
    if (!Number.isFinite(stock) || !Number.isInteger(stock) || stock < 0) {
      return res.status(400).json({
        success: false,
        message: 'stock_quantity must be a non-negative integer',
      });
    }

    const { data, error } = await supabaseAdmin
      .from('product_variants')
      .update({ stock_quantity: stock })
      .eq('id', variantId)
      .select('*')
      .single();

    if (error || !data) {
      if (error?.code === 'PGRST116') {
        return res.status(404).json({ success: false, message: 'Variant not found' });
      }
      throw new Error(error?.message || 'Failed to update variant stock');
    }

    return res.json({ success: true, data });
  } catch (err: any) {
    console.error('Update variant stock error:', err);
    return res.status(500).json({ success: false, message: err.message });
  }
}

export async function getAdminOverview(_req: Request, res: Response) {
  try {
    const { data: orders, error: ordersError } = await supabaseAdmin
      .from('orders')
      .select(`
        id,
        tran_id,
        customer_name,
        customer_phone,
        delivery_zone,
        shipping_fee,
        total_amount,
        payment_status,
        order_status,
        created_at,
        order_items (
          id,
          product_name_snapshot,
          variant_snapshot,
          quantity,
          unit_price
        )
      `)
      .order('created_at', { ascending: false });

    if (ordersError) throw new Error(ordersError.message);

    const { data: lowStockRows, error: lowStockError } = await supabaseAdmin
      .from('product_variants')
      .select('id, product_id, size, color, sku, stock_quantity, product:products(name)')
      .lte('stock_quantity', 3)
      .order('stock_quantity', { ascending: true });

    if (lowStockError) throw new Error(lowStockError.message);

    const allOrders = orders || [];
    const paidOrders = allOrders.filter((o: any) => o.payment_status === 'PAID');
    const totalRevenue = paidOrders.reduce(
      (sum: number, order: any) => sum + Number(order.total_amount || 0),
      0
    );
    const phnomPenhOrders = allOrders.filter(
      (o: any) => o.delivery_zone === 'PHNOM_PENH'
    ).length;
    const provinceOrders = allOrders.filter((o: any) => o.delivery_zone === 'PROVINCE').length;

    const lowStockVariants = (lowStockRows || []).map((row: any) => {
      const product = Array.isArray(row.product) ? row.product[0] : row.product;
      return {
        id: row.id,
        product_id: row.product_id,
        product_name: product?.name || 'Unknown product',
        size: row.size,
        color: row.color,
        sku: row.sku,
        stock_quantity: row.stock_quantity,
      };
    });

    return res.json({
      success: true,
      data: {
        total_revenue: Number(totalRevenue.toFixed(2)),
        paid_orders: paidOrders.length,
        low_stock_count: lowStockVariants.length,
        phnom_penh_orders: phnomPenhOrders,
        province_orders: provinceOrders,
        total_orders: allOrders.length,
        low_stock_variants: lowStockVariants,
        recent_orders: allOrders.slice(0, 8),
      },
    });
  } catch (err: any) {
    console.error('Admin overview error:', err);
    return res.status(500).json({ success: false, message: err.message });
  }
}

export async function listAdminPayments(_req: Request, res: Response) {
  try {
    const { data, error } = await supabaseAdmin
      .from('orders')
      .select(`
        id,
        tran_id,
        customer_name,
        customer_phone,
        delivery_zone,
        shipping_fee,
        total_amount,
        payment_status,
        order_status,
        created_at
      `)
      .order('created_at', { ascending: false });

    if (error) throw new Error(error.message);

    return res.json({
      success: true,
      data: {
        transactions: data || [],
        shipping_fees: paywayConfig.shippingFees,
      },
    });
  } catch (err: any) {
    console.error('List admin payments error:', err);
    return res.status(500).json({ success: false, message: err.message });
  }
}

export async function recheckAdminPayment(req: Request, res: Response) {
  try {
    const tranId = String(req.params.tranId || '');
    if (!tranId) {
      return res.status(400).json({ success: false, message: 'tranId is required' });
    }

    const result = await syncPayWayPayment(tranId);
    return res.json({ success: true, data: result });
  } catch (err: any) {
    console.error('Re-check payment error:', err);
    const statusCode = err instanceof PaymentSyncError ? err.statusCode : 500;
    return res.status(statusCode).json({ success: false, message: err.message });
  }
}

export async function addProductVariant(req: Request, res: Response) {
  try {
    const { productId } = req.params;
    const { size, color, sku, stock_quantity = 0, color_hex, image_url } = req.body;

    if (!productId || !size || !color) {
      return res.status(400).json({
        success: false,
        message: 'productId, size, and color are required',
      });
    }

    const { data: product, error: productError } = await supabaseAdmin
      .from('products')
      .select('id, name, variants:product_variants(image_url)')
      .eq('id', productId)
      .single();

    if (productError || !product) {
      return res.status(404).json({ success: false, message: 'Product not found' });
    }

    let normalizedSize: string;
    try {
      normalizedSize = normalizeSize(size);
    } catch (validationError: any) {
      return res.status(400).json({ success: false, message: validationError.message });
    }

    const normalizedColor = String(color).trim();
    const productName = String(product.name || 'KHMER PACE');
    const existingVariant: any = Array.isArray(product.variants) ? product.variants[0] : null;
    const resolvedImage =
      String(image_url || '').trim() ||
      existingVariant?.image_url ||
      placeholderImageUrl(productName);
    const resolvedSku =
      String(sku || '').trim() ||
      `${normalizedSize.replace('/', '')}-${normalizedColor.slice(0, 3).toUpperCase()}-${Date.now()
        .toString()
        .slice(-5)}`;

    const { data: variant, error } = await supabaseAdmin
      .from('product_variants')
      .insert({
        product_id: productId,
        size: normalizedSize,
        color: normalizedColor,
        color_hex: resolveColorHex(normalizedColor, color_hex),
        sku: resolvedSku,
        stock_quantity: Math.max(0, Math.floor(Number(stock_quantity) || 0)),
        image_url: resolvedImage,
      })
      .select('*')
      .single();

    if (error || !variant) {
      throw new Error(error?.message || 'Failed to add product variant');
    }

    return res.status(201).json({ success: true, data: variant });
  } catch (err: any) {
    console.error('Add variant error:', err);
    return res.status(500).json({ success: false, message: err.message });
  }
}

export async function listAdminOrders(req: Request, res: Response) {
  try {
    const { status, zone } = req.query;

    let query = supabaseAdmin
      .from('orders')
      .select(`
        id,
        tran_id,
        customer_name,
        customer_phone,
        delivery_zone,
        shipping_address,
        shipping_fee,
        total_amount,
        payment_status,
        order_status,
        created_at,
        order_items (
          id,
          product_name_snapshot,
          variant_snapshot,
          quantity,
          unit_price
        )
      `)
      .order('created_at', { ascending: false });

    if (status && status !== 'ALL') {
      query = query.eq('order_status', String(status));
    }
    if (zone && zone !== 'ALL') {
      query = query.eq('delivery_zone', String(zone));
    }

    const { data, error } = await query;
    if (error) throw new Error(error.message);

    return res.json({ success: true, data: data || [] });
  } catch (err: any) {
    console.error('List admin orders error:', err);
    return res.status(500).json({ success: false, message: err.message });
  }
}

export async function updateOrderFulfillmentStatus(req: Request, res: Response) {
  try {
    const { id } = req.params;
    const { order_status } = req.body;

    const allowedStatuses = ['PROCESSING', 'PACKED', 'SHIPPED', 'DELIVERED', 'CANCELLED'];

    if (!allowedStatuses.includes(order_status)) {
      return res.status(400).json({
        success: false,
        message: `Invalid order_status. Allowed: ${allowedStatuses.join(', ')}`,
      });
    }

    const { data, error } = await supabaseAdmin
      .from('orders')
      .update({ order_status })
      .eq('id', id)
      .select('*')
      .single();

    if (error || !data) {
      throw new Error(error?.message || 'Failed to update order status');
    }

    return res.json({ success: true, data });
  } catch (err: any) {
    console.error('Update order status error:', err);
    return res.status(500).json({ success: false, message: err.message });
  }
}