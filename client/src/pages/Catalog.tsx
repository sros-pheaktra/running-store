import React, { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Search } from 'lucide-react';
import { api } from '../services/api';
import { Product } from '../types';
import { useLanguage } from '../context/LanguageContext';
import {
  getAudienceLabel,
  getCategoryLabel,
  getFallbackProducts,
  getLocalizedDescription,
  LOW_STOCK_THRESHOLD,
} from '../lib/catalog';

const SHOP_CATEGORIES = [
  'Running Apparel',
  'Running Shorts',
  'Accessories & Belts',
  'Hydration & Packs',
];

const DEPARTMENTS = [
  { value: '', key: 'department.all' },
  { value: 'APPAREL', key: 'department.APPAREL' },
  { value: 'ACCESSORIES', key: 'department.ACCESSORIES' },
] as const;

export const Catalog: React.FC = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const { language, t } = useLanguage();
  const initialDept = searchParams.get('department') || '';
  const initialCategory = searchParams.get('category') || 'All';

  const [department, setDepartment] = useState<string>(initialDept);
  const [category, setCategory] = useState<string>(initialCategory);
  const [search, setSearch] = useState<string>('');
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [usingFallback, setUsingFallback] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    setDepartment(searchParams.get('department') || '');
    setCategory(searchParams.get('category') || 'All');
  }, [searchParams]);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      setLoading(true);
      setError(null);
      const filters = {
        department: department || undefined,
        category: category !== 'All' ? category : undefined,
        search: search.trim() || undefined,
      };
      try {
        const data = await api.getProducts(filters);
        if (cancelled) return;
        if (data.length === 0) {
          const fallback = getFallbackProducts(filters);
          setProducts(fallback);
          setUsingFallback(fallback.length > 0);
        } else {
          setProducts(data);
          setUsingFallback(false);
        }
      } catch (err: any) {
        if (cancelled) return;
        const fallback = getFallbackProducts(filters);
        if (fallback.length > 0) {
          setProducts(fallback);
          setUsingFallback(true);
          setError(null);
        } else {
          setError(err?.message || t('catalog.loadError'));
          setUsingFallback(false);
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    load();
    return () => {
      cancelled = true;
    };
  }, [department, category, search, reloadKey, t]);

  const categoryOptions = useMemo(() => {
    const options = ['All', ...SHOP_CATEGORIES];
    if (category && !options.includes(category)) options.push(category);
    return options;
  }, [category]);

  const handleDeptChange = (nextDept: string) => {
    const next = new URLSearchParams(searchParams);
    if (nextDept) next.set('department', nextDept);
    else next.delete('department');
    setSearchParams(next);
  };

  const handleCategoryChange = (nextCat: string) => {
    const next = new URLSearchParams(searchParams);
    if (nextCat !== 'All') next.set('category', nextCat);
    else next.delete('category');
    setSearchParams(next);
  };

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
      <div className="flex flex-col justify-between gap-4 md:flex-row md:items-center">
        <div>
          <h1 className="text-3xl font-black tracking-tight text-brand-black">
            {t('catalog.title')}
          </h1>
          <p className="mt-1 text-sm text-stone-500">{t('catalog.subtitle')}</p>
        </div>

        <div className="relative w-full md:w-72">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-stone-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t('catalog.searchPlaceholder')}
            aria-label={t('catalog.searchPlaceholder')}
            className="w-full rounded-xl border border-stone-300 bg-white py-2.5 pl-9 pr-3 text-sm focus:border-brand-black focus:outline-none"
          />
        </div>
      </div>

      {/* Department Pills */}
      <div className="mt-6 flex flex-wrap gap-2">
        {DEPARTMENTS.map((d) => (
          <button
            key={d.value || 'all'}
            type="button"
            onClick={() => handleDeptChange(d.value)}
            className={`rounded-full px-4 py-1.5 text-xs font-extrabold transition ${
              department === d.value
                ? 'bg-brand-black text-brand-volt'
                : 'border border-stone-200 bg-white text-stone-700 hover:border-brand-black'
            }`}
          >
            {t(d.key)}
          </button>
        ))}
      </div>

      {/* Category Filter Bar */}
      <div className="mt-3 flex flex-wrap gap-1.5">
        {categoryOptions.map((cat) => (
          <button
            key={cat}
            type="button"
            onClick={() => handleCategoryChange(cat)}
            className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
              category === cat
                ? 'bg-brand-orange text-white'
                : 'bg-stone-100 text-stone-700 hover:bg-stone-200'
            }`}
          >
            {getCategoryLabel(cat, t)}
          </button>
        ))}
      </div>

      {usingFallback && !loading && (
        <div
          role="status"
          className="mt-6 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs font-semibold leading-relaxed text-amber-900"
        >
          {t('catalog.offlineNotice')}
        </div>
      )}

      {/* Grid */}
      <div className="mt-8">
        {loading ? (
          <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {[...Array(4)].map((_, idx) => (
              <div key={idx} className="h-96 animate-pulse rounded-2xl bg-stone-200" />
            ))}
          </div>
        ) : error ? (
          <div className="rounded-xl border border-red-200 bg-red-50 p-5 text-sm text-red-700">
            <p className="font-bold">{t('catalog.loadError')}</p>
            <p className="mt-1 break-words text-xs text-red-600">{error}</p>
            <button
              type="button"
              onClick={() => setReloadKey((key) => key + 1)}
              className="mt-4 rounded-lg bg-red-700 px-3.5 py-2 text-xs font-bold text-white transition hover:bg-red-800"
            >
              {t('catalog.retry')}
            </button>
          </div>
        ) : products.length === 0 ? (
          <div className="rounded-2xl border border-stone-200 bg-white p-12 text-center">
            <p className="text-sm font-semibold text-stone-600">{t('catalog.noResults')}</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {products.map((product) => {
              const firstImage =
                product.variants?.[0]?.image_url || 'https://placehold.co/600x600?text=Running+Gear';
              const totalStock = (product.variants || []).reduce(
                (acc, v) => acc + v.stock_quantity,
                0
              );
              const localizedDescription = getLocalizedDescription(product, language);

              return (
                <Link
                  key={product.id}
                  to={`/product/${product.id}`}
                  className="group flex flex-col overflow-hidden rounded-2xl border border-stone-200 bg-white transition hover:border-brand-black hover:shadow-md"
                >
                  <div className="aspect-square w-full overflow-hidden bg-stone-100">
                    <img
                      src={firstImage}
                      alt={product.name}
                      className="h-full w-full object-cover transition duration-300 group-hover:scale-105"
                    />
                  </div>
                  <div className="flex flex-1 flex-col justify-between p-4">
                    <div>
                      <div className="text-[11px] font-bold uppercase tracking-wider text-stone-400">
                        {getAudienceLabel(product.audience, t)} ·{' '}
                        {getCategoryLabel(product.category, t)}
                      </div>
                      <h2 className="mt-1.5 text-sm font-bold text-brand-black line-clamp-1">
                        {product.name}
                      </h2>
                      {localizedDescription && (
                        <p className="mt-1.5 text-xs leading-relaxed text-stone-500 line-clamp-2">
                          {localizedDescription}
                        </p>
                      )}
                      <div className="mt-3">
                        {totalStock <= 0 ? (
                          <span className="inline-flex rounded-full bg-red-50 px-2 py-0.5 text-[11px] font-bold text-red-700">
                            {t('stock.out')}
                          </span>
                        ) : totalStock <= LOW_STOCK_THRESHOLD ? (
                          <span className="inline-flex rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-bold text-amber-800">
                            {t('stock.low', { count: totalStock })}
                          </span>
                        ) : (
                          <span className="inline-flex rounded-full bg-lime-50 px-2 py-0.5 text-[11px] font-bold text-lime-800">
                            {t('catalog.inStock')}
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="mt-4 flex items-center justify-between border-t border-stone-100 pt-3">
                      <span className="text-base font-black text-brand-black">
                        ${Number(product.base_price).toFixed(2)}
                      </span>
                      <div className="flex -space-x-1">
                        {Array.from(
                          new Map((product.variants || []).map((v) => [v.color, v.color_hex])).entries()
                        ).map(([colorName, hex]) => (
                          <span
                            key={colorName}
                            title={colorName}
                            style={{ backgroundColor: hex }}
                            className="h-4 w-4 rounded-full border border-stone-300"
                          />
                        ))}
                      </div>
                    </div>
                  </div>
                </Link>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
