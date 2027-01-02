import { Request, Response } from 'express';
import { supabaseAdmin } from '../config/supabase';
import { bakongConfig } from '../config/bakong';
import {
  getStoreSettings,
  invalidateStoreSettingsCache,
  isMissingStoreSettingsTableError,
} from '../services/storeSettings';
import { sendAdminTelegramTestAlert } from '../services/telegramNotifications';
import { PaymentSyncError, syncBakongPayment } from '../services/paymentSync';
import {
  getPaymentReconciliationStatus,
  reconcilePendingPayments,
} from '../services/paymentReconciliation';
import { getTelegramBotHealth } from '../services/telegramHealth';
import { queueOrderStatusNotification } from '../services/telegramNotifications';
import { getBakongQuotaStatus } from '../services/bakongQuota';
import {
  approveOrderPayment,
  isMissingPaymentReviewSchemaError,
  PaymentReviewError,
  paymentReviewSchemaMessage,
} from '../services/paymentReview';
import { AuthenticatedRequest, normalizeRole } from '../middleware/authMiddleware';
import {
  getReceiptEmailFromMetadata,
  getSafeAuthEmail,
  getTelegramIdentityFromUser,
  getTelegramUsernameFromUser,
  isTelegramUser,
  normalizeReceiptEmail,
} from '../services/userIdentity';

const ALLOWED_SIZES = [
  'XS',
  'S',
  'M',
  'L',
  'XL',
  'S/M',
  'L/XL',
  'OS',
  'EU 38',
  'EU 39',
  'EU 40',
  'EU 41',
  'EU 42',
  'EU 43',
  'EU 44',
  'EU 45',
  'EU 46',
];
const APPAREL_CATEGORIES = [
  'Short Sleeves T-Shirt',
  'Shorts',
  'Sports Bra',
  'Tank Top',
  'Boxer Shorts',
  'Long-Sleeved T-Shirt',
  'Trousers',
  'Windbreaker',
  'Running Tights',
  'Full Briefs',
  'running mid tight',
  'Running Apparel',
  'Running Shorts',
  'Tops',
  'T-Shirts',
  'Tights',
];
const FOOTWEAR_CATEGORIES = [
  'Trainers',
  'Socks',
  'Compression Socks',
  'Daily trainers',
  'Tempo / speed shoes',
  'Race-day carbon-plated shoes',
  'Trail runners',
  'Recovery slides',
];
const ACCESSORY_CATEGORIES = [
  'Smartphone Armband',
  'Smartphone Belt',
  'Hydration Vest',
  'Watch',
  'Backpack',
  'Cap',
  'Headband',
  'Massage Roller',
  'Hand Massager',
  'Sunglasses',
  'Massage Ball',
  'Visor',
  'Flask',
  'Accessories & Belts',
  'Hydration & Packs',
  'Hats',
  'Bags',
  'Running Belts',
  'Armbands',
  'Running Packs',
];
const SUPPORT_CATEGORIES = [
  'Knee Support',
  'Ankle Brace Support',
  'Kinesiology Tape',
  'Support Strip',
  'Thigh Brace Support',
  'Calf Support',
];
const ALLOWED_AUDIENCES = ['Unisex', 'Men', 'Women', 'Accessories'];
const ALLOWED_DEPARTMENTS = ['APPAREL', 'FOOTWEAR', 'ACCESSORIES', 'SUPPORT'];

function inferDepartmentFromCategory(category: string): string | null {
  const key = category.trim().toLowerCase();
  const groups: Array<{ department: string; categories: string[] }> = [
    { department: 'APPAREL', categories: APPAREL_CATEGORIES },
    { department: 'FOOTWEAR', categories: FOOTWEAR_CATEGORIES },
    { department: 'ACCESSORIES', categories: ACCESSORY_CATEGORIES },
    { department: 'SUPPORT', categories: SUPPORT_CATEGORIES },
  ];
  const match = groups.find((group) =>
    group.categories.some((value) => value.toLowerCase() === key)
  );
  return match ? match.department : null;
}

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
  const value = String(raw ?? 'M')
    .trim()
    .replace(/\s+/g, ' ')
    .toUpperCase();
  if (/^(OS|ONE SIZE|ONE-SIZE)$/.test(value)) return 'OS';
  if (!ALLOWED_SIZES.includes(value)) {
    throw new Error(`Invalid size "${raw}". Allowed sizes: ${ALLOWED_SIZES.join(', ')}`);
  }
  return value;
}

function trimOrNull(value: unknown): string | null {
  if (value === undefined || value === null) return null;
  const text = String(value).trim();
  return text || null;
}

function parseOptionalNonNegative(value: unknown, label: string): number | null {
  if (value === undefined || value === null || String(value).trim() === '') return null;
  const amount = Number(value);
  if (!Number.isFinite(amount) || amount < 0) {
    throw new Error(`${label} must be a valid non-negative number`);
  }
  return Number(amount.toFixed(2));
}

