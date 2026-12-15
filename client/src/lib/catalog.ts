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
  search?: string;
}

/** Offline-safe starter catalog used when the API/database is unreachable. */
export function getFallbackProducts(filters: CatalogFilters = {}): Product[] {
  const search = filters.search?.trim().toLowerCase();
  return FALLBACK_PRODUCTS.filter((product) => {
    if (!product.is_active) return false;
    if (filters.department && product.department !== filters.department.toUpperCase()) {
      return false;
    }
    if (filters.category && product.category !== filters.category) return false;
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
}
