import fs from 'fs';
import path from 'path';
import { Request, Response } from 'express';
import { supabaseAdmin } from '../config/supabase';

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function getClientOrigin(): string {
  const configured = (process.env.CLIENT_URL || 'https://glit.store')
    .split(',')
    .map((origin) => origin.trim().replace(/\/+$/, ''))
    .filter(Boolean);
  return configured[0] || 'https://glit.store';
}

function absoluteUrl(value: string | null | undefined, origin: string): string {
  const raw = String(value || '').trim();
  if (!raw) return '';
  try {
    return new URL(raw, origin).toString();
  } catch {
    return raw;
  }
}

function truncateText(value: string, maxLength = 220): string {
  const normalized = value.replace(/\s+/g, ' ').trim();
  if (normalized.length <= maxLength) return normalized;
  return `${normalized.slice(0, maxLength - 1).trimEnd()}…`;
}

function resolveProductVariant(product: any, variantParam: string, colorParam: string, sizeParam: string) {
  const variants: any[] = Array.isArray(product?.variants) ? product.variants : [];
  const normalizedVariant = variantParam.trim().toLowerCase();
  if (normalizedVariant) {
    const byId = variants.find((variant) => String(variant?.id || '') === variantParam);
    if (byId) return byId;
    const bySku = variants.find(
      (variant) => String(variant?.sku || '').toLowerCase() === normalizedVariant
    );
    if (bySku) return bySku;
  }

  const normalizedColor = colorParam.trim().toLowerCase();
  const normalizedSize = sizeParam.trim().toLowerCase();
  if (normalizedColor) {
    const colorMatches = variants.filter(
      (variant) => String(variant?.color || '').toLowerCase() === normalizedColor
    );
    if (normalizedSize) {
      const exact = colorMatches.find(
        (variant) => String(variant?.size || '').toLowerCase() === normalizedSize
      );
      if (exact) return exact;
    }
    if (colorMatches.length > 0) {
      return colorMatches.find((variant) => Number(variant?.stock_quantity) > 0) || colorMatches[0];
    }
  }

  return variants.find((variant) => Number(variant?.stock_quantity) > 0) || variants[0] || null;
}

function resolveProductImage(product: any, variant: any, clientOrigin: string): string {
  const selectedColor = String(variant?.color || '').trim().toLowerCase();
  const colorImages: any[] = Array.isArray(product?.color_images) ? product.color_images : [];
  const colorImage = selectedColor
    ? colorImages.find(
        (image) => String(image?.color || '').trim().toLowerCase() === selectedColor
      )?.image_url
    : null;
  const fallbackVariantImage = (Array.isArray(product?.variants) ? product.variants : []).find(
    (item: any) => String(item?.image_url || '').trim()
  )?.image_url;

  const rawImage =
    String(variant?.image_url || '').trim() ||
    String(colorImage || '').trim() ||
    String(product?.image_url || '').trim() ||
    String(fallbackVariantImage || '').trim() ||
    `https://placehold.co/1200x630/0F1115/A3E635?text=${encodeURIComponent(
      String(product?.name || 'Glit')
    )}`;
  return absoluteUrl(rawImage, clientOrigin);
}

function buildProductMeta(product: any, variant: any, clientOrigin: string) {
  const productId = String(product?.id || '');
  const variantId = variant?.id ? String(variant.id) : '';
  const canonical = new URL(`/product/${encodeURIComponent(productId)}`, clientOrigin);
  if (variantId) canonical.searchParams.set('variant', variantId);

  const color = String(variant?.color || '').trim();
  const name = String(product?.name || 'Glit gear').trim();
  const title = color ? `${name} — ${color} | Glit` : `${name} | Glit`;
  const description = truncateText(
    String(product?.description || '').trim() ||
      `Shop ${name}${color ? ` in ${color}` : ''} at Glit — running gear built for Cambodia.`
  );
  const image = resolveProductImage(product, variant, clientOrigin);
  const imageAlt = color ? `${name} in ${color}` : name;

  const tags = [
    `<title>${escapeHtml(title)}</title>`,
    `<meta name="description" content="${escapeHtml(description)}" />`,
    `<link rel="canonical" href="${escapeHtml(canonical.toString())}" />`,
    `<meta property="og:type" content="product" />`,
    `<meta property="og:site_name" content="Glit" />`,
    `<meta property="og:title" content="${escapeHtml(title)}" />`,
    `<meta property="og:description" content="${escapeHtml(description)}" />`,
    `<meta property="og:url" content="${escapeHtml(canonical.toString())}" />`,
    `<meta property="og:image" content="${escapeHtml(image)}" />`,
    `<meta property="og:image:alt" content="${escapeHtml(imageAlt)}" />`,
    `<meta name="twitter:card" content="summary_large_image" />`,
    `<meta name="twitter:title" content="${escapeHtml(title)}" />`,
    `<meta name="twitter:description" content="${escapeHtml(description)}" />`,
    `<meta name="twitter:image" content="${escapeHtml(image)}" />`,
  ].join('\n    ');

  return { title, canonicalUrl: canonical.toString(), metaTags: tags };
}