function slugifyValue(value: unknown): string {
  return String(value ?? '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 255);
}

interface NormalizedColorImage {
  color: string;
  hex: string;
  image_url: string;
}

function sanitizeDetailImages(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const result: string[] = [];
  for (const entry of raw) {
    const url = typeof entry === 'string' ? entry.trim() : '';
    if (!url || seen.has(url)) continue;
    seen.add(url);
    result.push(url);
    if (result.length >= 20) break;
  }
  return result;
}

function sanitizeColorImages(raw: unknown): NormalizedColorImage[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const result: NormalizedColorImage[] = [];
  for (const entry of raw) {
    if (!entry || typeof entry !== 'object') continue;
    const item = entry as Record<string, unknown>;
    const color = String(item.color ?? '').trim();
    const imageUrl = String(item.image_url ?? '').trim();
    if (!color || !imageUrl) continue;
    const key = color.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    result.push({
      color,
      hex: resolveColorHex(color, item.hex),
      image_url: imageUrl,
    });
  }
  return result;
}

function findColorImage(
  colorImages: NormalizedColorImage[],
  color: string
): string | null {
  const key = color.trim().toLowerCase();
  if (!key) return null;
  return colorImages.find((item) => item.color.toLowerCase() === key)?.image_url || null;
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
      name_km,
      slug,
      category,
      department,
      audience,
      description,
      description_km,
      base_price,
      compare_at_price,
      image_url,
      color_images,
      detail_images,
      material_tech,
      fit_note,
      capacity_weight,
      fabric_details,
      size_guide_json,
      is_active = true,
      is_featured = false,
      is_best_seller = false,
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

    let compareAtPrice: number | null;
    try {
      compareAtPrice = parseOptionalNonNegative(compare_at_price, 'compare_at_price');
    } catch (validationError: any) {
      return res.status(400).json({ success: false, message: validationError.message });
    }

    const normalizedCategory = String(category).trim();
    const rawDepartment = String(department || '').trim().toUpperCase();
    const resolvedDepartment = ALLOWED_DEPARTMENTS.includes(rawDepartment)
      ? rawDepartment
      : inferDepartmentFromCategory(normalizedCategory) || 'APPAREL';

    const resolvedAudience = ALLOWED_AUDIENCES.includes(String(audience))
      ? String(audience)
      : resolvedDepartment === 'ACCESSORIES'
        ? 'Accessories'
        : 'Unisex';

    const productName = String(name).trim();
    const normalizedColorImages = sanitizeColorImages(color_images);
    const normalizedDetailImages = sanitizeDetailImages(detail_images);
    const productSlug = slugifyValue(slug) || slugifyValue(productName) || null;
    const fallbackImage =
      trimOrNull(image_url) ||
      normalizedColorImages[0]?.image_url ||
      placeholderImageUrl(productName);
    const skuPrefix =
      (productSlug || slugifyValue(productName) || 'product').slice(0, 60) || 'product';

    const { data: product, error: productError } = await supabaseAdmin
      .from('products')
      .insert({
        name: productName,
        name_km: trimOrNull(name_km),
        slug: productSlug,
        description: description?.trim() || '',
        description_km: trimOrNull(description_km),
        category: normalizedCategory,
        department: resolvedDepartment,
        audience: resolvedAudience,
        base_price: price,
        compare_at_price: compareAtPrice,
        image_url: fallbackImage,
        color_images: normalizedColorImages,
        detail_images: normalizedDetailImages,
        material_tech: trimOrNull(material_tech),
        fit_note: trimOrNull(fit_note),
        capacity_weight: trimOrNull(capacity_weight),
        fabric_details: trimOrNull(fabric_details),
        size_guide_json:
          size_guide_json && typeof size_guide_json === 'object' ? size_guide_json : {},
        is_active: Boolean(is_active),
        is_featured: Boolean(is_featured),
        is_best_seller: Boolean(is_best_seller),
      })
      .select('*')
      .single();

    if (productError || !product) {
      throw new Error(productError?.message || 'Failed to create product');
    }

    // Variants are added through POST /admin/products/:productId/variants by
    // the create form. When variants are supplied inline, keep supporting them.
    const rawVariants: any[] = Array.isArray(variants) ? variants : [];
    if (rawVariants.length === 0) {
      return res.status(201).json({
        success: true,
        data: {
          ...product,
          variants: [],
        },
      });
    }

    const seen = new Set<string>();
    const seenSkus = new Set<string>();
    let variantRows: Array<Record<string, unknown>>;
    try {
      variantRows = rawVariants.map((v: any) => {
        const size = normalizeSize(v.size);
        const color = String(v.color || 'Black').trim() || 'Black';
        const key = `${size}::${color.toLowerCase()}`;
        if (seen.has(key)) {
          throw new Error(`Duplicate variant for size ${size} and color ${color}`);
        }
        seen.add(key);

        const colorPart = slugifyValue(color) || 'color';
        const sizePart = slugifyValue(size) || 'size';
        const generatedSku =
          String(v.sku || '').trim() ||
          `${skuPrefix}-${colorPart}-${sizePart}`.toUpperCase().slice(0, 100);
        if (seenSkus.has(generatedSku.toLowerCase())) {
          throw new Error(`Duplicate SKU "${generatedSku}"`);
        }
        seenSkus.add(generatedSku.toLowerCase());

        const stock = Number(v.stock_quantity ?? 0);
        return {
          product_id: product.id,
          size,
          color,
          color_hex: resolveColorHex(color, v.color_hex),
          sku: generatedSku,
          stock_quantity: Number.isFinite(stock) ? Math.max(0, Math.floor(stock)) : 0,
          price_override: parseOptionalNonNegative(v.price_override, 'price_override'),
          image_url:
            trimOrNull(v.image_url) || findColorImage(normalizedColorImages, color) || fallbackImage,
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

export async function updateAdminProduct(req: Request, res: Response) {
  try {
    const { productId } = req.params;
    if (!productId) {
      return res.status(400).json({ success: false, message: 'productId is required' });
    }

    const { data: existing, error: existingError } = await supabaseAdmin
      .from('products')
      .select('*')
      .eq('id', productId)
      .maybeSingle();

    if (existingError) throw new Error(existingError.message);
    if (!existing) {
      return res.status(404).json({ success: false, message: 'Product not found' });
    }

    const body = req.body || {};
    const updates: Record<string, unknown> = {};

    if (body.name !== undefined) {
      const productName = String(body.name).trim();
      if (!productName) {
        return res.status(400).json({ success: false, message: 'Product name is required' });
      }
      updates.name = productName;
    }

    if (body.name_km !== undefined) {
      updates.name_km = trimOrNull(body.name_km);
    }

    if (body.slug !== undefined) {
      updates.slug = slugifyValue(body.slug) || null;
    }

    if (body.compare_at_price !== undefined) {
      try {
        updates.compare_at_price = parseOptionalNonNegative(
          body.compare_at_price,
          'compare_at_price'
        );
      } catch (validationError: any) {
        return res.status(400).json({ success: false, message: validationError.message });
      }
    }

    if (body.color_images !== undefined) {
      updates.color_images = sanitizeColorImages(body.color_images);
    }

    if (body.detail_images !== undefined) {
      updates.detail_images = sanitizeDetailImages(body.detail_images);
    }

    if (body.material_tech !== undefined) {
      updates.material_tech = trimOrNull(body.material_tech);
    }
    if (body.fit_note !== undefined) {
      updates.fit_note = trimOrNull(body.fit_note);
    }
    if (body.capacity_weight !== undefined) {
      updates.capacity_weight = trimOrNull(body.capacity_weight);
    }
    if (body.is_featured !== undefined) {
      updates.is_featured = Boolean(body.is_featured);
    }
    if (body.is_best_seller !== undefined) {
      updates.is_best_seller = Boolean(body.is_best_seller);
    }

    if (body.category !== undefined) {
      const category = String(body.category).trim();
      if (!category) {
        return res.status(400).json({ success: false, message: 'Category is required' });
      }
      updates.category = category;
    }

    if (body.department !== undefined) {
      const department = String(body.department).trim().toUpperCase();
      if (!ALLOWED_DEPARTMENTS.includes(department)) {
        return res.status(400).json({
          success: false,
          message: `department must be one of: ${ALLOWED_DEPARTMENTS.join(', ')}`,
        });
      }
      updates.department = department;
    } else if (body.category !== undefined) {
      const inferred = inferDepartmentFromCategory(String(body.category).trim());
      if (inferred) {
        updates.department = inferred;
      } else {
        const existingDepartment = String(existing.department || '').trim().toUpperCase();
        if (existingDepartment !== 'FOOTWEAR' && existingDepartment !== 'SUPPORT') {
          updates.department = 'APPAREL';
        }
      }
    }

    if (body.audience !== undefined) {
      const audience = String(body.audience).trim();
      if (!ALLOWED_AUDIENCES.includes(audience)) {
        return res.status(400).json({
          success: false,
          message: `audience must be one of: ${ALLOWED_AUDIENCES.join(', ')}`,
        });
      }
      updates.audience = audience;
    }

    if (body.base_price !== undefined) {
      const price = Number(body.base_price);
      if (!Number.isFinite(price) || price < 0) {
        return res.status(400).json({
          success: false,
          message: 'base_price must be a valid non-negative number',
        });
      }
      updates.base_price = price;
    }

    if (body.description !== undefined) {
      updates.description = body.description === null ? '' : String(body.description).trim();
    }
    if (body.description_km !== undefined) {
      const descriptionKm =
        body.description_km === null ? '' : String(body.description_km).trim();
      updates.description_km = descriptionKm || null;
    }
    if (body.fabric_details !== undefined) {
      const fabricDetails =
        body.fabric_details === null ? '' : String(body.fabric_details).trim();
      updates.fabric_details = fabricDetails || null;
    }
    if (body.is_active !== undefined) {
      updates.is_active = Boolean(body.is_active);
    }
    if (Object.prototype.hasOwnProperty.call(body, 'image_url')) {
      const rawImage = typeof body.image_url === 'string' ? body.image_url.trim() : '';
      const colorImagesForFallback =
        updates.color_images !== undefined
          ? (updates.color_images as NormalizedColorImage[])
          : sanitizeColorImages(existing.color_images);
      updates.image_url =
        rawImage ||
        colorImagesForFallback[0]?.image_url ||
        trimOrNull(existing.image_url) ||
        placeholderImageUrl(String(updates.name ?? existing.name));
    }

    let product = existing;
    if (Object.keys(updates).length > 0) {
      const { data, error } = await supabaseAdmin
        .from('products')
        .update(updates)
        .eq('id', productId)
        .select('*')
        .single();

      if (error || !data) {
        if (error?.code === 'PGRST116') {
          return res.status(404).json({ success: false, message: 'Product not found' });
        }
        throw new Error(error?.message || 'Failed to update product');
      }
      product = data;
    }

    // Only sync a single image across all variants when explicitly requested.
    // Otherwise, individual colorway images are preserved per variant.
    if (body.sync_variant_images === true && updates.image_url) {
      const { error: variantImageError } = await supabaseAdmin
        .from('product_variants')
        .update({ image_url: String(updates.image_url) })
        .eq('product_id', productId);
      if (variantImageError) throw new Error(variantImageError.message);
    }

    const { data: variants, error: variantsError } = await supabaseAdmin
      .from('product_variants')
      .select('*')
      .eq('product_id', productId);

    if (variantsError) throw new Error(variantsError.message);

    return res.json({
      success: true,
      data: {
        ...product,
        variants: variants || [],
      },
    });
  } catch (err: any) {
    console.error('Update product error:', err);
    return res.status(500).json({ success: false, message: err.message });
  }
}

export async function deleteAdminProduct(req: Request, res: Response) {
  try {
    const { productId } = req.params;
    if (!productId) {
      return res.status(400).json({ success: false, message: 'productId is required' });
    }

    const { data: existing, error: existingError } = await supabaseAdmin
      .from('products')
      .select('id, name')
      .eq('id', productId)
      .maybeSingle();

    if (existingError) throw new Error(existingError.message);
    if (!existing) {
      return res.status(404).json({ success: false, message: 'Product not found' });
    }

    // Order history references variants with ON DELETE RESTRICT, so block deletion
    // when any of this product's variants appear in existing orders.
    const { data: variants, error: variantsError } = await supabaseAdmin
      .from('product_variants')
      .select('id')
      .eq('product_id', productId);

    if (variantsError) throw new Error(variantsError.message);

    const variantIds = (variants || []).map((v: any) => v.id).filter(Boolean);
    if (variantIds.length > 0) {
      const { count, error: refError } = await supabaseAdmin
        .from('order_items')
        .select('id', { count: 'exact', head: true })
        .in('variant_id', variantIds);

      if (refError) throw new Error(refError.message);
      if ((count ?? 0) > 0) {
        return res.status(409).json({
          success: false,
          message:
            'Cannot delete this product because it appears in existing orders. Mark it inactive instead.',
        });
      }
    }

    const { data: deleted, error: deleteError } = await supabaseAdmin
      .from('products')
      .delete()
      .eq('id', productId)
      .select('id')
      .maybeSingle();

    if (deleteError) {
      if (deleteError.code === '23503') {
        return res.status(409).json({
          success: false,
          message:
            'Cannot delete this product because it is referenced by existing records. Mark it inactive instead.',
        });
      }
      throw new Error(deleteError.message);
    }
    if (!deleted) {
      return res.status(404).json({ success: false, message: 'Product not found' });
    }

    return res.json({ success: true, data: { id: deleted.id } });
  } catch (err: any) {
    console.error('Delete product error:', err);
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

const AWAITING_PAYMENT_STATUSES = new Set([
  'PENDING',
  'PENDING_VERIFICATION',
  'SUBMITTED_FOR_REVIEW',
  'NEEDS_PROOF',
]);
const STUCK_PAYMENT_AGE_MS = 30 * 60_000;
const roundMoney = (value: number) => Number(value.toFixed(2));

export async function getAdminOverview(_req: Request, res: Response) {
  try {
    const { data: orders, error: ordersError } = await supabaseAdmin
      .from('orders')
      .select(`
        id,
        tran_id,
        user_id,
        customer_name,
        customer_phone,
        shipping_address,
        shipping_lat,
        shipping_lng,
        map_url,
        shipping_fee,
        total_amount,
        payment_status,
        payment_provider,
        payment_reference,
        payment_submitted_at,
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

    const allOrders: any[] = orders || [];
    const paidOrders = allOrders.filter((o) => o.payment_status === 'PAID');
    const totalRevenue = paidOrders.reduce(
      (sum: number, order: any) => sum + Number(order.total_amount || 0),
      0
    );

    const cambodiaDateKey = (value: string | Date) => {
      const date = new Date(value);
      if (Number.isNaN(date.getTime())) return '';
      const parts = new Intl.DateTimeFormat('en-CA', {
        timeZone: 'Asia/Phnom_Penh',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
      }).formatToParts(date);
      const get = (type: string) => parts.find((p) => p.type === type)?.value || '';
      return `${get('year')}-${get('month')}-${get('day')}`;
    };
    const shiftDateKey = (key: string, deltaDays: number) => {
      const date = new Date(`${key}T00:00:00Z`);
      date.setUTCDate(date.getUTCDate() + deltaDays);
      return date.toISOString().slice(0, 10);
    };

    const todayKey = cambodiaDateKey(new Date());
    const last30Keys: string[] = [];
    for (let offset = 29; offset >= 0; offset -= 1) {
      last30Keys.push(shiftDateKey(todayKey, -offset));
    }
    const last30StartKey = last30Keys[0];
    const last7StartKey = shiftDateKey(todayKey, -6);

    const orderKey = (order: any) => cambodiaDateKey(order.created_at);
    const summarizePeriod = (ordersInPeriod: any[]) => {
      const paid = ordersInPeriod.filter((o) => o.payment_status === 'PAID');
      const revenue = paid.reduce(
        (sum: number, order: any) => sum + Number(order.total_amount || 0),
        0
      );
      return {
        revenue: roundMoney(revenue),
        paid_orders: paid.length,
        orders: ordersInPeriod.length,
        aov: paid.length > 0 ? roundMoney(revenue / paid.length) : 0,
      };
    };

    const todayOrders = allOrders.filter((o) => orderKey(o) === todayKey);
    const last7Orders = allOrders.filter((o) => {
      const key = orderKey(o);
      return key && key >= last7StartKey && key <= todayKey;
    });
    const last30Orders = allOrders.filter((o) => {
      const key = orderKey(o);
      return key && key >= last30StartKey && key <= todayKey;
    });

    const allOrderDateKeys = allOrders
      .map(orderKey)
      .filter(Boolean)
      .sort();
    const firstOrderKey = allOrderDateKeys[0] || todayKey;
    const allTimeKeys: string[] = [];
    let cursorKey = firstOrderKey <= todayKey ? firstOrderKey : todayKey;
    while (cursorKey <= todayKey && allTimeKeys.length < 10000) {
      allTimeKeys.push(cursorKey);
      cursorKey = shiftDateKey(cursorKey, 1);
    }

    const buildDailySeries = (keys: string[]) => {
      const dailyMap = new Map<
        string,
        { date: string; revenue: number; paid_orders: number; orders: number }
      >(
        keys.map((key) => [
          key,
          { date: key, revenue: 0, paid_orders: 0, orders: 0 },
        ])
      );
      for (const order of allOrders) {
        const bucket = dailyMap.get(orderKey(order));
        if (!bucket) continue;
        bucket.orders += 1;
        if (order.payment_status === 'PAID') {
          bucket.paid_orders += 1;
          bucket.revenue += Number(order.total_amount || 0);
        }
      }
      return keys.map((key) => {
        const bucket = dailyMap.get(key)!;
        return { ...bucket, revenue: roundMoney(bucket.revenue) };
      });
    };

    const dailyRevenue = buildDailySeries(last30Keys);
    const allTimeDailyRevenue = buildDailySeries(allTimeKeys);

    const paidUnfulfilled = paidOrders.filter(
      (o) => o.order_status !== 'DELIVERED' && o.order_status !== 'CANCELLED'
    );

    const nowMs = Date.now();
    const awaitingPayments = allOrders.filter(
      (o) =>
        AWAITING_PAYMENT_STATUSES.has(String(o.payment_status || '')) &&
        o.order_status !== 'CANCELLED'
    );
    const stuckPayments = awaitingPayments.filter((o) => {
      if (o.payment_status !== 'PENDING') return true;
      const createdMs = new Date(o.created_at).getTime();
      return Number.isFinite(createdMs) && nowMs - createdMs >= STUCK_PAYMENT_AGE_MS;
    });

    const productTotals = new Map<
      string,
      { name: string; units_sold: number; revenue: number }
    >();
    for (const order of paidOrders) {
      for (const item of order.order_items || []) {
        const name = String(item.product_name_snapshot || 'Unknown product');
        const quantity = Number(item.quantity || 0);
        const revenue = quantity * Number(item.unit_price || 0);
        const current = productTotals.get(name) || {
          name,
          units_sold: 0,
          revenue: 0,
        };
        current.units_sold += quantity;
        current.revenue += revenue;
        productTotals.set(name, current);
      }
    }
    const topProducts = Array.from(productTotals.values())
      .sort(
        (a, b) =>
          b.units_sold - a.units_sold || b.revenue - a.revenue
      )
      .slice(0, 5)
      .map((item) => ({ ...item, revenue: roundMoney(item.revenue) }));

    const buyerOrderCounts = new Map<string, number>();
    for (const order of allOrders) {
      if (order.order_status === 'CANCELLED') continue;
      const buyerKey =
        order.user_id ||
        String(order.customer_phone || '').trim() ||
        String(order.customer_name || '').trim().toLowerCase();
      if (!buyerKey) continue;
      buyerOrderCounts.set(buyerKey, (buyerOrderCounts.get(buyerKey) || 0) + 1);
    }
    const returningBuyers = Array.from(buyerOrderCounts.values()).filter(
      (count) => count > 1
    ).length;

    let activeUsers = 0;
    let newCustomers7d = 0;
    let newCustomers30d = 0;
    let telegramUsers = 0;
    const userDirectory = new Map<string, AdminOrderUserInfo>();
    try {
      const perPage = 1000;
      let page = 1;
      let hasMore = true;
      const cutoff30d = nowMs - 30 * 24 * 60 * 60 * 1000;
      const cutoff7d = nowMs - 7 * 24 * 60 * 60 * 1000;
      while (hasMore) {
        const { data: usersPage, error: usersError } =
          await supabaseAdmin.auth.admin.listUsers({ page, perPage });
        if (usersError) throw new Error(usersError.message);
        const users = usersPage?.users || [];
        for (const user of users) {
          if (normalizeRole(user.app_metadata?.role) !== 'customer') continue;
          const isActive =
            !user.banned_until ||
            new Date(user.banned_until).getTime() <= nowMs;
          if (!isActive) continue;
          activeUsers += 1;

          if (isTelegramUser(user)) telegramUsers += 1;

          const createdMs = user.created_at
            ? new Date(user.created_at).getTime()
            : NaN;
          if (Number.isFinite(createdMs)) {
            if (createdMs >= cutoff30d) newCustomers30d += 1;
            if (createdMs >= cutoff7d) newCustomers7d += 1;
          }

          userDirectory.set(user.id, buildUserIdentityInfo(user));
        }
        hasMore = users.length === perPage;
        page += 1;
      }
    } catch (usersErr) {
      console.error('Admin overview users error:', usersErr);
    }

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

    const enrichOrder = (order: any) => {
      const info = order.user_id ? userDirectory.get(order.user_id) : undefined;
      return {
        ...order,
        telegram_username: info?.telegram_username ?? null,
        telegram_identity: info?.telegram_identity ?? null,
        is_telegram_user: info?.is_telegram_user ?? false,
        customer_email:
          normalizeReceiptEmail(order.customer_email) ||
          info?.receipt_email ||
          null,
      };
    };

    const reconciliation = getPaymentReconciliationStatus();
    const telegram = await getTelegramBotHealth();
    const paymentConfigured = Boolean(
      bakongConfig.accountId && bakongConfig.accessToken
    );
    const paymentStatus =
      !reconciliation.enabled
        ? 'disabled'
        : !paymentConfigured ||
            reconciliation.paused ||
            (reconciliation.lastSummary?.gatewayErrors || 0) > 0
          ? 'degraded'
          : 'operational';
    const overallHealth =
      paymentStatus === 'operational' && telegram.status === 'operational'
        ? 'operational'
        : 'degraded';

    const periods = {
      today: summarizePeriod(todayOrders),
      last_7_days: summarizePeriod(last7Orders),
      last_30_days: summarizePeriod(last30Orders),
      all_time: summarizePeriod(allOrders),
    };

    return res.json({
      success: true,
      data: {
        // Backwards-compatible summary fields
        total_revenue: roundMoney(totalRevenue),
        paid_orders: paidOrders.length,
        low_stock_count: lowStockVariants.length,
        total_orders: allOrders.length,
        orders_today: todayOrders.length,
        active_users: activeUsers,
        low_stock_variants: lowStockVariants,
        recent_orders: allOrders.slice(0, 8).map(enrichOrder),

        // Dashboard metrics
        periods,
        aov: periods.last_30_days.aov,
        pending_verification_count: awaitingPayments.length,
        customers: {
          active_customers: activeUsers,
          new_customers_7d: newCustomers7d,
          new_customers_30d: newCustomers30d,
          returning_buyers: returningBuyers,
          telegram_users: telegramUsers,
        },
        action_queue: {
          paid_unfulfilled_count: paidUnfulfilled.length,
          paid_unfulfilled: paidUnfulfilled.slice(0, 6).map(enrichOrder),
          stuck_payments_count: stuckPayments.length,
          stuck_payments: stuckPayments.slice(0, 6).map(enrichOrder),
        },
        daily_revenue: dailyRevenue,
        all_time_daily_revenue: allTimeDailyRevenue,
        top_products: topProducts,
        system_health: {
          api: { status: 'operational', host: 'api.glit.store' },
          payment: {
            status: paymentStatus,
            webhook_path: '/api/webhooks/bakong',
            reconciliation_enabled: reconciliation.enabled,
            reconciliation_running: reconciliation.running,
            paused: reconciliation.paused,
            cooldown_until: reconciliation.quota.cooldownUntil,
            quota_used: reconciliation.quota.used,
            quota_limit: reconciliation.quota.limit,
            last_run_at: reconciliation.lastRunAt,
            last_error: reconciliation.lastError,
          },
          telegram: {
            status: telegram.status,
            configured: telegram.configured,
            username: telegram.username,
          },
          overall: overallHealth,
        },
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
        shipping_lat,
        shipping_lng,
        map_url,
        shipping_fee,
        total_amount,
        payment_status,
        payment_provider,
        payment_md5,
        order_status,
        created_at
      `)
      .order('created_at', { ascending: false });

    if (error) throw new Error(error.message);

    return res.json({
      success: true,
      data: {
        transactions: data || [],
        shipping_fee: bakongConfig.shippingFee,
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
    const hash = String(req.body?.hash || req.query?.hash || '');
    const md5 = String(req.body?.md5 || req.query?.md5 || '');
    const shortHash = String(req.body?.short_hash || req.body?.shortHash || req.query?.short_hash || '');
    const fromAccountId = String(req.body?.from_account_id || req.body?.bank_id || req.query?.from_account_id || '');
    if (!tranId) {
      return res.status(400).json({ success: false, message: 'tranId is required' });
    }

    const result = await syncBakongPayment(tranId, undefined, hash, md5, shortHash, fromAccountId);
    return res.json({ success: true, data: result });
  } catch (err: any) {
    console.error('Re-check payment error:', err);
    const statusCode = err instanceof PaymentSyncError ? err.statusCode : 500;
    return res.status(statusCode).json({ success: false, message: err.message });
  }
}

export function getAdminBakongQuota(_req: Request, res: Response) {
  return res.json({ success: true, data: getBakongQuotaStatus() });
}

export async function recheckAllPendingPayments(_req: Request, res: Response) {
  try {
    const summary = await reconcilePendingPayments({ limit: 50, bypassCooldown: true });
    return res.json({ success: true, data: summary });
  } catch (err: any) {
    console.error('Recheck all pending payments error:', err);
    return res.status(500).json({ success: false, message: err?.message || 'Failed to reconcile pending payments' });
  }
}

/**
 * Admin Approve Payment:
 * - sets payment_status = 'PAID'
 * - sets fulfillment order_status = 'PROCESSING'
 * - atomically deducts/locks stock once (idempotent if retried)
 */
export async function approveAdminPayment(req: Request, res: Response) {
  try {
    const tranId = String(req.params.tranId || '').trim();
    const note = String(req.body?.note || '').trim().slice(0, 500);
    if (!tranId) {
      return res.status(400).json({ success: false, message: 'tranId is required' });
    }

    const { data: order, error: fetchError } = await supabaseAdmin
      .from('orders')
      .select('id, tran_id, payment_status, order_status')
      .eq('tran_id', tranId)
      .maybeSingle();

    if (fetchError || !order) {
      return res.status(404).json({ success: false, message: 'Order not found' });
    }

    if (order.payment_status === 'PAID') {
      return res.json({
        success: true,
        data: {
          tran_id: order.tran_id,
          payment_status: 'PAID',
          order_status: order.order_status || 'PROCESSING',
          is_paid: true,
          already_paid: true,
          message: 'Order already marked PAID',
        },
      });
    }

    if (order.order_status === 'CANCELLED' || order.payment_status === 'FAILED') {
      return res.status(409).json({
        success: false,
        message: 'Cancelled or failed orders cannot be approved.',
      });
    }

    const confirmedBy = (req as AuthenticatedRequest).user?.id || null;
    const result = await approveOrderPayment({
      orderId: order.id,
      tranId: order.tran_id,
      confirmedBy,
      note: note || 'Funds confirmed in merchant account',
    });

    return res.json({ success: true, data: result });
  } catch (err: any) {
    if (err instanceof PaymentReviewError) {
      return res.status(err.statusCode).json({ success: false, message: err.message });
    }
    console.error('Approve payment error:', err);
    return res
      .status(500)
      .json({ success: false, message: err.message || 'Failed to approve payment' });
  }
}

/**
 * Reject Payment (payment_status = 'FAILED') or Request Resubmit
 * (payment_status = 'NEEDS_PROOF') with a required reason.
 */
export async function rejectAdminPayment(req: Request, res: Response) {
  try {
    const tranId = String(req.params.tranId || '').trim();
    const action = String(req.body?.action || '').trim().toUpperCase();
    const targetStatusRaw = String(req.body?.status || '').trim().toUpperCase();
    const requestResubmit =
      req.body?.request_resubmit === true ||
      action === 'REQUEST_RESUBMIT' ||
      action === 'RESUBMIT' ||
      targetStatusRaw === 'NEEDS_PROOF';
    const targetStatus = requestResubmit ? 'NEEDS_PROOF' : 'FAILED';
    const reason = String(req.body?.reason || req.body?.note || '').trim().slice(0, 500);

    if (!tranId) {
      return res.status(400).json({ success: false, message: 'tranId is required' });
    }
    if (!reason) {
      return res.status(400).json({
        success: false,
        message: 'A reason is required when rejecting payment or requesting resubmission.',
      });
    }

    const { data: order, error: fetchError } = await supabaseAdmin
      .from('orders')
      .select('id, tran_id, payment_status, order_status')
      .eq('tran_id', tranId)
      .maybeSingle();

    if (fetchError || !order) {
      return res.status(404).json({ success: false, message: 'Order not found' });
    }
    if (order.payment_status === 'PAID') {
      return res.status(409).json({
        success: false,
        message: 'Paid orders cannot be rejected. Cancel the order separately if needed.',
      });
    }
    if (order.order_status === 'CANCELLED') {
      return res.status(409).json({
        success: false,
        message: 'Cancelled orders cannot be reviewed.',
      });
    }

    const now = new Date().toISOString();
    const reviewer = (req as AuthenticatedRequest).user?.id || null;
    const { data: updated, error: updateError } = await supabaseAdmin
      .from('orders')
      .update({
        payment_status: targetStatus,
        payment_rejection_reason: reason,
        payment_reviewed_at: now,
        payment_reviewed_by: reviewer,
      })
      .eq('id', order.id)
      .neq('payment_status', 'PAID')
      .select('id, tran_id, payment_status')
      .maybeSingle();

    if (updateError) {
      if (isMissingPaymentReviewSchemaError(updateError)) {
        return res
          .status(500)
          .json({ success: false, message: paymentReviewSchemaMessage(updateError.message) });
      }
      return res.status(500).json({ success: false, message: updateError.message });
    }
    if (!updated) {
      return res.status(409).json({
        success: false,
        message: 'Order payment status changed. Please refresh and try again.',
      });
    }

    return res.json({
      success: true,
      data: {
        tran_id: order.tran_id,
        payment_status: targetStatus,
        reason,
        message:
          targetStatus === 'NEEDS_PROOF'
            ? 'Resubmission requested. The customer can submit new payment proof.'
            : 'Payment rejected.',
      },
    });
  } catch (err: any) {
    console.error('Reject payment error:', err);
    return res
      .status(500)
      .json({ success: false, message: err.message || 'Failed to reject payment' });
  }
}

/**
 * Legacy manual mark-paid endpoint. Delegates to the same idempotent approval
 * path so stock is deducted once and fulfillment moves to PROCESSING.
 */
export async function markAdminPaymentPaid(req: Request, res: Response) {
  if (!req.body?.note) {
    req.body = { ...(req.body || {}), note: 'Manually marked paid (funds confirmed)' };
  }
  return approveAdminPayment(req, res);
}

export async function addProductVariant(req: Request, res: Response) {
  try {
    const { productId } = req.params;
    const { size, color, sku, stock_quantity = 0, color_hex, image_url, price_override } =
      req.body;

    if (!productId || !size || !color) {
      return res.status(400).json({
        success: false,
        message: 'productId, size, and color are required',
      });
    }

    const { data: product, error: productError } = await supabaseAdmin
      .from('products')
      .select('id, name, image_url, color_images, variants:product_variants(image_url)')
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

    let normalizedPriceOverride: number | null;
    try {
      normalizedPriceOverride = parseOptionalNonNegative(price_override, 'price_override');
    } catch (validationError: any) {
      return res.status(400).json({ success: false, message: validationError.message });
    }

    const normalizedColor = String(color).trim();
    const productName = String(product.name || 'Glit');
    const colorImages = sanitizeColorImages(product.color_images);
    const existingVariant: any = Array.isArray(product.variants) ? product.variants[0] : null;
    const resolvedImage =
      trimOrNull(image_url) ||
      findColorImage(colorImages, normalizedColor) ||
      existingVariant?.image_url ||
      trimOrNull(product.image_url) ||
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
        price_override: normalizedPriceOverride,
        image_url: resolvedImage,
      })
      .select('*')
      .single();

    if (error || !variant) {
      if (error?.code === '23505') {
        return res.status(409).json({
          success: false,
          message: /sku/i.test(error.message || '')
            ? `A variant with SKU "${resolvedSku}" already exists.`
            : `A ${normalizedSize} / ${normalizedColor} variant already exists for this product.`,
        });
      }
      throw new Error(error?.message || 'Failed to add product variant');
    }

    return res.status(201).json({ success: true, data: variant });
  } catch (err: any) {
    console.error('Add variant error:', err);
    return res.status(500).json({ success: false, message: err.message });
  }
}

export async function updateProductVariant(req: Request, res: Response) {
  try {
    const { productId, variantId } = req.params;
    if (!productId || !variantId) {
      return res.status(400).json({
        success: false,
        message: 'productId and variantId are required',
      });
    }

    const { data: existing, error: existingError } = await supabaseAdmin
      .from('product_variants')
      .select('*')
      .eq('id', variantId)
      .eq('product_id', productId)
      .maybeSingle();

    if (existingError) throw new Error(existingError.message);
    if (!existing) {
      return res.status(404).json({ success: false, message: 'Variant not found' });
    }

    const body = req.body || {};
    const updates: Record<string, unknown> = {};

    if (body.size !== undefined) {
      try {
        updates.size = normalizeSize(body.size);
      } catch (validationError: any) {
        return res.status(400).json({ success: false, message: validationError.message });
      }
    }

    if (body.color !== undefined) {
      const color = String(body.color).trim();
      if (!color) {
        return res.status(400).json({ success: false, message: 'color is required' });
      }
      updates.color = color;
    }

    if (body.color_hex !== undefined || body.color !== undefined) {
      updates.color_hex = resolveColorHex(
        String(updates.color ?? existing.color),
        body.color_hex ?? existing.color_hex
      );
    }

    if (body.sku !== undefined) {
      const sku = String(body.sku).trim();
      if (!sku) {
        return res.status(400).json({ success: false, message: 'sku is required' });
      }
      updates.sku = sku.slice(0, 100);
    }

    if (body.stock_quantity !== undefined) {
      const stock = Number(body.stock_quantity);
      if (!Number.isFinite(stock) || !Number.isInteger(stock) || stock < 0) {
        return res.status(400).json({
          success: false,
          message: 'stock_quantity must be a non-negative integer',
        });
      }
      updates.stock_quantity = stock;
    }

    if (Object.prototype.hasOwnProperty.call(body, 'price_override')) {
      try {
        updates.price_override = parseOptionalNonNegative(
          body.price_override,
          'price_override'
        );
      } catch (validationError: any) {
        return res.status(400).json({ success: false, message: validationError.message });
      }
    }

    if (Object.prototype.hasOwnProperty.call(body, 'image_url')) {
      const imageUrl = trimOrNull(body.image_url);
      if (imageUrl) {
        updates.image_url = imageUrl;
      }
    }

    if (Object.keys(updates).length === 0) {
      return res.json({ success: true, data: existing });
    }

    const { data: updated, error } = await supabaseAdmin
      .from('product_variants')
      .update(updates)
      .eq('id', variantId)
      .eq('product_id', productId)
      .select('*')
      .single();

    if (error || !updated) {
      if (error?.code === '23505') {
        return res.status(409).json({
          success: false,
          message: /sku/i.test(error.message || '')
            ? `A variant with SKU "${updates.sku ?? existing.sku}" already exists.`
            : `A ${updates.size ?? existing.size} / ${updates.color ?? existing.color} variant already exists for this product.`,
        });
      }
      throw new Error(error?.message || 'Failed to update product variant');
    }

    return res.json({ success: true, data: updated });
  } catch (err: any) {
    console.error('Update variant error:', err);
    return res.status(500).json({ success: false, message: err.message });
  }
}

export async function deleteProductVariant(req: Request, res: Response) {
  try {
    const { productId, variantId } = req.params;
    if (!productId || !variantId) {
      return res.status(400).json({
        success: false,
        message: 'productId and variantId are required',
      });
    }

    const { data: existing, error: existingError } = await supabaseAdmin
      .from('product_variants')
      .select('id, size, color, sku')
      .eq('id', variantId)
      .eq('product_id', productId)
      .maybeSingle();

    if (existingError) throw new Error(existingError.message);
    if (!existing) {
      return res.status(404).json({ success: false, message: 'Variant not found' });
    }

    const { count, error: refError } = await supabaseAdmin
      .from('order_items')
      .select('id', { count: 'exact', head: true })
      .eq('variant_id', variantId);

    if (refError) throw new Error(refError.message);
    if ((count ?? 0) > 0) {
      return res.status(409).json({
        success: false,
        message: `Cannot delete variant ${existing.size} / ${existing.color} (${existing.sku}) because it appears in existing orders. Set its stock to 0 instead.`,
      });
    }

    const { error: deleteError } = await supabaseAdmin
      .from('product_variants')
      .delete()
      .eq('id', variantId)
      .eq('product_id', productId);

    if (deleteError) {
      if (deleteError.code === '23503') {
        return res.status(409).json({
          success: false,
          message: `Cannot delete variant ${existing.size} / ${existing.color} because it is referenced by existing records.`,
        });
      }
      throw new Error(deleteError.message);
    }

    return res.json({ success: true, data: { id: variantId } });
  } catch (err: any) {
    console.error('Delete variant error:', err);
    return res.status(500).json({ success: false, message: err.message });
  }
}

interface AdminOrderUserInfo {
  telegram_username: string | null;
  telegram_identity: string | null;
  is_telegram_user: boolean;
  receipt_email: string | null;
}

function buildUserIdentityInfo(user: any): AdminOrderUserInfo {
  const metadata = user?.user_metadata || {};
  return {
    telegram_username: getTelegramUsernameFromUser(user),
    telegram_identity: getTelegramIdentityFromUser(user),
    is_telegram_user: isTelegramUser(user),
    receipt_email:
      getReceiptEmailFromMetadata(metadata) || getSafeAuthEmail(user) || null,
  };
}

async function loadAdminOrderUserInfoMap(orders: any[]) {
  const userIds = Array.from(
    new Set(
      orders
        .map((order) => String(order?.user_id || '').trim())
        .filter(Boolean)
    )
  );
  const userMap = new Map<string, AdminOrderUserInfo>();
  await Promise.all(
    userIds.map(async (userId) => {
      try {
        const { data, error } = await supabaseAdmin.auth.admin.getUserById(userId);
        if (!error && data?.user) {
          userMap.set(userId, buildUserIdentityInfo(data.user));
        }
      } catch (err) {
        console.warn(`Could not load admin order user ${userId}:`, err);
      }
    })
  );
  return userMap;
}

function enrichAdminOrder(
  order: any,
  userMap: Map<string, AdminOrderUserInfo>
) {
  const info = order?.user_id ? userMap.get(String(order.user_id)) : undefined;
  return {
    ...order,
    customer_email:
      normalizeReceiptEmail(order?.customer_email) || info?.receipt_email || null,
    telegram_username: info?.telegram_username ?? null,
    telegram_identity: info?.telegram_identity ?? null,
    is_telegram_user: info?.is_telegram_user ?? false,
  };
}

function stripOrderColumns(select: string, columns: string[]): string {
  let result = select;
  for (const column of columns) {
    result = result.replace(new RegExp(`\\n\\s*${column},`), '');
  }
  return result;
}

function getAdminOrderSelectCandidates(): string[] {
  const candidates: string[] = [];
  for (const select of [ADMIN_ORDER_SELECT, ADMIN_ORDER_SELECT_BASE]) {
    candidates.push(
      select,
      stripOrderColumns(select, ['customer_email']),
      stripOrderColumns(select, ['courier_name', 'tracking_number']),
      stripOrderColumns(select, ['customer_email', 'courier_name', 'tracking_number'])
    );
  }
  return Array.from(new Set(candidates));
}

function isMissingSelectableOrderSchemaError(error: unknown): boolean {
  if (isMissingPaymentReviewSchemaError(error)) return true;
  const message = String((error as { message?: string } | null)?.message || '');
  return (
    /customer_email|courier_name|tracking_number/i.test(message) &&
    /column .* does not exist|could not find .*column|schema cache/i.test(message)
  );
}

const ADMIN_ORDER_SELECT_BASE = `
  id,
  tran_id,
  user_id,
  customer_name,
  customer_phone,
  customer_email,
  shipping_address,
  shipping_lat,
  shipping_lng,
  map_url,
  courier_name,
  tracking_number,
  shipping_fee,
  total_amount,
  payment_status,
  order_status,
  payment_note,
  created_at,
  order_items (
    id,
    variant_id,
    product_name_snapshot,
    variant_snapshot,
    quantity,
    unit_price,
    variant:product_variants (
      id,
      sku,
      image_url,
      size,
      color,
      stock_quantity
    )
  )
`;

const ADMIN_ORDER_SELECT = `
  id,
  tran_id,
  user_id,
  customer_name,
  customer_phone,
  customer_email,
  shipping_address,
  shipping_lat,
  shipping_lng,
  map_url,
  courier_name,
  tracking_number,
  shipping_fee,
  total_amount,
  currency,
  payment_status,
  payment_provider,
  payment_md5,
  payment_note,
  payment_reference,
  payment_proof_url,
  payment_proof_path,
  payment_payer_name,
  payment_bank_name,
  payment_account_number,
  payment_bank_note,
  payment_submitted_at,
  payment_rejection_reason,
  payment_reviewed_at,
  payment_reviewed_by,
  payment_confirmed_at,
  payment_confirmed_by,
  stock_deducted_at,
  order_status,
  created_at,
  order_items (
    id,
    variant_id,
    product_name_snapshot,
    variant_snapshot,
    quantity,
    unit_price,
    variant:product_variants (
      id,
      sku,
      image_url,
      size,
      color,
      stock_quantity
    )
  )
`;

async function queryAdminOrders(select: string, status?: string) {
  let query = supabaseAdmin
    .from('orders')
    .select(select)
    .order('created_at', { ascending: false });

  if (status && status !== 'ALL') {
    query = query.eq('order_status', status);
  }
  return await query;
}

export async function listAdminOrders(req: Request, res: Response) {
  try {
    const status = req.query.status ? String(req.query.status) : undefined;

    let data: any[] | null = null;
    let error: any = null;
    for (const select of getAdminOrderSelectCandidates()) {
      const result = await queryAdminOrders(select, status);
      data = result.data;
      error = result.error;
      if (!error) break;
      if (!isMissingSelectableOrderSchemaError(error)) break;
      console.warn(
        '[admin/orders] Optional order columns missing; retrying with fewer fields.'
      );
    }
    if (error) throw new Error(error.message);

    const rows = data || [];
    const userMap = await loadAdminOrderUserInfoMap(rows);
    return res.json({
      success: true,
      data: rows.map((order) => enrichAdminOrder(order, userMap)),
    });
  } catch (err: any) {
    console.error('List admin orders error:', err);
    return res.status(500).json({ success: false, message: err.message });
  }
}

export async function getAdminOrderById(req: Request, res: Response) {
  try {
    const { id } = req.params;
    if (!id) {
      return res.status(400).json({ success: false, message: 'Order id is required' });
    }

    // Admin Mini App deep links may carry either the order UUID or tran_id.
    const orderRef = Array.isArray(id) ? String(id[0] || '') : String(id || '');
    if (!orderRef) {
      return res.status(400).json({ success: false, message: 'Order id is required' });
    }
    const isUuid =
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
        orderRef
      );
    let data: any = null;
    let error: any = null;
    for (const select of getAdminOrderSelectCandidates()) {
      let query = supabaseAdmin.from('orders').select(select);
      query = isUuid ? query.eq('id', orderRef) : query.eq('tran_id', orderRef);
      const result = await query.maybeSingle();
      data = result.data;
      error = result.error;
      if (!error) break;
      if (!isMissingSelectableOrderSchemaError(error)) break;
      console.warn(
        '[admin/orders/:id] Optional order columns missing; retrying with fewer fields.'
      );
    }

    if (error) throw new Error(error.message);
    if (!data) {
      return res.status(404).json({ success: false, message: 'Order not found' });
    }

    const userMap = await loadAdminOrderUserInfoMap([data]);
    const enriched = enrichAdminOrder(data, userMap);

    // Load quick customer order history (other orders by same user_id or phone)
    // so support staff immediately spot repeat runners and prior orders.
    const cleanPhone = String(data.customer_phone || '').trim();
    let historyQuery = supabaseAdmin
      .from('orders')
      .select('id, tran_id, total_amount, payment_status, order_status, created_at')
      .neq('id', data.id)
      .order('created_at', { ascending: false })
      .limit(10);

    if (data.user_id && cleanPhone) {
      historyQuery = historyQuery.or(
        `user_id.eq.${data.user_id},customer_phone.eq.${cleanPhone}`
      );
    } else if (data.user_id) {
      historyQuery = historyQuery.eq('user_id', data.user_id);
    } else if (cleanPhone) {
      historyQuery = historyQuery.eq('customer_phone', cleanPhone);
    }

    let customerHistory: any[] = [];
    if (data.user_id || cleanPhone) {
      const { data: historyRows } = await historyQuery;
      customerHistory = historyRows || [];
    }

    return res.json({
      success: true,
      data: {
        ...enriched,
        customer_history: customerHistory,
      },
    });
  } catch (err: any) {
    console.error('Get admin order error:', err);
    return res.status(500).json({ success: false, message: err.message });
  }
}

export async function updateOrderFulfillmentStatus(req: AuthenticatedRequest, res: Response) {
  try {
    const { id } = req.params;
    const { order_status } = req.body;
    const body = req.body || {};
    const hasCourierField = Object.prototype.hasOwnProperty.call(body, 'courier_name');
    const hasTrackingField = Object.prototype.hasOwnProperty.call(
      body,
      'tracking_number'
    );
    const cleanOptionalText = (value: unknown, maxLength: number): string | null => {
      if (typeof value !== 'string') return null;
      const trimmed = value.trim().slice(0, maxLength);
      return trimmed || null;
    };
    const shippingUpdate: Record<string, unknown> = {};
    if (hasCourierField) {
      shippingUpdate.courier_name = cleanOptionalText(body.courier_name, 120);
    }
    if (hasTrackingField) {
      shippingUpdate.tracking_number = cleanOptionalText(body.tracking_number, 120);
    }

    const allowedStatuses = [
      'PENDING_VERIFICATION',
      'PROCESSING',
      'PACKED',
      'SHIPPED',
      'DELIVERED',
      'CANCELLED',
    ];

    if (!allowedStatuses.includes(order_status)) {
      return res.status(400).json({
        success: false,
        message: `Invalid order_status. Allowed: ${allowedStatuses.join(', ')}`,
      });
    }

    if (order_status === 'CANCELLED' && req.user?.role !== 'admin') {
      return res.status(403).json({
        success: false,
        message: 'Only administrators can cancel orders.',
      });
    }

    const { data: existingOrder, error: existingError } = await supabaseAdmin
      .from('orders')
      .select('id, tran_id, user_id, order_status, payment_status')
      .eq('id', id)
      .maybeSingle();

    if (existingError) throw new Error(existingError.message);
    if (!existingOrder) {
      return res.status(404).json({ success: false, message: 'Order not found' });
    }

    const fulfillmentStatuses = new Set(['PROCESSING', 'PACKED', 'SHIPPED', 'DELIVERED']);
    if (
      fulfillmentStatuses.has(order_status) &&
      existingOrder.payment_status !== 'PAID'
    ) {
      return res.status(409).json({
        success: false,
        message: 'Payment must be confirmed (PAID) before moving an order to fulfillment.',
      });
    }

    const sameStatus = existingOrder.order_status === order_status;
    const updatePayload: Record<string, unknown> = {
      ...shippingUpdate,
      ...(sameStatus ? {} : { order_status }),
    };
    const isMissingShippingColumnError = (error: unknown): boolean => {
      const message = String((error as { message?: string } | null)?.message || '');
      return (
        /courier_name|tracking_number/i.test(message) &&
        /column .* does not exist|could not find .*column|schema cache/i.test(message)
      );
    };

    let data: any = null;
    if (Object.keys(updatePayload).length === 0) {
      const { data: current, error: currentError } = await supabaseAdmin
        .from('orders')
        .select('*')
        .eq('id', id)
        .single();
      if (currentError || !current) {
        throw new Error(currentError?.message || 'Failed to load order status');
      }
      data = current;
    } else {
      let result: { data: any; error: any } = await supabaseAdmin
        .from('orders')
        .update(updatePayload)
        .eq('id', id)
        .eq('order_status', existingOrder.order_status)
        .select('*')
        .maybeSingle();

      if (
        result.error &&
        isMissingShippingColumnError(result.error) &&
        Object.keys(shippingUpdate).length > 0
      ) {
        if (sameStatus) {
          throw new Error(
            'Shipping tracking columns are missing. Apply supabase/migrations/20270101000100_order_shipping_details.sql first.'
          );
        }
        // Keep fulfillment status updates working before the optional
        // courier/tracking migration is applied.
        result = await supabaseAdmin
          .from('orders')
          .update({ order_status })
          .eq('id', id)
          .eq('order_status', existingOrder.order_status)
          .select('*')
          .maybeSingle();
      }

      if (result.error) throw new Error(result.error.message);
      if (!result.data) {
        return res.status(409).json({
          success: false,
          message: 'Order status changed. Please refresh and try again.',
        });
      }
      data = result.data;

      if (
        !sameStatus &&
        (order_status === 'SHIPPED' || order_status === 'DELIVERED')
      ) {
        queueOrderStatusNotification({
          orderId: data.id,
          tranId: data.tran_id,
          userId: data.user_id,
          stage: order_status,
        });
      }
    }

    return res.json({ success: true, data });
  } catch (err: any) {
    console.error('Update order status error:', err);
    return res.status(500).json({ success: false, message: err.message });
  }
}

function mapAdminUser(user: any) {
  const metadata = user?.user_metadata || {};
  const bannedUntil =
    user?.banned_until && new Date(user.banned_until).getTime() > Date.now()
      ? user.banned_until
      : null;
  const receiptEmail =
    getReceiptEmailFromMetadata(metadata) || getSafeAuthEmail(user) || '';
  return {
    id: user.id,
    // Never expose synthetic Telegram auth addresses to admin screens.
    email: receiptEmail,
    receipt_email: receiptEmail,
    telegram_username: getTelegramUsernameFromUser(user),
    telegram_identity: getTelegramIdentityFromUser(user),
    is_telegram_user: isTelegramUser(user),
    full_name: String(metadata.full_name || metadata.name || '').trim(),
    phone: String(metadata.phone || '').trim(),
    role: normalizeRole(user.app_metadata?.role),
    created_at: user.created_at || null,
    last_sign_in_at: user.last_sign_in_at || null,
    banned_until: bannedUntil,
    is_active: !bannedUntil,
  };
}

export async function listAdminUsers(_req: Request, res: Response) {
  try {
    const perPage = 1000;
    let page = 1;
    let hasMore = true;
    const users: any[] = [];

    while (hasMore) {
      const { data, error } = await supabaseAdmin.auth.admin.listUsers({ page, perPage });
      if (error) throw new Error(error.message);
      const pageUsers = data?.users || [];
      users.push(...pageUsers);
      hasMore = pageUsers.length === perPage;
      page += 1;
    }

    const mapped = users
      .map(mapAdminUser)
      .sort((a, b) => {
        const rank: Record<string, number> = { admin: 0, staff: 1, customer: 2 };
        const diff = (rank[a.role] ?? 3) - (rank[b.role] ?? 3);
        if (diff !== 0) return diff;
        return String(a.email || a.telegram_username || a.full_name).localeCompare(
          String(b.email || b.telegram_username || b.full_name)
        );
      });

    return res.json({ success: true, data: mapped });
  } catch (err: any) {
    console.error('List admin users error:', err);
    return res.status(500).json({ success: false, message: err.message });
  }
}

export async function createAdminUser(req: Request, res: Response) {
  try {
    const email = String(req.body?.email ?? '')
      .trim()
      .toLowerCase();
    const password = String(req.body?.password ?? '');
    const fullName = String(req.body?.full_name ?? '').trim();
    const phone = String(req.body?.phone ?? '').trim();
    const role = String(req.body?.role ?? 'staff')
      .trim()
      .toLowerCase();

    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return res.status(400).json({ success: false, message: 'A valid email is required.' });
    }
    if (password.length < 8) {
      return res
        .status(400)
        .json({ success: false, message: 'Password must be at least 8 characters.' });
    }
    if (!['staff', 'customer'].includes(role)) {
      return res.status(400).json({
        success: false,
        message:
          'Administrator accounts can only be created directly in the database via SQL. Choose staff or customer.',
      });
    }

    const { data, error } = await supabaseAdmin.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: {
        ...(fullName ? { full_name: fullName } : {}),
        ...(phone ? { phone } : {}),
      },
      app_metadata: { role },
    });

    if (error || !data?.user) {
      const message = error?.message || 'Failed to create user';
      const status = /already|registered|exists/i.test(message) ? 409 : 400;
      return res.status(status).json({
        success: false,
        message: status === 409 ? 'An account with this email already exists.' : message,
      });
    }

    return res.status(201).json({ success: true, data: mapAdminUser(data.user) });
  } catch (err: any) {
    console.error('Create admin user error:', err);
    return res.status(500).json({ success: false, message: err.message });
  }
}

export async function updateAdminUserStatus(req: AuthenticatedRequest, res: Response) {
  try {
    const userId = String(req.params.userId || '');
    const active = req.body?.active;

    if (!userId) {
      return res.status(400).json({ success: false, message: 'userId is required' });
    }
    if (typeof active !== 'boolean') {
      return res.status(400).json({ success: false, message: 'active must be a boolean' });
    }
    if (req.user?.id === userId && !active) {
      return res.status(400).json({
        success: false,
        message: 'You cannot deactivate your own account.',
      });
    }

    const { data: existing, error: existingError } =
      await supabaseAdmin.auth.admin.getUserById(userId);
    if (existingError || !existing?.user) {
      return res.status(404).json({ success: false, message: 'User not found' });
    }
    if (normalizeRole(existing.user.app_metadata?.role) === 'admin') {
      return res.status(400).json({
        success: false,
        message: 'Administrator accounts can only be managed directly via SQL.',
      });
    }

    const { data: updated, error: updateError } =
      await supabaseAdmin.auth.admin.updateUserById(userId, {
        ban_duration: active ? 'none' : '876000h',
      });

    if (updateError || !updated?.user) {
      throw new Error(updateError?.message || 'Failed to update user status');
    }

    return res.json({ success: true, data: mapAdminUser(updated.user) });
  } catch (err: any) {
    console.error('Update admin user status error:', err);
    return res.status(500).json({ success: false, message: err.message });
  }
}

export async function deleteAdminUser(req: AuthenticatedRequest, res: Response) {
  try {
    const userId = String(req.params.userId || '');
    if (!userId) {
      return res.status(400).json({ success: false, message: 'userId is required' });
    }
    if (req.user?.id === userId) {
      return res.status(400).json({
        success: false,
        message: 'You cannot delete your own account.',
      });
    }

    const { data: existing, error: existingError } =
      await supabaseAdmin.auth.admin.getUserById(userId);
    if (existingError || !existing?.user) {
      return res.status(404).json({ success: false, message: 'User not found' });
    }
    if (normalizeRole(existing.user.app_metadata?.role) === 'admin') {
      return res.status(400).json({
        success: false,
        message: 'Administrator accounts can only be managed directly via SQL.',
      });
    }

    const { error: deleteError } = await supabaseAdmin.auth.admin.deleteUser(userId);
    if (deleteError) throw new Error(deleteError.message);

    return res.json({ success: true, data: { id: userId } });
  } catch (err: any) {
    console.error('Delete admin user error:', err);
    return res.status(500).json({ success: false, message: err.message });
  }
}

export async function updateAdminUserRole(req: AuthenticatedRequest, res: Response) {
  try {
    const userId = String(req.params.userId || '');
    const requested = String(req.body?.role ?? '')
      .trim()
      .toLowerCase();

    if (!userId) {
      return res.status(400).json({ success: false, message: 'userId is required' });
    }
    if (!['staff', 'customer'].includes(requested)) {
      return res.status(400).json({
        success: false,
        message:
          'The admin role can only be assigned directly in the database via SQL. Choose staff or customer.',
      });
    }
    if (req.user?.id === userId) {
      return res.status(400).json({
        success: false,
        message: 'You cannot change your own role.',
      });
    }

    const { data: existing, error: existingError } =
      await supabaseAdmin.auth.admin.getUserById(userId);
    if (existingError || !existing?.user) {
      return res.status(404).json({ success: false, message: 'User not found' });
    }
    if (normalizeRole(existing.user.app_metadata?.role) === 'admin') {
      return res.status(400).json({
        success: false,
        message: 'Administrator accounts can only be managed directly via SQL.',
      });
    }

    const { data: updated, error: updateError } =
      await supabaseAdmin.auth.admin.updateUserById(userId, {
        app_metadata: {
          ...(existing.user.app_metadata || {}),
          role: requested,
        },
      });

    if (updateError || !updated?.user) {
      throw new Error(updateError?.message || 'Failed to update user role');
    }

    return res.json({ success: true, data: mapAdminUser(updated.user) });
  } catch (err: any) {
    console.error('Update admin user role error:', err);
    return res.status(500).json({ success: false, message: err.message });
  }
}

function normalizePhoneKey(phone: unknown): string {
  return String(phone || '')
    .trim()
    .replace(/[\s\-()]/g, '')
    .toLowerCase();
}

/**
 * View-only customer directory aggregated from orders + auth metadata
 * (repeat runners, phone numbers, Telegram handles, order history).
 */
export async function listAdminCustomers(_req: Request, res: Response) {
  try {
    const { data: orders, error } = await supabaseAdmin
      .from('orders')
      .select(
        'id, tran_id, user_id, customer_name, customer_phone, customer_email, shipping_address, total_amount, payment_status, order_status, created_at'
      )
      .order('created_at', { ascending: false });

    if (error) throw new Error(error.message);
    const rows = orders || [];
    const userMap = await loadAdminOrderUserInfoMap(rows);

    const groups = new Map<
      string,
      {
        customer_key: string;
        user_id: string | null;
        customer_name: string;
        customer_phone: string;
        customer_email: string | null;
        telegram_username: string | null;
        telegram_identity: string | null;
        is_telegram_user: boolean;
        shipping_address: string | null;
        orders_count: number;
        paid_orders_count: number;
        total_spent: number;
        first_order_at: string;
        last_order_at: string;
        recent_orders: Array<{
          id: string;
          tran_id: string;
          total_amount: number;
          payment_status: string;
          order_status: string;
          created_at: string;
        }>;
      }
    >();

    for (const order of rows) {
      const enriched = enrichAdminOrder(order, userMap);
      const phoneKey = normalizePhoneKey(order.customer_phone);
      const key = order.user_id
        ? `user:${order.user_id}`
        : phoneKey
          ? `phone:${phoneKey}`
          : `order:${order.id}`;

      const amount = Number(order.total_amount || 0);
      const isPaid = order.payment_status === 'PAID';

      let group = groups.get(key);
      if (!group) {
        group = {
          customer_key: key,
          user_id: order.user_id || null,
          customer_name: String(order.customer_name || 'Guest').trim(),
          customer_phone: String(order.customer_phone || '').trim(),
          customer_email: enriched.customer_email || null,
          telegram_username: enriched.telegram_username || null,
          telegram_identity: enriched.telegram_identity || null,
          is_telegram_user: Boolean(enriched.is_telegram_user),
          shipping_address: order.shipping_address || null,
          orders_count: 0,
          paid_orders_count: 0,
          total_spent: 0,
          first_order_at: order.created_at,
          last_order_at: order.created_at,
          recent_orders: [],
        };
        groups.set(key, group);
      }

      group.orders_count += 1;
      if (isPaid) {
        group.paid_orders_count += 1;
        group.total_spent = Number((group.total_spent + amount).toFixed(2));
      }
      if (!group.customer_email && enriched.customer_email) {
        group.customer_email = enriched.customer_email;
      }
      if (!group.telegram_username && enriched.telegram_username) {
        group.telegram_username = enriched.telegram_username;
      }
      if (!group.telegram_identity && enriched.telegram_identity) {
        group.telegram_identity = enriched.telegram_identity;
      }
      if (enriched.is_telegram_user) {
        group.is_telegram_user = true;
      }
      if (new Date(order.created_at).getTime() < new Date(group.first_order_at).getTime()) {
        group.first_order_at = order.created_at;
      }
      if (group.recent_orders.length < 15) {
        group.recent_orders.push({
          id: order.id,
          tran_id: order.tran_id,
          total_amount: Number(amount.toFixed(2)),
          payment_status: order.payment_status,
          order_status: order.order_status,
          created_at: order.created_at,
        });
      }
    }

    const customers = Array.from(groups.values()).sort(
      (a, b) => new Date(b.last_order_at).getTime() - new Date(a.last_order_at).getTime()
    );

    return res.json({ success: true, data: customers });
  } catch (err: any) {
    console.error('List admin customers error:', err);
    return res.status(500).json({ success: false, message: err.message });
  }
}

export async function getAdminSettings(_req: Request, res: Response) {
  try {
    const settings = await getStoreSettings({ bypassCache: true });
    return res.json({ success: true, data: settings });
  } catch (err: any) {
    console.error('Get admin settings error:', err);
    return res.status(500).json({ success: false, message: err.message });
  }
}

export async function updateAdminSettings(req: AuthenticatedRequest, res: Response) {
  try {
    const body = req.body || {};
    const payload: Record<string, unknown> = {
      id: 'default',
      updated_at: new Date().toISOString(),
      updated_by: req.user?.id || null,
    };

    if (body.shipping_fee !== undefined) {
      const fee = Number(body.shipping_fee);
      if (!Number.isFinite(fee) || fee < 0) {
        return res.status(400).json({
          success: false,
          message: 'shipping_fee must be a valid non-negative number',
        });
      }
      payload.shipping_fee = Number(fee.toFixed(2));
    }

    if (Object.prototype.hasOwnProperty.call(body, 'free_shipping_threshold')) {
      const raw = body.free_shipping_threshold;
      if (raw === null || raw === undefined || String(raw).trim() === '') {
        payload.free_shipping_threshold = null;
      } else {
        const threshold = Number(raw);
        if (!Number.isFinite(threshold) || threshold <= 0) {
          return res.status(400).json({
            success: false,
            message: 'free_shipping_threshold must be greater than 0 or left blank',
          });
        }
        payload.free_shipping_threshold = Number(threshold.toFixed(2));
      }
    }

    if (body.bakong_account_id !== undefined) {
      payload.bakong_account_id = String(body.bakong_account_id || '').trim().slice(0, 120);
    }
    if (body.bakong_merchant_name !== undefined) {
      const name = String(body.bakong_merchant_name || '').trim().slice(0, 120);
      if (!name) {
        return res.status(400).json({
          success: false,
          message: 'bakong_merchant_name is required',
        });
      }
      payload.bakong_merchant_name = name;
    }
    if (body.bakong_merchant_city !== undefined) {
      const city = String(body.bakong_merchant_city || '').trim().slice(0, 120);
      if (!city) {
        return res.status(400).json({
          success: false,
          message: 'bakong_merchant_city is required',
        });
      }
      payload.bakong_merchant_city = city;
    }

    if (Object.prototype.hasOwnProperty.call(body, 'telegram_admin_chat_id')) {
      const cleaned = String(body.telegram_admin_chat_id || '')
        .split(',')
        .map((id) => id.trim())
        .filter((id) => /^-?\d+$/.test(id))
        .join(',');
      payload.telegram_admin_chat_id = cleaned || null;
    }

    for (const flag of [
      'notify_buyer_pending',
      'notify_admin_proof_submitted',
      'notify_buyer_paid',
      'notify_buyer_shipped',
      'notify_buyer_delivered',
    ] as const) {
      if (body[flag] !== undefined) {
        payload[flag] = Boolean(body[flag]);
      }
    }

    const { error } = await supabaseAdmin
      .from('store_settings')
      .upsert(payload, { onConflict: 'id' });

    if (error) {
      if (isMissingStoreSettingsTableError(error)) {
        return res.status(500).json({
          success: false,
          message:
            'store_settings table is missing. Apply supabase/migrations/20270102000100_store_settings.sql first.',
        });
      }
      throw new Error(error.message);
    }

    invalidateStoreSettingsCache();
    const updated = await getStoreSettings({ bypassCache: true });
    return res.json({ success: true, data: updated });
  } catch (err: any) {
    console.error('Update admin settings error:', err);
    return res.status(500).json({ success: false, message: err.message });
  }
}

export async function testAdminTelegramAlert(req: Request, res: Response) {
  try {
    const chatIds =
      typeof req.body?.telegram_admin_chat_id === 'string'
        ? req.body.telegram_admin_chat_id
        : undefined;
    const result = await sendAdminTelegramTestAlert(chatIds);
    if (!result.ok) {
      const detail = result.errors.map((e) => `${e.chatId}: ${e.error}`).join('; ');
      return res.status(400).json({
        success: false,
        message: detail || 'Could not send Telegram test alert.',
        data: result,
      });
    }
    return res.json({
      success: true,
      data: result,
      message: `Test alert sent to ${result.sentCount} chat(s).`,
    });
  } catch (err: any) {
    console.error('Test Telegram alert error:', err);
    return res.status(500).json({ success: false, message: err.message });
  }
}