import { useCallback, useEffect, useMemo, useState } from 'react';
import { api } from '../services/api';
import { useLanguage } from '../context/LanguageContext';
import { getLocalizedProductName } from '../lib/catalog';
import { CartItem, Product } from '../types';

let cachedCatalog: Product[] | null = null;
let inflightCatalogPromise: Promise<Product[]> | null = null;

async function loadCatalogProducts(): Promise<Product[]> {
  if (cachedCatalog) return cachedCatalog;
  if (!inflightCatalogPromise) {
    inflightCatalogPromise = api
      .getProducts()
      .then((products) => {
        cachedCatalog = products || [];
        return cachedCatalog;
      })
      .catch(() => [])
      .finally(() => {
        inflightCatalogPromise = null;
      });
  }
  return inflightCatalogPromise;
}

/**
 * Resolves localized product names for cart items at render time from the
 * current language and live product catalog so switching languages updates
 * cart labels immediately even for previously added items.
 */
export function useCartLocalizedNames(items: CartItem[]) {
  const { language } = useLanguage();
  const [products, setProducts] = useState<Product[]>(
    () => cachedCatalog || []
  );

  const hasItems = items.length > 0;
  useEffect(() => {
    if (!hasItems) return;
    let active = true;
    loadCatalogProducts().then((list) => {
      if (active && list.length > 0) {
        setProducts(list);
      }
    });
    return () => {
      active = false;
    };
  }, [hasItems]);

  const productById = useMemo(() => {
    const map = new Map<string, Product>();
    for (const product of products) {
      map.set(product.id, product);
    }
    return map;
  }, [products]);

  const getCartItemName = useCallback(
    (item: CartItem): string => {
      const product = productById.get(item.productId);
      if (product) {
        return getLocalizedProductName(product, language);
      }
      return item.name;
    },
    [productById, language]
  );

  return { getCartItemName };
}
