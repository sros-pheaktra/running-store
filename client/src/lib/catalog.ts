import { hasTranslation, Language, TranslationKey } from '../i18n';
import { Product } from '../types';
import { FALLBACK_PRODUCTS } from '../data/fallbackProducts';

type TranslateFn = (key: TranslationKey) => string;

/** Returns the Khmer description when available, otherwise falls back to English. */
export function getLocalizedDescription(product: Product, language: Language): string {
  if (language === 'km' && product.description_km?.trim()) {
    return product.description_km.trim();
  }
  return product.description?.trim() || '';
}

/** Returns the Khmer product name when available, otherwise falls back to the default name. */
export function getLocalizedProductName(product: Product, language: Language): string {
  if (language === 'km' && product.name_km?.trim()) {
    return product.name_km.trim();
  }
  return product.name;
}

/** Total sellable stock across all size/color variants. */
export function getTotalStock(product: Product): number {
  return (product.variants || []).reduce(
    (sum, variant) => sum + Math.max(0, Number(variant.stock_quantity) || 0),
    0
  );
}

export function getCategoryLabel(category: string, t: TranslateFn): string {
  const key = `category.${category}`;
  return hasTranslation(key) ? t(key) : category;
}

export function getAudienceLabel(audience: string | undefined, t: TranslateFn): string {
  const key = `audience.${audience || 'Unisex'}`;
  return hasTranslation(key) ? t(key) : audience || 'Unisex';
}

export const LOW_STOCK_THRESHOLD = 5;

export interface CatalogFilters {
  department?: string;
  category?: string;
  categories?: string[];
  audience?: string;
  sort?: string;
  search?: string;
}

/** Offline-safe starter catalog used when the API/database is unreachable. */
export function getFallbackProducts(filters: CatalogFilters = {}): Product[] {
  const search = filters.search?.trim().toLowerCase();
  const categories =
    filters.categories && filters.categories.length > 0
      ? filters.categories
      : filters.category
        ? [filters.category]
        : [];
  const audiences = (filters.audience || '')
    .split(',')
    .map((value) => value.trim())
    .filter(Boolean);

  const results = FALLBACK_PRODUCTS.filter((product) => {
    if (!product.is_active) return false;
    if (filters.department && product.department !== filters.department.toUpperCase()) {
      return false;
    }
    if (categories.length > 0 && !categories.includes(product.category)) return false;
    if (audiences.length > 0) {
      const productAudience = product.audience || 'Unisex';
      const audienceMatches = audiences.some((audience) =>
        audience === 'Men' || audience === 'Women'
          ? productAudience === audience || productAudience === 'Unisex'
          : productAudience === audience
      );
      if (!audienceMatches) return false;
    }
    if (search) {
      const haystack = [
        product.name,
        product.description,
        product.description_km,
        product.category,
        product.audience,
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      if (!haystack.includes(search)) return false;
    }
    return true;
  });

  if (filters.sort === 'newest') {
    return [...results].sort(
      (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
    );
  }
  return results;
}

/** Maps the four Home category tiles to catalog query strings. */
export const HOME_COLLECTIONS = {
  tops: `/catalog?department=APPAREL&categories=${encodeURIComponent(
    'Short Sleeves T-Shirt,Tank Top,Long-Sleeved T-Shirt'
  )}`,
  shorts: '/catalog?department=APPAREL&category=Shorts',
  hydration: `/catalog?department=ACCESSORIES&categories=${encodeURIComponent(
    'Flask,Hydration Vest,Smartphone Belt'
  )}`,
  caps: `/catalog?department=ACCESSORIES&categories=${encodeURIComponent(
    'Cap,Visor,Sunglasses,Headband'
  )}`,
} as const;