function findClientIndexHtml(): string | null {
  const candidates = [
    path.resolve(process.cwd(), 'client/dist/index.html'),
    path.resolve(process.cwd(), '../client/dist/index.html'),
    path.resolve(__dirname, '../../../client/dist/index.html'),
  ];
  for (const candidate of candidates) {
    try {
      if (fs.existsSync(candidate)) return candidate;
    } catch {
      // Keep searching.
    }
  }
  return null;
}

function injectMetaIntoHtml(html: string, title: string, metaTags: string): string {
  const withoutTitle = html.replace(/<title>[\s\S]*?<\/title>/i, '');
  return withoutTitle.replace(/<\/head>/i, `    ${metaTags}\n  </head>`);
}

/**
 * Renders Open Graph metadata for a shared product/variant link.
 *
 * The React app is a client-rendered SPA, so Telegram's link preview crawler
 * needs server-rendered meta tags. This route returns either the built SPA
 * index with injected metadata (same-origin reverse proxy) or a lightweight
 * redirect shell to the storefront origin (API origin deployments).
 */
export async function productSharePreview(req: Request, res: Response) {
  try {
    const id = String(req.params.id || '').trim();
    const variantParam = String(req.query.variant || '').trim();
    const colorParam = String(req.query.color || '').trim();
    const sizeParam = String(req.query.size || '').trim();
    const clientOrigin = getClientOrigin();

    let product: any = null;
    if (id) {
      const { data } = await supabaseAdmin
        .from('products')
        .select('*, variants:product_variants(*)')
        .eq('id', id)
        .eq('is_active', true)
        .maybeSingle();
      product = data;
    }

    if (!product) {
      res
        .status(404)
        .type('html')
        .set('Cache-Control', 'no-store')
        .send(
          `<!doctype html><html><head><meta charset="utf-8"><title>Product not found | Glit</title>` +
            `<meta property="og:title" content="Product not found | Glit" />` +
            `<meta property="og:site_name" content="Glit" />` +
            `<meta http-equiv="refresh" content="0;url=${escapeHtml(`${clientOrigin}/catalog`)}" />` +
            `</head><body><p>This product is no longer available. <a href="${escapeHtml(
              `${clientOrigin}/catalog`
            )}">Browse Glit gear</a>.</p></body></html>`
        );
      return;
    }

    const variant = resolveProductVariant(product, variantParam, colorParam, sizeParam);
    const { title, canonicalUrl, metaTags } = buildProductMeta(product, variant, clientOrigin);

    const requestHost = String(req.get('host') || '').toLowerCase();
    let clientHost = '';
    try {
      clientHost = new URL(clientOrigin).host.toLowerCase();
    } catch {
      clientHost = '';
    }

    // Same-origin setup: render the built SPA index with injected OG tags.
    if (requestHost && clientHost && requestHost === clientHost) {
      const indexPath = findClientIndexHtml();
      if (indexPath) {
        const indexHtml = fs.readFileSync(indexPath, 'utf-8');
        res
          .status(200)
          .type('html')
          .set('Cache-Control', 'public, max-age=300')
          .send(injectMetaIntoHtml(indexHtml, title, metaTags));
        return;
      }
    }

    // Cross-origin setup (e.g. API on api.glit.store): serve OG tags to
    // crawlers and redirect real browsers to the storefront product URL.
    const redirectScript = `<script>window.location.replace(${JSON.stringify(
      canonicalUrl
    )});</script>`;
    res
      .status(200)
      .type('html')
      .set('Cache-Control', 'public, max-age=300')
      .set('Content-Security-Policy', "default-src 'none'; script-src 'unsafe-inline'")
      .send(
        `<!doctype html><html lang="en"><head><meta charset="utf-8" />` +
          `<meta name="viewport" content="width=device-width, initial-scale=1" />` +
          `${metaTags}` +
          `</head><body><p>Opening <a href="${escapeHtml(canonicalUrl)}">${escapeHtml(
            title
          )}</a>…</p>${redirectScript}</body></html>`
      );
  } catch (err: any) {
    console.error('Product share preview error:', err);
    return res.status(500).json({
      success: false,
      message: err?.message || 'Could not render product preview',
    });
  }
}
