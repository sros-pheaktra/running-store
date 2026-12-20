import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Ruler, ShoppingBag, Check, ArrowLeft, Truck, Heart } from 'lucide-react';
import { api } from '../services/api';
import { Product } from '../types';
import { useCartStore } from '../store/cartStore';
import { useFavoritesStore } from '../store/favoritesStore';
import { SizeGuideModal } from '../components/SizeGuideModal';
import { FALLBACK_PRODUCTS } from '../data/fallbackProducts';
import { useLanguage } from '../context/LanguageContext';
import {
  getAudienceLabel,
  getCategoryLabel,
  getLocalizedDescription,
  LOW_STOCK_THRESHOLD,
} from '../lib/catalog';

export const ProductDetail: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const addItem = useCartStore((s) => s.addItem);
  const favoriteIds = useFavoritesStore((s) => s.productIds);
  const toggleFavorite = useFavoritesStore((s) => s.toggleFavorite);
  const { language, t } = useLanguage();

  const [product, setProduct] = useState<Product | null>(null);
  const [selectedColor, setSelectedColor] = useState<string>('');
  const [selectedSize, setSelectedSize] = useState<string>('');
  const [sizeGuideOpen, setSizeGuideOpen] = useState<boolean>(false);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [favoriteToast, setFavoriteToast] = useState<string | null>(null);
  const favoriteToastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (favoriteToastTimer.current) clearTimeout(favoriteToastTimer.current);
    };
  }, []);

  const handleToggleFavorite = () => {
    if (!product) return;
    const added = toggleFavorite(product.id);
    setFavoriteToast(added ? t('favorite.added') : t('favorite.removed'));
    if (favoriteToastTimer.current) clearTimeout(favoriteToastTimer.current);
    favoriteToastTimer.current = setTimeout(() => {
      setFavoriteToast(null);
      favoriteToastTimer.current = null;
    }, 2600);
  };

  useEffect(() => {
    if (!id) return;
    let cancelled = false;
    async function load() {
      setLoading(true);
      setError(null);
      try {
        const data = await api.getProductById(id!);
        if (cancelled) return;
        setProduct(data);
        const firstColor = data.variants?.[0]?.color || '';
        setSelectedColor(firstColor);
      } catch (err: any) {
        if (cancelled) return;
        const fallback = FALLBACK_PRODUCTS.find((p) => p.id === id);
        if (fallback) {
          setProduct(fallback);
          setSelectedColor(fallback.variants?.[0]?.color || '');
          setError(null);
        } else {
          setError(err?.message || t('product.notFound'));
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    load();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  const uniqueColors = useMemo(() => {
    if (!product?.variants) return [];
    const map = new Map<string, { color: string; color_hex: string; image_url: string }>();
    for (const v of product.variants) {
      if (!map.has(v.color)) {
        map.set(v.color, { color: v.color, color_hex: v.color_hex, image_url: v.image_url });
      }
    }
    return Array.from(map.values());
  }, [product]);

  const variantsForColor = useMemo(
    () => (product?.variants || []).filter((v) => v.color === selectedColor),
    [product, selectedColor]
  );

  // Auto-select single available size (such as 'OS' for One-Size running belts/hats/packs)
  useEffect(() => {
    if (variantsForColor.length === 0) {
      setSelectedSize('');
      return;
    }
    const inStock = variantsForColor.find((v) => v.stock_quantity > 0);
    if (variantsForColor.length === 1 && variantsForColor[0].size === 'OS') {
      setSelectedSize('OS');
    } else if (inStock) {
      setSelectedSize(inStock.size);
    } else {
      setSelectedSize('');
    }
  }, [variantsForColor]);

  const activeVariant = useMemo(
    () => variantsForColor.find((v) => v.size === selectedSize) || variantsForColor[0],
    [variantsForColor, selectedSize]
  );

  const handleAddToCart = () => {
    if (!product || !activeVariant || activeVariant.stock_quantity <= 0) return;

    addItem({
      variantId: activeVariant.id,
      productId: product.id,
      name: product.name,
      sku: activeVariant.sku,
      size: activeVariant.size,
      color: activeVariant.color,
      price: Number(product.base_price),
      maxStock: activeVariant.stock_quantity,
      image: activeVariant.image_url,
      quantity: 1,
    });
  };

  if (loading) {
    return (
      <div className="w-full px-4 py-12 text-sm text-stone-500 sm:px-6 lg:px-8">
        {t('product.loading')}
      </div>
    );
  }

  if (error || !product) {
    return (
      <div className="w-full px-4 py-12 sm:px-6 lg:px-8">
        <p className="text-sm text-red-600">{error || t('product.notFound')}</p>
        <Link
          to="/catalog"
          className="mt-4 inline-flex items-center gap-1.5 text-sm font-bold text-brand-black underline"
        >
          <ArrowLeft className="h-4 w-4" />
          {t('product.backToCatalog')}
        </Link>
      </div>
    );
  }

  const currentStock = activeVariant?.stock_quantity ?? 0;
  const localizedDescription = getLocalizedDescription(product, language);
  const isFavorite = favoriteIds.includes(product.id);

  return (
    <div className="w-full px-4 py-8 sm:px-6 lg:px-8">
      <Link
        to="/catalog"
        className="inline-flex items-center gap-1.5 text-xs font-bold text-stone-500 transition hover:text-brand-black"
      >
        <ArrowLeft className="h-3.5 w-3.5" />
        {t('product.backToCatalog')}
      </Link>

      <div className="mt-5 grid grid-cols-1 gap-10 lg:grid-cols-2">
        {/* Image Gallery */}
        <div className="overflow-hidden rounded-2xl border border-stone-200 bg-white">
          <img
            src={activeVariant?.image_url || 'https://placehold.co/800x800?text=Running+Gear'}
            alt={product.name}
            className="aspect-square w-full object-cover"
          />
        </div>

        {/* Product Details & Variant Matrix */}
        <div>
          <span className="text-xs font-extrabold uppercase tracking-wider text-brand-orange">
            {getAudienceLabel(product.audience, t)} · {getCategoryLabel(product.category, t)}
          </span>
          <h1 className="mt-1.5 text-3xl font-black tracking-tight text-brand-black sm:text-4xl">
            {product.name}
          </h1>
          <div className="mt-3 flex flex-wrap items-center gap-3">
            <p className="text-2xl font-black text-brand-black">
              ${Number(product.base_price).toFixed(2)}
            </p>
            {currentStock <= 0 ? (
              <span className="rounded-full bg-red-50 px-2.5 py-1 text-xs font-bold text-red-700">
                {t('stock.out')}
              </span>
            ) : currentStock <= LOW_STOCK_THRESHOLD ? (
              <span className="rounded-full bg-amber-50 px-2.5 py-1 text-xs font-bold text-amber-800">
                {t('stock.low', { count: currentStock })}
              </span>
            ) : null}
          </div>

          {localizedDescription && (
            <p className="mt-4 text-sm leading-relaxed text-stone-600">{localizedDescription}</p>
          )}

          {product.fabric_details && (
            <div className="mt-4 rounded-xl bg-stone-100 px-3.5 py-2.5 text-xs leading-relaxed text-stone-700">
              <span className="font-bold">{t('product.materialTech')}:</span>{' '}
              {product.fabric_details}
            </div>
          )}

          {/* Color Swatches */}
          <div className="mt-6">
            <div className="text-xs font-bold uppercase tracking-wider text-stone-700">
              {t('product.color')}:{' '}
              <span className="text-brand-black">{selectedColor}</span>
            </div>
            <div className="mt-2.5 flex flex-wrap gap-2.5">
              {uniqueColors.map((c) => {
                const active = c.color === selectedColor;
                return (
                  <button
                    key={c.color}
                    type="button"
                    onClick={() => setSelectedColor(c.color)}
                    style={{ backgroundColor: c.color_hex }}
                    title={c.color}
                    aria-label={c.color}
                    aria-pressed={active}
                    className={`flex h-9 w-9 items-center justify-center rounded-full border-2 transition ${
                      active ? 'scale-110 border-brand-black' : 'border-stone-300'
                    }`}
                  >
                    {active && <Check className="h-4 w-4 text-white drop-shadow" />}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Size Selector */}
          <div className="mt-6">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold uppercase tracking-wider text-stone-700">
                {t('product.sizeFit')}
              </span>
              <button
                type="button"
                onClick={() => setSizeGuideOpen(true)}
                className="inline-flex items-center gap-1 text-xs font-bold text-brand-black underline"
              >
                <Ruler className="h-3.5 w-3.5" />
                {t('product.sizeGuideLink')}
              </button>
            </div>

            <div className="mt-2.5 flex flex-wrap gap-2">
              {variantsForColor.map((v) => {
                const isOutOfStock = v.stock_quantity <= 0;
                const isSelected = v.size === selectedSize;
                return (
                  <button
                    key={v.id}
                    type="button"
                    disabled={isOutOfStock}
                    onClick={() => setSelectedSize(v.size)}
                    className={`rounded-xl border px-4 py-2 text-xs font-extrabold transition ${
                      isOutOfStock
                        ? 'cursor-not-allowed border-stone-200 bg-stone-100 text-stone-300 line-through'
                        : isSelected
                          ? 'border-brand-black bg-brand-black text-brand-volt'
                          : 'border-stone-300 bg-white text-brand-black hover:border-brand-black'
                    }`}
                  >
                    {v.size === 'OS' ? t('product.oneSize') : v.size}
                  </button>
                );
              })}
            </div>

            <p className="mt-2 text-xs text-stone-500">
              {currentStock > 0
                ? t('product.availableInStock', { count: currentStock })
                : t('product.outOfStock')}
              {activeVariant?.sku ? ` · ${t('product.sku')}: ${activeVariant.sku}` : ''}
            </p>
          </div>

          <div className="mt-8 flex items-stretch gap-2">
            <button
              type="button"
              disabled={currentStock <= 0 || !activeVariant}
              onClick={handleAddToCart}
              className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-brand-black py-3.5 text-sm font-extrabold text-white transition hover:bg-brand-slate disabled:cursor-not-allowed disabled:bg-stone-300"
            >
              <ShoppingBag className="h-4 w-4 text-brand-volt" />
              {currentStock > 0 ? t('product.addToCart') : t('stock.out')}
            </button>
            <button
              type="button"
              onClick={handleToggleFavorite}
              title={isFavorite ? t('favorite.remove') : t('favorite.add')}
              aria-label={`${isFavorite ? t('favorite.remove') : t('favorite.add')}: ${product.name}`}
              aria-pressed={isFavorite}
              className={`inline-flex w-12 shrink-0 items-center justify-center rounded-xl border transition ${
                isFavorite
                  ? 'border-red-200 bg-red-50 text-red-600 hover:border-red-300 hover:bg-red-100'
                  : 'border-stone-300 bg-white text-brand-black hover:border-brand-black hover:bg-stone-50'
              }`}
            >
              <Heart
                className={`h-5 w-5 ${isFavorite ? 'fill-current' : ''}`}
                aria-hidden="true"
              />
            </button>
          </div>

          <div className="mt-4 flex items-start gap-2 text-xs leading-relaxed text-stone-500">
            <Truck className="mt-0.5 h-4 w-4 shrink-0 text-brand-orange" />
            <span>{t('product.deliveryNote')}</span>
          </div>
        </div>
      </div>

      <SizeGuideModal
        isOpen={sizeGuideOpen}
        onClose={() => setSizeGuideOpen(false)}
        department={product.department}
        productName={product.name}
        sizeGuideJson={product.size_guide_json || {}}
      />

      {favoriteToast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-5 left-1/2 z-[80] flex max-w-[calc(100vw-2rem)] -translate-x-1/2 items-center gap-2 rounded-full bg-brand-black px-4 py-2.5 text-xs font-extrabold text-white shadow-2xl ring-1 ring-white/10"
        >
          <Heart className="h-3.5 w-3.5 shrink-0 fill-current text-red-400" aria-hidden="true" />
          <span>{favoriteToast}</span>
        </div>
      )}
    </div>
  );
};
