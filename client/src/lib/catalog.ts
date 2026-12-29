import { hasTranslation, Language, TranslationKey } from '../i18n';
import { Product } from '../types';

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

/** Maps the four Home category tiles to catalog query strings. */
export const HOME_COLLECTIONS = {
  apparel: '/catalog?department=APPAREL',
  footwear: '/catalog?department=FOOTWEAR',
  accessories: '/catalog?department=ACCESSORIES',
  support: '/catalog?department=SUPPORT',
} as const;
