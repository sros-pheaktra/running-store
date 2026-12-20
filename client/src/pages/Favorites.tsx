import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  Flame,
  Heart,
  RefreshCw,
  ShoppingBag,
} from 'lucide-react';
import { api } from '../services/api';
import { Product } from '../types';
import { useCartStore } from '../store/cartStore';
import { useFavoritesStore } from '../store/favoritesStore';
import { useLanguage } from '../context/LanguageContext';
import {
  getCategoryLabel,
  getFallbackProducts,
} from '../lib/catalog';

export const Favorites: React.FC = () => {
  const { t } = useLanguage();
  const navigate = useNavigate();
  const addItem = useCartStore((s) => s.addItem);
  const favoriteIds = useFavoritesStore((s) => s.productIds);
  const toggleFavorite = useFavoritesStore((s) => s.toggleFavorite);

  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [loadFailed, setLoadFailed] = useState<boolean>(false);
  const [reloadKey, setReloadKey] = useState(0);

  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const showToast = useCallback((message: string) => {
    setToastMessage(message);
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => {
      setToastMessage(null);
      toastTimer.current = null;
    }, 2800);
  }, []);

  useEffect(() => {
    return () => {
      if (toastTimer.current) clearTimeout(toastTimer.current);
    };
  }, []);

  useEffect(() => {
    let cancelled = false;

    async function loadProducts() {
      setLoading(true);
      setLoadFailed(false);
      try {
        const data = await api.getProducts();
        if (cancelled) return;
        const active = (data || []).filter((product) => product.is_active !== false);
        if (active.length > 0) {
          setProducts(active);
        } else {
          setProducts(getFallbackProducts());
        }
      } catch {
        if (cancelled) return;
        setProducts(getFallbackProducts());
        setLoadFailed(true);
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    loadProducts();
    return () => {
      cancelled = true;
    };
  }, [reloadKey]);

  const favoriteProducts = useMemo(() => {
    const byId = new Map(products.map((product) => [product.id, product]));
    return favoriteIds
      .map((id) => byId.get(id))
      .filter((product): product is Product => Boolean(product));
  }, [products, favoriteIds]);

  const handleQuickAdd = (product: Product) => {
    const variant = (product.variants || []).find((v) => v.stock_quantity > 0);
    if (!variant) {
      showToast(t('home.outOfStockError'));
      return;
    }
    addItem({
      variantId: variant.id,
      productId: product.id,
      name: product.name,
      sku: variant.sku,
      size: variant.size,
      color: variant.color,
      price: Number(product.base_price),
      maxStock: variant.stock_quantity,
      image: variant.image_url,
      quantity: 1,
    });
    showToast(t('home.addedToBag'));
  };

  const handleToggleFavorite = (product: Product) => {
    const added = toggleFavorite(product.id);
    showToast(added ? t('favorite.added') : t('favorite.removed'));
  };

  const showLoadError = !loading && loadFailed && favoriteProducts.length === 0 && favoriteIds.length > 0;

  return (
    <div className="w-full bg-white">
      <div className="mx-auto w-full max-w-[1600px] px-4 py-10 sm:px-6 lg:px-10 lg:py-14 xl:px-16">
        <div className="flex flex-col gap-5 border-b border-stone-200 pb-8 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="text-[11px] font-extrabold uppercase tracking-[0.2em] text-brand-orange">
              {t('favorites.eyebrow')}
            </p>
            <h1 className="mt-2 flex items-center gap-3 text-3xl font-black tracking-tight text-brand-black sm:text-4xl">
              {t('favorites.title')}
              {!loading && favoriteProducts.length > 0 && (
                <span className="inline-flex h-7 min-w-[28px] items-center justify-center rounded-full bg-red-50 px-2 text-sm font-black text-red-600 ring-1 ring-red-100">
                  {favoriteProducts.length}
                </span>
              )}
            </h1>
            <p className="mt-2 max-w-2xl text-sm leading-relaxed text-stone-500">
              {t('favorites.subtitle')}
            </p>
          </div>
          <Link
            to="/catalog"
            className="inline-flex w-fit shrink-0 items-center gap-1.5 rounded-full border border-stone-200 bg-white px-4 py-2 text-xs font-extrabold text-brand-black transition hover:border-brand-black hover:bg-stone-50"
          >
            {t('favorites.browse')}
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>
        </div>

        {loading ? (
          <div aria-busy="true" aria-live="polite">
            <span className="sr-only">{t('favorites.loading')}</span>
            <div className="mt-8 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
              {Array.from({ length: 4 }).map((_, index) => (
                <div
                  key={index}
                  className="overflow-hidden rounded-2xl border border-stone-200 bg-white"
                >
                  <div className="aspect-square w-full animate-pulse bg-stone-200" />
                  <div className="space-y-2.5 p-4">
                    <div className="h-2.5 w-1/3 animate-pulse rounded-full bg-stone-200" />
                    <div className="h-3.5 w-4/5 animate-pulse rounded-full bg-stone-200" />
                    <div className="h-3.5 w-1/2 animate-pulse rounded-full bg-stone-200" />
                    <div className="flex items-center justify-between pt-1">
                      <div className="h-4 w-14 animate-pulse rounded-full bg-stone-200" />
                      <div className="flex gap-1.5">
                        <span className="h-4 w-4 animate-pulse rounded-full bg-stone-200" />
                        <span className="h-4 w-4 animate-pulse rounded-full bg-stone-200" />
                      </div>
                    </div>
                    <div className="h-9 w-full animate-pulse rounded-xl bg-stone-200" />
                  </div>
                </div>
              ))}
            </div>
          </div>
        ) : showLoadError ? (
          <div className="mt-8 flex flex-col items-center rounded-3xl border border-stone-200 bg-white px-6 py-14 text-center">
            <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-red-50 text-red-600">
              <RefreshCw className="h-6 w-6" aria-hidden="true" />
            </span>
            <h2 className="mt-4 text-lg font-black text-brand-black">
              {t('favorites.errorTitle')}
            </h2>
            <p className="mt-1.5 max-w-md text-sm leading-relaxed text-stone-500">
              {t('favorites.errorBody')}
            </p>
            <button
              type="button"
              onClick={() => setReloadKey((key) => key + 1)}
              className="mt-5 rounded-full bg-brand-black px-5 py-2.5 text-xs font-extrabold text-brand-volt transition hover:bg-brand-slate"
            >
              {t('home.retry')}
            </button>
          </div>
        ) : favoriteProducts.length === 0 ? (
          <div className="mt-8 flex flex-col items-center rounded-3xl border border-dashed border-stone-300 bg-stone-50/60 px-6 py-16 text-center">
            <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-red-50 text-red-500">
              <Heart className="h-6 w-6" aria-hidden="true" />
            </span>
            <h2 className="mt-4 text-lg font-black text-brand-black">
              {t('favorites.emptyTitle')}
            </h2>
            <p className="mt-1.5 max-w-md text-sm leading-relaxed text-stone-500">
              {t('favorites.emptyBody')}
            </p>
            <Link
              to="/catalog"
              className="mt-5 inline-flex items-center gap-1.5 rounded-full bg-brand-black px-5 py-2.5 text-xs font-extrabold text-brand-volt transition hover:bg-brand-slate"
            >
              {t('favorites.browse')}
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          </div>
        ) : (
          <div className="mt-8 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {favoriteProducts.map((product) => {
              const variants = product.variants || [];
              const firstAvailable = variants.find((v) => v.stock_quantity > 0);
              const lowStockVariant = variants.find(
                (v) => v.stock_quantity > 0 && v.stock_quantity <= 3
              );
              const image =
                (firstAvailable || variants[0])?.image_url ||
                variants.find((v) => v.image_url)?.image_url ||
                `https://placehold.co/800x1000/0F1115/A3E635?text=${encodeURIComponent(
                  product.name
                )}`;
              const colors = Array.from(
                new Map(variants.map((v) => [v.color, v.color_hex])).entries()
              );
              const categoryLabel = getCategoryLabel(product.category, t);
              const colorLabel = colors.map(([colorName]) => colorName).join(', ') || '—';
              const isFavorite = favoriteIds.includes(product.id);

              return (
                <article
                  key={product.id}
                  onClick={(event) => {
                    if ((event.target as HTMLElement).closest('button, a')) return;
                    navigate(`/product/${product.id}`);
                  }}
                  className="group flex cursor-pointer flex-col overflow-hidden rounded-2xl border border-stone-200 bg-white transition duration-300 hover:-translate-y-0.5 hover:border-brand-black/20 hover:shadow-lg"
                >
                  <div className="relative aspect-square overflow-hidden bg-stone-100">
                    <Link
                      to={`/product/${product.id}`}
                      aria-label={`${t('home.viewDetails')}: ${product.name}`}
                      className="block h-full w-full"
                    >
                      <img
                        src={image}
                        alt={product.name}
                        loading="lazy"
                        className="h-full w-full object-cover transition duration-500 group-hover:scale-105"
                      />
                    </Link>

                    <div className="pointer-events-none absolute left-3 top-3 flex max-w-[75%] flex-col items-start gap-1.5">
                      {!firstAvailable ? (
                        <span className="rounded-full bg-brand-black px-2.5 py-1 text-[10px] font-extrabold uppercase tracking-wide text-white shadow-sm">
                          {t('stock.out')}
                        </span>
                      ) : lowStockVariant ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-amber-400 px-2.5 py-1 text-[10px] font-extrabold leading-snug text-brand-black shadow-sm">
                          <Flame className="h-3 w-3 shrink-0" aria-hidden="true" />
                          {t('home.lowStock', { count: lowStockVariant.stock_quantity })}
                        </span>
                      ) : null}
                    </div>
                  </div>

                  <div className="flex flex-1 flex-col p-4">
                    <div className="text-[10px] font-extrabold uppercase tracking-wider text-stone-400">
                      <span
                        className="block truncate"
                        title={`${categoryLabel} --- ${colorLabel}`}
                      >
                        {categoryLabel} <span className="text-stone-300">---</span>{' '}
                        {colorLabel}
                      </span>
                    </div>

                    <Link to={`/product/${product.id}`} className="mt-1.5">
                      <h3 className="line-clamp-2 text-[15px] font-black leading-snug tracking-tight text-brand-black transition group-hover:text-brand-orange">
                        {product.name}
                      </h3>
                    </Link>

                    <div className="mt-2 flex items-center justify-between gap-3">
                      <span className="text-base font-black text-brand-black">
                        ${Number(product.base_price).toFixed(2)}
                      </span>
                      <div className="flex items-center -space-x-1.5">
                        {colors.slice(0, 5).map(([colorName, hex]) => (
                          <span
                            key={colorName}
                            title={colorName}
                            style={{ backgroundColor: hex || '#D6D3D1' }}
                            className="h-4 w-4 rounded-full border border-stone-300 ring-2 ring-white"
                          />
                        ))}
                        {colors.length > 5 && (
                          <span className="flex h-4 min-w-[16px] items-center justify-center rounded-full bg-stone-200 px-1 text-[8px] font-extrabold text-stone-600 ring-2 ring-white">
                            +{colors.length - 5}
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="mt-3.5 flex items-center gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => handleToggleFavorite(product)}
                        title={isFavorite ? t('favorite.remove') : t('favorite.add')}
                        aria-label={`${isFavorite ? t('favorite.remove') : t('favorite.add')}: ${product.name}`}
                        aria-pressed={isFavorite}
                        className={`inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border transition ${
                          isFavorite
                            ? 'border-red-200 bg-red-50 text-red-600 hover:border-red-300 hover:bg-red-100'
                            : 'border-stone-200 text-brand-black hover:border-brand-black hover:bg-stone-50'
                        }`}
                      >
                        <Heart
                          className={`h-4 w-4 ${isFavorite ? 'fill-current' : ''}`}
                          aria-hidden="true"
                        />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleQuickAdd(product)}
                        disabled={!firstAvailable}
                        className="inline-flex h-9 flex-1 items-center justify-center gap-1.5 rounded-xl bg-brand-black px-3 text-xs font-extrabold text-white transition hover:bg-brand-slate disabled:cursor-not-allowed disabled:bg-stone-200 disabled:text-stone-400"
                      >
                        <ShoppingBag
                          className="h-3.5 w-3.5 shrink-0 text-brand-volt"
                          aria-hidden="true"
                        />
                        {firstAvailable ? t('home.addToBag') : t('stock.out')}
                      </button>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>

      {toastMessage && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-5 left-1/2 z-[80] flex max-w-[calc(100vw-2rem)] -translate-x-1/2 items-center gap-2 rounded-full bg-brand-black px-4 py-2.5 text-xs font-extrabold text-white shadow-2xl ring-1 ring-white/10"
        >
          <Heart className="h-3.5 w-3.5 shrink-0 fill-current text-red-400" aria-hidden="true" />
          <span>{toastMessage}</span>
        </div>
      )}
    </div>
  );
};
