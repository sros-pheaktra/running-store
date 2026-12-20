import React, { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  Check,
  ChevronDown,
  Flame,
  Heart,
  QrCode,
  RefreshCw,
  Ruler,
  Search,
  ShoppingBag,
  SlidersHorizontal,
  Truck,
  X,
} from 'lucide-react';
import { api } from '../services/api';
import { Product } from '../types';
import { useLanguage } from '../context/LanguageContext';
import { useCartStore } from '../store/cartStore';
import { useFavoritesStore } from '../store/favoritesStore';
import {
  getAudienceLabel,
  getCategoryLabel,
  getFallbackProducts,
  getLocalizedProductName,
  getTotalStock,
} from '../lib/catalog';
import { hasTranslation, TranslationKey } from '../i18n';
import { SizeGuideModal } from '../components/SizeGuideModal';
import {
  ALL_PRODUCT_NATURES,
  getProductNaturesForDepartment,
} from '../lib/productTaxonomy';

const DEPARTMENTS = [
  { value: '', key: 'department.all' },
  { value: 'APPAREL', key: 'department.APPAREL' },
  { value: 'FOOTWEAR', key: 'department.FOOTWEAR' },
  { value: 'ACCESSORIES', key: 'department.ACCESSORIES' },
  { value: 'SUPPORT', key: 'department.SUPPORT' },
] as const;

const GENDERS = [
  { value: 'Men', key: 'audience.Men' },
  { value: 'Women', key: 'audience.Women' },
  { value: 'Unisex', key: 'audience.Unisex' },
] as const;

const PRICE_RANGES = [
  { value: 'under-30', key: 'catalog.price.under30', min: 0, max: 30 },
  { value: '30-50', key: 'catalog.price.30to50', min: 30, max: 50 },
  { value: '50-100', key: 'catalog.price.50to100', min: 50, max: 100 },
  { value: '100-plus', key: 'catalog.price.100plus', min: 100, max: Infinity },
] as const;

type PriceValue = (typeof PRICE_RANGES)[number]['value'];

const splitList = (value: string): string[] =>
  value
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);

const normalizeColorKey = (color: string) => color.trim().toLowerCase();
const normalizeSizeKey = (size: string) => size.trim().toLowerCase();

const SIZE_ORDER = ['XS', 'S', 'M', 'L', 'XL', 'XXL', '3XL'];

function getSizeRank(size: string): number {
  const normalized = size.trim().toUpperCase();
  const index = SIZE_ORDER.indexOf(normalized);
  if (index !== -1) return index;
  if (/^\d+(\.\d+)?$/.test(normalized)) return 100 + Number(normalized);
  if (['OS', 'ONE SIZE', 'ONE-SIZE', 'FREE SIZE', 'FREESIZE'].includes(normalized)) return 1000;
  return 500;
}

function getPriceLabel(value: string, t: (key: TranslationKey) => string): string {
  const range = PRICE_RANGES.find((item) => item.value === value);
  return range ? t(range.key) : t('catalog.price.all');
}

const SORT_OPTIONS = [
  { value: 'featured', key: 'catalog.sort.featured' },
  { value: 'price_asc', key: 'catalog.sort.priceAsc' },
  { value: 'price_desc', key: 'catalog.sort.priceDesc' },
  { value: 'newest', key: 'catalog.sort.newest' },
] as const;

type SortValue = (typeof SORT_OPTIONS)[number]['value'];

const placeholderImage = (name: string) =>
  `https://placehold.co/800x800/0F1115/A3E635?text=${encodeURIComponent(name || 'KHMER PACE')}`;

const handleImageError = (
  event: React.SyntheticEvent<HTMLImageElement>,
  fallback: string
) => {
  const target = event.currentTarget;
  if (target.dataset.fallbackApplied === 'true') return;
  target.dataset.fallbackApplied = 'true';
  target.src = fallback;
};

function getDepartmentLabel(value: string, t: (key: TranslationKey) => string): string {
  const key = `department.${value}`;
  return hasTranslation(key) ? t(key) : value;
}

interface ColorOption {
  key: string;
  name: string;
  hex: string;
}

interface FilterPanelProps {
  categoryOptions: string[];
  selectedCategories: string[];
  selectedAudiences: string[];
  selectedColorKeys: string[];
  selectedSizeKeys: string[];
  selectedPrices: PriceValue[];
  colorOptions: ColorOption[];
  sizeOptions: string[];
  inStockOnly: boolean;
  hasActiveFilters: boolean;
  showHeader?: boolean;
  onToggleCategory: (value: string) => void;
  onToggleAudience: (value: string) => void;
  onToggleColor: (key: string) => void;
  onToggleSize: (key: string) => void;
  onTogglePrice: (value: PriceValue) => void;
  onToggleInStock: () => void;
  onClear: () => void;
}

interface FilterDropdownProps {
  title: string;
  selectedCount: number;
  children: React.ReactNode;
}

const FilterDropdown: React.FC<FilterDropdownProps> = ({
  title,
  selectedCount,
  children,
}) => {
  const [open, setOpen] = useState(false);
  const contentId = useId();

  return (
    <div className="mt-1.5 border-t border-stone-100 pt-1.5 first:mt-0 first:border-t-0 first:pt-0">
      <h3>
        <button
          type="button"
          aria-expanded={open}
          aria-controls={contentId}
          onClick={() => setOpen((current) => !current)}
          className={`flex w-full items-center justify-between gap-2 rounded-xl px-2 py-2 text-left transition ${
            open ? 'bg-stone-100' : 'hover:bg-stone-50'
          }`}
        >
          <span className="flex min-w-0 items-center gap-1.5 text-[10px] font-extrabold uppercase tracking-[0.16em] text-stone-500">
            <span className="truncate">{title}</span>
            {selectedCount > 0 && (
              <span className="inline-flex h-4 min-w-[16px] shrink-0 items-center justify-center rounded-full bg-brand-black px-1 text-[9px] font-extrabold tracking-normal text-brand-volt">
                {selectedCount}
              </span>
            )}
          </span>
          <ChevronDown
            className={`h-3.5 w-3.5 shrink-0 text-stone-400 transition-transform ${
              open ? 'rotate-180' : ''
            }`}
            aria-hidden="true"
          />
        </button>
      </h3>
      {open && (
        <div id={contentId} className="mt-1.5 space-y-0.5 px-0.5 pb-1">
          {children}
        </div>
      )}
    </div>
  );
};

interface CheckOptionProps {
  checked: boolean;
  label: string;
  swatchHex?: string;
  onToggle: () => void;
}

const CheckOption: React.FC<CheckOptionProps> = ({
  checked,
  label,
  swatchHex,
  onToggle,
}) => (
  <label
    className={`flex cursor-pointer items-center gap-2.5 rounded-lg px-2 py-1.5 text-xs font-bold transition ${
      checked
        ? 'bg-stone-100 text-brand-black'
        : 'text-stone-600 hover:bg-stone-50 hover:text-brand-black'
    }`}
  >
    <input
      type="checkbox"
      checked={checked}
      onChange={onToggle}
      className="peer sr-only"
    />
    <span
      aria-hidden="true"
      className={`inline-flex h-4 w-4 shrink-0 items-center justify-center rounded border transition peer-focus-visible:ring-2 peer-focus-visible:ring-brand-volt/60 peer-focus-visible:ring-offset-1 ${
        checked
          ? 'border-brand-black bg-brand-black text-brand-volt'
          : 'border-stone-300 bg-white text-transparent'
      }`}
    >
      <Check className="h-3 w-3" strokeWidth={3} />
    </span>
    {swatchHex && (
      <span
        className="h-3.5 w-3.5 shrink-0 rounded-full border border-stone-300"
        style={{ backgroundColor: swatchHex }}
        aria-hidden="true"
      />
    )}
    <span className="min-w-0 flex-1 truncate">{label}</span>
  </label>
);

const FilterPanel: React.FC<FilterPanelProps> = ({
  categoryOptions,
  selectedCategories,
  selectedAudiences,
  selectedColorKeys,
  selectedSizeKeys,
  selectedPrices,
  colorOptions,
  sizeOptions,
  inStockOnly,
  hasActiveFilters,
  showHeader = true,
  onToggleCategory,
  onToggleAudience,
  onToggleColor,
  onToggleSize,
  onTogglePrice,
  onToggleInStock,
  onClear,
}) => {
  const { t } = useLanguage();
  const isCategorySelected = (value: string) =>
    selectedCategories.some((item) => item.toLowerCase() === value.toLowerCase());
  const isAudienceSelected = (value: string) =>
    selectedAudiences.some((item) => item.toLowerCase() === value.toLowerCase());

  return (
    <div className="rounded-2xl border border-stone-200 bg-white p-4 shadow-sm sm:p-5">
      {showHeader && (
        <div className="flex items-center justify-between gap-2">
          <h2 className="flex items-center gap-2 text-sm font-black tracking-tight text-brand-black">
            <SlidersHorizontal className="h-4 w-4 text-brand-orange" aria-hidden="true" />
            {t('catalog.filters')}
          </h2>
          {hasActiveFilters && (
            <button
              type="button"
              onClick={onClear}
              className="text-[11px] font-extrabold text-stone-500 underline-offset-2 transition hover:text-brand-orange hover:underline"
            >
              {t('catalog.clearFilters')}
            </button>
          )}
        </div>
      )}

      <div className={showHeader ? 'mt-3' : ''}>
        <FilterDropdown
          title={t('catalog.productNature')}
          selectedCount={selectedCategories.length}
        >
          <div className="max-h-60 space-y-0.5 overflow-y-auto pr-0.5">
            {categoryOptions.map((value) => (
              <CheckOption
                key={value}
                checked={isCategorySelected(value)}
                label={getCategoryLabel(value, t)}
                onToggle={() => onToggleCategory(value)}
              />
            ))}
          </div>
        </FilterDropdown>

        <FilterDropdown title={t('catalog.gender')} selectedCount={selectedAudiences.length}>
          {GENDERS.map((item) => (
            <CheckOption
              key={item.value}
              checked={isAudienceSelected(item.value)}
              label={t(item.key)}
              onToggle={() => onToggleAudience(item.value)}
            />
          ))}
        </FilterDropdown>

        <FilterDropdown title={t('catalog.color')} selectedCount={selectedColorKeys.length}>
          <div className="max-h-52 space-y-0.5 overflow-y-auto pr-0.5">
            {colorOptions.map((option) => (
              <CheckOption
                key={option.key}
                checked={selectedColorKeys.includes(option.key)}
                label={option.name}
                swatchHex={option.hex}
                onToggle={() => onToggleColor(option.key)}
              />
            ))}
          </div>
        </FilterDropdown>

        <FilterDropdown title={t('catalog.size')} selectedCount={selectedSizeKeys.length}>
          {sizeOptions.map((option) => (
            <CheckOption
              key={option}
              checked={selectedSizeKeys.includes(normalizeSizeKey(option))}
              label={option}
              onToggle={() => onToggleSize(normalizeSizeKey(option))}
            />
          ))}
        </FilterDropdown>

        <FilterDropdown title={t('catalog.price')} selectedCount={selectedPrices.length}>
          {PRICE_RANGES.map((range) => (
            <CheckOption
              key={range.value}
              checked={selectedPrices.includes(range.value)}
              label={t(range.key)}
              onToggle={() => onTogglePrice(range.value)}
            />
          ))}
        </FilterDropdown>
      </div>

      <div className="mt-3 border-t border-stone-100 pt-3">
        <button
          type="button"
          role="switch"
          aria-checked={inStockOnly}
          onClick={onToggleInStock}
          className="flex w-full items-center justify-between gap-3 rounded-xl border border-stone-200 bg-white px-3 py-2.5 text-left text-xs font-bold text-brand-black transition hover:border-brand-black"
        >
          <span>{t('catalog.inStockOnly')}</span>
          <span
            aria-hidden="true"
            className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition ${
              inStockOnly ? 'bg-brand-black' : 'bg-stone-300'
            }`}
          >
            <span
              className={`h-3.5 w-3.5 rounded-full transition ${
                inStockOnly
                  ? 'translate-x-[18px] bg-brand-volt'
                  : 'translate-x-[3px] bg-white'
              }`}
            />
          </span>
        </button>
      </div>
    </div>
  );
};

interface CatalogProductCardProps {
  product: Product;
  isFavorite: boolean;
  onAddToBag: (product: Product) => void;
  onToggleFavorite: (product: Product) => void;
}

const CatalogProductCard: React.FC<CatalogProductCardProps> = ({
  product,
  isFavorite,
  onAddToBag,
  onToggleFavorite,
}) => {
  const { language, t } = useLanguage();
  const navigate = useNavigate();

  const variants = product.variants || [];
  const totalStock = getTotalStock(product);
  const firstAvailable = variants.find((variant) => variant.stock_quantity > 0);
  const displayName = getLocalizedProductName(product, language);
  const fallbackImage = placeholderImage(product.name);
  const image =
    variants.find((variant) => variant.stock_quantity > 0 && variant.image_url)?.image_url ||
    variants.find((variant) => variant.image_url)?.image_url ||
    fallbackImage;
  const colors = Array.from(
    new Map(variants.map((variant) => [variant.color, variant.color_hex])).entries()
  );
  const categoryLabel = getCategoryLabel(product.category, t);
  const colorLabel = colors.map(([colorName]) => colorName).join(', ') || '—';

  return (
    <article
      onClick={(event) => {
        const target = event.target as HTMLElement;
        if (target.closest('button, a')) return;
        navigate(`/product/${product.id}`);
      }}
      className="group flex h-full cursor-pointer flex-col overflow-hidden rounded-xl border border-stone-200 bg-white transition duration-300 hover:-translate-y-0.5 hover:border-brand-black/20 hover:shadow-lg"
    >
      <div className="relative aspect-square overflow-hidden bg-stone-100">
        <Link
          to={`/product/${product.id}`}
          aria-label={`${t('home.viewDetails')}: ${displayName}`}
          className="block h-full w-full"
        >
          <img
            src={image}
            alt={displayName}
            loading="lazy"
            onError={(event) => handleImageError(event, fallbackImage)}
            className="h-full w-full object-cover transition duration-500 group-hover:scale-105"
          />
        </Link>

        <div className="pointer-events-none absolute left-1.5 top-1.5 flex max-w-[calc(100%-0.75rem)] flex-col items-start gap-1 sm:left-2 sm:top-2">
          {totalStock <= 0 ? (
            <span className="rounded-full bg-brand-black px-2 py-0.5 text-[8px] font-extrabold uppercase tracking-wide text-white shadow-sm sm:text-[9px]">
              {t('stock.out')}
            </span>
          ) : totalStock <= 3 ? (
            <span className="inline-flex items-center gap-1 rounded-full bg-amber-400 px-2 py-0.5 text-[8px] font-extrabold leading-snug text-brand-black shadow-sm sm:text-[9px]">
              <Flame className="h-2.5 w-2.5 shrink-0" aria-hidden="true" />
              {t('stock.low', { count: totalStock })}
            </span>
          ) : null}
        </div>
      </div>

      <div className="flex flex-1 flex-col p-2.5 sm:p-3">
        <div className="flex items-center justify-between gap-2 text-[8px] font-extrabold uppercase tracking-wider text-stone-400 sm:text-[9px]">
          <span
            className="min-w-0 flex-1 truncate text-left"
            title={`${categoryLabel} --- ${colorLabel}`}
          >
            {categoryLabel} <span className="text-stone-300">---</span> {colorLabel}
          </span>
          {colors.length > 0 && (
              <div className="flex items-center -space-x-1">
                {colors.slice(0, 4).map(([colorName, hex]) => (
                  <span
                    key={colorName}
                    title={colorName}
                    style={{ backgroundColor: hex || '#D6D3D1' }}
                    className="h-3 w-3 rounded-full border border-stone-300 ring-1 ring-white sm:h-3.5 sm:w-3.5"
                  />
                ))}
                {colors.length > 4 && (
                  <span className="flex h-3 min-w-[12px] items-center justify-center rounded-full bg-stone-200 px-0.5 text-[7px] font-extrabold text-stone-600 ring-1 ring-white sm:h-3.5 sm:min-w-[14px]">
                    +{colors.length - 4}
                  </span>
                )}
              </div>
            )}
        </div>

        <Link to={`/product/${product.id}`} className="mt-1">
          <h3 className="line-clamp-2 text-xs font-black leading-snug tracking-tight text-brand-black transition group-hover:text-brand-orange sm:text-[13px]">
            {displayName}
          </h3>
        </Link>

        <div className="mt-auto pt-2">
          <span className="whitespace-nowrap text-[13px] font-black text-brand-black sm:text-sm">
            ${Number(product.base_price).toFixed(2)}
          </span>

          <div className="mt-2.5 flex items-center gap-1.5">
            <button
              type="button"
              onClick={(event) => {
                event.stopPropagation();
                onAddToBag(product);
              }}
              disabled={!firstAvailable}
              className="inline-flex h-8 min-w-0 flex-1 items-center justify-center gap-1 rounded-lg bg-brand-black px-1.5 text-[10px] font-extrabold text-white transition hover:bg-brand-slate disabled:cursor-not-allowed disabled:bg-stone-200 disabled:text-stone-400 sm:h-9 sm:gap-1.5 sm:px-2.5 sm:text-[11px]"
            >
              <ShoppingBag
                className="h-3 w-3 shrink-0 text-brand-volt sm:h-3.5 sm:w-3.5"
                aria-hidden="true"
              />
              <span className="truncate">
                {firstAvailable ? t('home.addToBag') : t('stock.out')}
              </span>
            </button>

            <button
              type="button"
              onClick={(event) => {
                event.stopPropagation();
                onToggleFavorite(product);
              }}
              title={isFavorite ? t('favorite.remove') : t('favorite.add')}
              aria-label={`${isFavorite ? t('favorite.remove') : t('favorite.add')}: ${displayName}`}
              aria-pressed={isFavorite}
              className={`inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border transition sm:h-9 sm:w-9 ${
                isFavorite
                  ? 'border-red-200 bg-red-50 text-red-600 hover:border-red-300 hover:bg-red-100'
                  : 'border-stone-200 bg-white text-brand-black hover:border-brand-black hover:bg-stone-50'
              }`}
            >
              <Heart
                className={`h-3.5 w-3.5 sm:h-4 sm:w-4 ${isFavorite ? 'fill-current' : ''}`}
                aria-hidden="true"
              />
            </button>
          </div>
        </div>
      </div>
    </article>
  );
};

export const Catalog: React.FC = () => {
  const { t } = useLanguage();
  const [searchParams, setSearchParams] = useSearchParams();
  const addItem = useCartStore((s) => s.addItem);
  const favoriteIds = useFavoritesStore((s) => s.productIds);
  const toggleFavorite = useFavoritesStore((s) => s.toggleFavorite);

  const rawDepartment = (searchParams.get('department') || '').trim().toUpperCase();
  const department = rawDepartment === 'ALL' ? '' : rawDepartment;

  const rawAudience = (searchParams.get('audience') || '').trim();
  const selectedAudiences = useMemo(() => {
    const seen = new Set<string>();
    const result: string[] = [];
    for (const value of splitList(rawAudience)) {
      const canonical =
        GENDERS.find((item) => item.value.toLowerCase() === value.toLowerCase())?.value ||
        value;
      const key = canonical.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      result.push(canonical);
    }
    return result;
  }, [rawAudience]);

  const rawCategory = (searchParams.get('category') || '').trim();
  const matchedCategory = ALL_PRODUCT_NATURES.find(
    (item) => item.toLowerCase() === rawCategory.toLowerCase()
  );
  const singleCategory =
    rawCategory && rawCategory.toLowerCase() !== 'all'
      ? matchedCategory || rawCategory
      : '';

  const categoryGroup = (searchParams.get('categories') || '').trim();
  const selectedCategories = useMemo(() => {
    const combined = categoryGroup
      ? splitList(categoryGroup)
      : singleCategory
        ? [singleCategory]
        : [];
    const seen = new Set<string>();
    const result: string[] = [];
    for (const value of combined) {
      const key = value.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      const canonical = ALL_PRODUCT_NATURES.find(
        (item) => item.toLowerCase() === key
      );
      result.push(canonical || value);
    }
    return result;
  }, [categoryGroup, singleCategory]);

  const qParam = (searchParams.get('q') || '').trim();
  const rawSort = searchParams.get('sort') || '';
  const sortValue: SortValue = SORT_OPTIONS.some((option) => option.value === rawSort)
    ? (rawSort as SortValue)
    : 'featured';
  const inStockOnly = searchParams.get('inStock') === 'true';

  const rawColor = (searchParams.get('color') || '').trim();
  const selectedColorKeys = useMemo(
    () => Array.from(new Set(splitList(rawColor).map(normalizeColorKey))),
    [rawColor]
  );
  const rawSize = (searchParams.get('size') || '').trim();
  const selectedSizeKeys = useMemo(
    () => Array.from(new Set(splitList(rawSize).map(normalizeSizeKey))),
    [rawSize]
  );
  const rawPrice = (searchParams.get('price') || '').trim();
  const selectedPrices = useMemo<PriceValue[]>(() => {
    const seen = new Set<string>();
    const result: PriceValue[] = [];
    for (const value of splitList(rawPrice)) {
      const matched = PRICE_RANGES.find((range) => range.value === value);
      if (matched && !seen.has(matched.value)) {
        seen.add(matched.value);
        result.push(matched.value);
      }
    }
    return result;
  }, [rawPrice]);
  const selectedPriceRanges = useMemo(
    () => PRICE_RANGES.filter((range) => selectedPrices.includes(range.value)),
    [selectedPrices]
  );

  const updateParams = useCallback(
    (
      mutate: (params: URLSearchParams) => void,
      options?: { replace?: boolean }
    ) => {
      setSearchParams((prev) => {
        const next = new URLSearchParams(prev);
        mutate(next);
        return next;
      }, options);
    },
    [setSearchParams]
  );

  /* Debounced keyword search kept in sync with the URL `q` param. */
  const [searchInput, setSearchInput] = useState(qParam);

  useEffect(() => {
    setSearchInput((current) => (current.trim() === qParam ? current : qParam));
  }, [qParam]);

  useEffect(() => {
    const trimmed = searchInput.trim();
    if (trimmed === qParam) return;
    const timer = window.setTimeout(() => {
      updateParams(
        (params) => {
          if (trimmed) params.set('q', trimmed);
          else params.delete('q');
        },
        { replace: true }
      );
    }, 350);
    return () => window.clearTimeout(timer);
  }, [searchInput, qParam, updateParams]);

  const handleClearSearch = useCallback(() => {
    setSearchInput('');
    updateParams((params) => {
      params.delete('q');
    }, { replace: true });
  }, [updateParams]);

  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [apiFailed, setApiFailed] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);

  const [filtersOpen, setFiltersOpen] = useState(false);
  const [sizeGuideOpen, setSizeGuideOpen] = useState(false);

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

    const fetchFilters = {
      department: department || undefined,
      category: selectedCategories.length === 1 ? selectedCategories[0] : undefined,
      categories: selectedCategories.length > 1 ? selectedCategories : undefined,
      audience: selectedAudiences.length > 0 ? selectedAudiences.join(',') : undefined,
      search: qParam || undefined,
    };

    async function load() {
      setLoading(true);
      setApiFailed(false);
      try {
        const data = await api.getProducts(fetchFilters);
        if (cancelled) return;
        setProducts(data);
      } catch {
        if (cancelled) return;
        setProducts(getFallbackProducts(fetchFilters));
        setApiFailed(true);
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    load();
    return () => {
      cancelled = true;
    };
  }, [department, selectedCategories, selectedAudiences, qParam, reloadKey]);

  const colorOptions = useMemo<ColorOption[]>(() => {
    const map = new Map<string, ColorOption>();
    products.forEach((product) => {
      (product.variants || []).forEach((variant) => {
        const name = (variant.color || '').trim();
        if (!name) return;
        const key = normalizeColorKey(name);
        const existing = map.get(key);
        if (!existing) {
          map.set(key, {
            key,
            name,
            hex: (variant.color_hex || '').trim() || '#D6D3D1',
          });
        } else if ((!existing.hex || existing.hex === '#D6D3D1') && variant.color_hex) {
          existing.hex = variant.color_hex;
        }
      });
    });
    return Array.from(map.values()).sort((a, b) => a.name.localeCompare(b.name));
  }, [products]);

  const sizeOptions = useMemo<string[]>(() => {
    const map = new Map<string, string>();
    products.forEach((product) => {
      (product.variants || []).forEach((variant) => {
        const size = (variant.size || '').trim();
        if (!size) return;
        const key = normalizeSizeKey(size);
        if (!map.has(key)) map.set(key, size);
      });
    });
    return Array.from(map.values()).sort(
      (a, b) => getSizeRank(a) - getSizeRank(b) || a.localeCompare(b)
    );
  }, [products]);

  const visibleProducts = useMemo(() => {
    const colorKeySet = new Set(selectedColorKeys);
    const sizeKeySet = new Set(selectedSizeKeys);
    const base = products.filter((product) => {
      if (selectedPriceRanges.length > 0) {
        const price = Number(product.base_price);
        const matchesPrice = selectedPriceRanges.some(
          (range) => price >= range.min && price < range.max
        );
        if (!matchesPrice) return false;
      }
      if (colorKeySet.size > 0 || sizeKeySet.size > 0) {
        const hasVariant = (product.variants || []).some((variant) => {
          const colorOk =
            colorKeySet.size === 0 || colorKeySet.has(normalizeColorKey(variant.color));
          const sizeOk =
            sizeKeySet.size === 0 || sizeKeySet.has(normalizeSizeKey(variant.size));
          return colorOk && sizeOk;
        });
        if (!hasVariant) return false;
      }
      if (inStockOnly && getTotalStock(product) <= 0) return false;
      return true;
    });

    if (sortValue === 'price_asc') {
      return [...base].sort((a, b) => Number(a.base_price) - Number(b.base_price));
    }
    if (sortValue === 'price_desc') {
      return [...base].sort((a, b) => Number(b.base_price) - Number(a.base_price));
    }
    if (sortValue === 'newest') {
      return [...base].sort(
        (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
      );
    }
    return base;
  }, [
    products,
    inStockOnly,
    sortValue,
    selectedColorKeys,
    selectedSizeKeys,
    selectedPriceRanges,
  ]);

  const productNatureOptions = useMemo(
    () => getProductNaturesForDepartment(department),
    [department]
  );

  const handleDepartmentChange = useCallback(
    (next: string) => {
      const allowed = new Set(
        getProductNaturesForDepartment(next).map((item) => item.toLowerCase())
      );
      const remaining = selectedCategories.filter((item) =>
        allowed.has(item.toLowerCase())
      );
      updateParams((params) => {
        if (next) params.set('department', next);
        else params.delete('department');
        params.delete('category');
        params.delete('categories');
        if (remaining.length === 1) params.set('category', remaining[0]);
        else if (remaining.length > 1) params.set('categories', remaining.join(','));
      });
    },
    [selectedCategories, updateParams]
  );

  const handleToggleAudience = useCallback(
    (value: string) => {
      const key = value.toLowerCase();
      const exists = selectedAudiences.some((item) => item.toLowerCase() === key);
      const next = exists
        ? selectedAudiences.filter((item) => item.toLowerCase() !== key)
        : [...selectedAudiences, value];
      updateParams((params) => {
        if (next.length > 0) params.set('audience', next.join(','));
        else params.delete('audience');
      });
    },
    [selectedAudiences, updateParams]
  );

  const handleToggleColor = useCallback(
    (key: string) => {
      updateParams((params) => {
        const tokens = splitList(params.get('color') || '');
        const keys = tokens.map(normalizeColorKey);
        const next = keys.includes(key)
          ? tokens.filter((_, index) => keys[index] !== key)
          : [
              ...tokens,
              colorOptions.find((option) => option.key === key)?.name || key,
            ];
        if (next.length > 0) params.set('color', next.join(','));
        else params.delete('color');
      });
    },
    [colorOptions, updateParams]
  );

  const handleToggleSize = useCallback(
    (key: string) => {
      updateParams((params) => {
        const tokens = splitList(params.get('size') || '');
        const keys = tokens.map(normalizeSizeKey);
        const next = keys.includes(key)
          ? tokens.filter((_, index) => keys[index] !== key)
          : [
              ...tokens,
              sizeOptions.find((option) => normalizeSizeKey(option) === key) || key,
            ];
        if (next.length > 0) params.set('size', next.join(','));
        else params.delete('size');
      });
    },
    [sizeOptions, updateParams]
  );

  const handleTogglePrice = useCallback(
    (value: PriceValue) => {
      updateParams((params) => {
        const tokens = Array.from(
          new Set(
            splitList(params.get('price') || '').filter((token) =>
              PRICE_RANGES.some((range) => range.value === token)
            )
          )
        );
        const next = tokens.includes(value)
          ? tokens.filter((token) => token !== value)
          : [...tokens, value];
        if (next.length > 0) params.set('price', next.join(','));
        else params.delete('price');
      });
    },
    [updateParams]
  );

  const handleToggleCategory = useCallback(
    (value: string) => {
      const key = value.toLowerCase();
      const exists = selectedCategories.some((item) => item.toLowerCase() === key);
      const next = exists
        ? selectedCategories.filter((item) => item.toLowerCase() !== key)
        : [...selectedCategories, value];
      updateParams((params) => {
        params.delete('category');
        params.delete('categories');
        if (next.length === 1) params.set('category', next[0]);
        else if (next.length > 1) params.set('categories', next.join(','));
      });
    },
    [selectedCategories, updateParams]
  );

  const handleSortChange = useCallback(
    (event: React.ChangeEvent<HTMLSelectElement>) => {
      const next = event.target.value;
      updateParams((params) => {
        if (next === 'featured') params.delete('sort');
        else params.set('sort', next);
      });
    },
    [updateParams]
  );

  const handleToggleInStock = useCallback(() => {
    updateParams((params) => {
      if (params.get('inStock') === 'true') params.delete('inStock');
      else params.set('inStock', 'true');
    });
  }, [updateParams]);

  const clearFilters = useCallback(() => {
    setSearchInput('');
    updateParams((params) => {
      params.delete('category');
      params.delete('categories');
      params.delete('department');
      params.delete('audience');
      params.delete('color');
      params.delete('size');
      params.delete('price');
      params.delete('q');
      params.delete('inStock');
    });
  }, [updateParams]);

  const handleAddToBag = useCallback(
    (product: Product) => {
      const variant = (product.variants || []).find((item) => item.stock_quantity > 0);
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
    },
    [addItem, showToast, t]
  );

  const handleToggleFavorite = useCallback(
    (product: Product) => {
      const added = toggleFavorite(product.id);
      showToast(added ? t('favorite.added') : t('favorite.removed'));
    },
    [showToast, t, toggleFavorite]
  );

  useEffect(() => {
    if (!filtersOpen) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setFiltersOpen(false);
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [filtersOpen]);

  const activeChips: Array<{
    key: string;
    label: string;
    onRemove: () => void;
  }> = [];

  if (department) {
    activeChips.push({
      key: 'department',
      label: `${t('catalog.department')}: ${getDepartmentLabel(department, t)}`,
      onRemove: () => handleDepartmentChange(''),
    });
  }
  selectedCategories.forEach((selectedCategory) => {
    activeChips.push({
      key: `category-${selectedCategory}`,
      label: `${t('catalog.productNature')}: ${getCategoryLabel(selectedCategory, t)}`,
      onRemove: () => handleToggleCategory(selectedCategory),
    });
  });
  selectedAudiences.forEach((selectedAudience) => {
    activeChips.push({
      key: `audience-${selectedAudience}`,
      label: `${t('catalog.gender')}: ${getAudienceLabel(selectedAudience, t)}`,
      onRemove: () => handleToggleAudience(selectedAudience),
    });
  });
  selectedColorKeys.forEach((key) => {
    const fallback =
      splitList(rawColor).find((token) => normalizeColorKey(token) === key) || key;
    const colorLabel = colorOptions.find((option) => option.key === key)?.name || fallback;
    activeChips.push({
      key: `color-${key}`,
      label: `${t('catalog.color')}: ${colorLabel}`,
      onRemove: () => handleToggleColor(key),
    });
  });
  selectedSizeKeys.forEach((key) => {
    const fallback =
      splitList(rawSize).find((token) => normalizeSizeKey(token) === key) || key;
    const sizeLabel = sizeOptions.find((option) => normalizeSizeKey(option) === key) || fallback;
    activeChips.push({
      key: `size-${key}`,
      label: `${t('catalog.size')}: ${sizeLabel}`,
      onRemove: () => handleToggleSize(key),
    });
  });
  selectedPrices.forEach((value) => {
    activeChips.push({
      key: `price-${value}`,
      label: `${t('catalog.price')}: ${getPriceLabel(value, t)}`,
      onRemove: () => handleTogglePrice(value),
    });
  });
  if (qParam) {
    activeChips.push({
      key: 'search',
      label: t('catalog.searchChip', { query: qParam }),
      onRemove: handleClearSearch,
    });
  }
  if (inStockOnly) {
    activeChips.push({
      key: 'inStock',
      label: t('catalog.inStockOnly'),
      onRemove: handleToggleInStock,
    });
  }

  const hasActiveFilters = activeChips.length > 0;

  return (
    <div className="min-h-[70vh] w-full bg-stone-50/60">
      <div className="mx-auto w-full max-w-[1600px] px-4 py-8 sm:px-6 sm:py-10 lg:px-8 xl:px-12">
        {/* Header */}
        <div className="max-w-2xl">
          <h1 className="mt-2 text-3xl font-black tracking-tight text-brand-black sm:text-4xl">
            {t('catalog.title')}
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-stone-500 sm:text-base">
            {t('catalog.subtitle')}
          </p>
        </div>

        {/* Department bar (top-level filter) */}
        <div className="mt-5">
          <p className="text-[10px] font-extrabold uppercase tracking-[0.16em] text-stone-400">
            {t('catalog.department')}
          </p>
          <div
            role="group"
            aria-label={t('catalog.department')}
            className="no-scrollbar -mx-4 mt-2 flex gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:px-0"
          >
            {DEPARTMENTS.map((item) => {
              const active = department === item.value;
              return (
                <button
                  key={item.value || 'all-departments'}
                  type="button"
                  onClick={() => handleDepartmentChange(item.value)}
                  aria-pressed={active}
                  className={`shrink-0 whitespace-nowrap rounded-full border px-3.5 py-2 text-[11px] font-extrabold tracking-tight transition sm:text-xs ${
                    active
                      ? 'border-brand-black bg-brand-black text-brand-volt shadow-sm'
                      : 'border-stone-200 bg-white text-stone-600 hover:border-brand-black hover:text-brand-black'
                  }`}
                >
                  {t(item.key)}
                </button>
              );
            })}
          </div>
        </div>

        {/* Active filter chips + Clear filters */}
        {hasActiveFilters && (
          <div
            className="mt-4 flex flex-wrap items-center gap-2"
            aria-label={t('catalog.activeFilters')}
          >
            {activeChips.map((chip) => (
              <button
                key={chip.key}
                type="button"
                onClick={chip.onRemove}
                aria-label={`${t('catalog.removeFilter')}: ${chip.label}`}
                className="inline-flex items-center gap-1.5 rounded-full border border-brand-black bg-brand-black py-1.5 pl-3 pr-2 text-[11px] font-extrabold text-white shadow-sm transition hover:bg-brand-slate"
              >
                <span>{chip.label}</span>
                <X className="h-3 w-3 text-stone-300" aria-hidden="true" />
              </button>
            ))}
            <button
              type="button"
              onClick={clearFilters}
              className="rounded-full border border-stone-200 bg-white px-3 py-1.5 text-[11px] font-extrabold text-brand-black shadow-sm transition hover:border-brand-orange hover:text-brand-orange"
            >
              {t('catalog.clearFilters')}
            </button>
          </div>
        )}

        <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-[240px_minmax(0,1fr)] xl:grid-cols-[260px_minmax(0,1fr)]">
          {/* Desktop filter sidebar */}
          <aside className="hidden lg:block" aria-label={t('catalog.filters')}>
            <div className="lg:sticky lg:top-24">
              <FilterPanel
                categoryOptions={productNatureOptions}
                selectedCategories={selectedCategories}
                selectedAudiences={selectedAudiences}
                selectedColorKeys={selectedColorKeys}
                selectedSizeKeys={selectedSizeKeys}
                selectedPrices={selectedPrices}
                colorOptions={colorOptions}
                sizeOptions={sizeOptions}
                inStockOnly={inStockOnly}
                hasActiveFilters={hasActiveFilters}
                onToggleCategory={handleToggleCategory}
                onToggleAudience={handleToggleAudience}
                onToggleColor={handleToggleColor}
                onToggleSize={handleToggleSize}
                onTogglePrice={handleTogglePrice}
                onToggleInStock={handleToggleInStock}
                onClear={clearFilters}
              />
            </div>
          </aside>

          <div className="min-w-0">
            {/* Search, sort & mobile filter trigger */}
            <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-center">
              <div className="relative flex-1">
                <Search
                  className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-stone-400"
                  aria-hidden="true"
                />
                <input
                  type="text"
                  value={searchInput}
                  onChange={(event) => setSearchInput(event.target.value)}
                  placeholder={t('catalog.searchPlaceholder')}
                  aria-label={t('catalog.searchPlaceholder')}
                  enterKeyHint="search"
                  className="h-11 w-full rounded-xl border border-stone-200 bg-white pl-9 pr-10 text-sm font-medium text-brand-black shadow-sm transition placeholder:text-stone-400 focus:border-brand-black focus:outline-none focus:ring-2 focus:ring-brand-volt/50"
                />
                {searchInput && (
                  <button
                    type="button"
                    onClick={handleClearSearch}
                    aria-label={t('nav.clearSearch')}
                    className="absolute right-2 top-1/2 inline-flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-full text-stone-400 transition hover:bg-stone-100 hover:text-brand-black"
                  >
                    <X className="h-4 w-4" aria-hidden="true" />
                  </button>
                )}
              </div>

              <div className="flex items-center gap-2">
                <div className="relative min-w-0 flex-1 sm:w-48 sm:flex-none">
                  <label htmlFor="catalog-sort" className="sr-only">
                    {t('catalog.sort')}
                  </label>
                  <select
                    id="catalog-sort"
                    value={sortValue}
                    onChange={handleSortChange}
                    className="h-11 w-full appearance-none rounded-xl border border-stone-200 bg-white pl-3 pr-9 text-xs font-extrabold text-brand-black shadow-sm transition focus:border-brand-black focus:outline-none focus:ring-2 focus:ring-brand-volt/50"
                  >
                    {SORT_OPTIONS.map((option) => (
                      <option key={option.value} value={option.value}>
                        {t(option.key)}
                      </option>
                    ))}
                  </select>
                  <ChevronDown
                    className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-stone-500"
                    aria-hidden="true"
                  />
                </div>

                <button
                  type="button"
                  onClick={() => setFiltersOpen(true)}
                  aria-haspopup="dialog"
                  className="inline-flex h-11 shrink-0 items-center justify-center gap-2 rounded-xl border border-stone-200 bg-white px-3.5 text-xs font-extrabold text-brand-black shadow-sm transition hover:border-brand-black lg:hidden"
                >
                  <SlidersHorizontal className="h-4 w-4" aria-hidden="true" />
                  {t('catalog.filters')}
                  {hasActiveFilters && (
                    <span className="inline-flex h-5 min-w-[20px] items-center justify-center rounded-full bg-brand-black px-1.5 text-[10px] font-extrabold text-brand-volt">
                      {activeChips.length}
                    </span>
                  )}
                </button>
              </div>
            </div>

            {/* Offline / fallback notice */}
            {apiFailed && !loading && (
              <div
                role="status"
                className="mb-5 flex flex-col gap-3 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs font-semibold leading-relaxed text-amber-900 sm:flex-row sm:items-center sm:justify-between"
              >
                <span className="flex items-start gap-2">
                  <RefreshCw
                    className="mt-0.5 h-3.5 w-3.5 shrink-0"
                    aria-hidden="true"
                  />
                  {t('catalog.offlineNotice')}
                </span>
                <button
                  type="button"
                  onClick={() => setReloadKey((key) => key + 1)}
                  className="inline-flex shrink-0 items-center justify-center gap-1.5 self-start rounded-full bg-brand-black px-3.5 py-2 text-[11px] font-extrabold text-brand-volt transition hover:bg-brand-slate sm:self-auto"
                >
                  <RefreshCw className="h-3 w-3" aria-hidden="true" />
                  {t('catalog.retry')}
                </button>
              </div>
            )}

            {loading ? (
              <div aria-busy="true" aria-live="polite">
                <span className="sr-only">{t('home.loadingProducts')}</span>
                <div className="grid grid-cols-2 gap-2.5 sm:gap-3 md:grid-cols-3 lg:grid-cols-4 lg:gap-4">
                  {Array.from({ length: 8 }).map((_, index) => (
                    <div
                      key={index}
                      className="overflow-hidden rounded-xl border border-stone-200 bg-white"
                    >
                      <div className="aspect-square w-full animate-pulse bg-stone-200" />
                      <div className="space-y-2 p-2.5 sm:p-3">
                        <div className="h-2 w-1/2 animate-pulse rounded-full bg-stone-200" />
                        <div className="h-2.5 w-4/5 animate-pulse rounded-full bg-stone-200" />
                        <div className="flex items-center justify-between pt-0.5">
                          <div className="h-3.5 w-10 animate-pulse rounded-full bg-stone-200" />
                          <div className="h-3 w-12 animate-pulse rounded-full bg-stone-200" />
                        </div>
                        <div className="flex items-center gap-1.5 pt-0.5">
                          <div className="h-8 flex-1 animate-pulse rounded-lg bg-stone-200 sm:h-9" />
                          <div className="h-8 w-8 shrink-0 animate-pulse rounded-lg bg-stone-200 sm:h-9 sm:w-9" />
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ) : visibleProducts.length === 0 ? (
              <div className="flex flex-col items-center rounded-3xl border border-dashed border-stone-300 bg-white px-5 py-14 text-center sm:px-6">
                <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-stone-100 text-stone-500">
                  <ShoppingBag className="h-6 w-6" aria-hidden="true" />
                </span>
                <h2 className="mt-4 text-lg font-black text-brand-black">
                  {t('catalog.noResults')}
                </h2>
                <button
                  type="button"
                  onClick={clearFilters}
                  className="mt-5 inline-flex items-center gap-1.5 rounded-full bg-brand-black px-5 py-2.5 text-xs font-extrabold text-brand-volt transition hover:bg-brand-slate"
                >
                  {t('catalog.clearFilters')}
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-2.5 sm:gap-3 md:grid-cols-3 lg:grid-cols-4 lg:gap-4">
                {visibleProducts.map((product) => (
                  <CatalogProductCard
                    key={product.id}
                    product={product}
                    isFavorite={favoriteIds.includes(product.id)}
                    onAddToBag={handleAddToBag}
                    onToggleFavorite={handleToggleFavorite}
                  />
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Compact local trust strip */}
        <section aria-label={t('trust.eyebrow')} className="mt-10 sm:mt-12">
          <div className="overflow-hidden rounded-3xl bg-brand-black text-white shadow-lg">
            <div className="grid gap-4 px-4 py-4 sm:grid-cols-2 sm:gap-5 sm:px-6 sm:py-5 lg:grid-cols-[1.1fr_1.1fr_auto] lg:items-center">
              <div className="flex items-start gap-3">
                <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-brand-orange text-white">
                  <Truck className="h-4 w-4" aria-hidden="true" />
                </span>
                <div className="min-w-0">
                  <p className="text-xs font-black tracking-tight text-white">
                    {t('trust.item3.title')}
                  </p>
                  <p className="mt-0.5 text-[11px] leading-relaxed text-stone-300 sm:text-xs">
                    {t('trust.item3.body')}
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-3">
                <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-brand-volt text-brand-black">
                  <QrCode className="h-4 w-4" aria-hidden="true" />
                </span>
                <div className="min-w-0">
                  <p className="text-xs font-black tracking-tight text-white">
                    {t('trust.item2.title')}
                  </p>
                  <p className="mt-0.5 text-[11px] leading-relaxed text-stone-300 sm:text-xs">
                    {t('trust.item2.body')}
                  </p>
                </div>
              </div>

              <div className="flex sm:col-span-2 lg:col-span-1 lg:justify-end">
                <button
                  type="button"
                  onClick={() => setSizeGuideOpen(true)}
                  className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-full bg-white px-4 text-xs font-extrabold text-brand-black transition hover:bg-brand-volt sm:w-auto"
                >
                  <Ruler className="h-4 w-4" aria-hidden="true" />
                  {t('footer.sizeGuide')}
                </button>
              </div>
            </div>
          </div>
        </section>
      </div>

      {/* Mobile slide-over filter drawer */}
      {filtersOpen && (
        <div
          className="fixed inset-0 z-[75] lg:hidden"
          role="dialog"
          aria-modal="true"
          aria-labelledby="mobile-filters-title"
        >
          <div
            className="absolute inset-0 bg-black/50 backdrop-blur-sm"
            aria-hidden="true"
            onClick={() => setFiltersOpen(false)}
          />
          <div className="absolute inset-y-0 right-0 flex w-[88%] max-w-sm flex-col bg-stone-50 shadow-2xl">
            <div className="flex items-center justify-between gap-3 border-b border-stone-200 bg-white px-4 py-3.5">
              <div>
                <p className="text-[10px] font-extrabold uppercase tracking-[0.2em] text-brand-orange">
                  KHMER PACE
                </p>
                <h2
                  id="mobile-filters-title"
                  className="text-base font-black tracking-tight text-brand-black"
                >
                  {t('catalog.filters')}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setFiltersOpen(false)}
                aria-label={t('catalog.closeFilters')}
                className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-stone-200 text-stone-500 transition hover:border-brand-black hover:text-brand-black"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-4">
              <FilterPanel
                categoryOptions={productNatureOptions}
                selectedCategories={selectedCategories}
                selectedAudiences={selectedAudiences}
                selectedColorKeys={selectedColorKeys}
                selectedSizeKeys={selectedSizeKeys}
                selectedPrices={selectedPrices}
                colorOptions={colorOptions}
                sizeOptions={sizeOptions}
                inStockOnly={inStockOnly}
                hasActiveFilters={hasActiveFilters}
                showHeader={false}
                onToggleCategory={handleToggleCategory}
                onToggleAudience={handleToggleAudience}
                onToggleColor={handleToggleColor}
                onToggleSize={handleToggleSize}
                onTogglePrice={handleTogglePrice}
                onToggleInStock={handleToggleInStock}
                onClear={clearFilters}
              />
            </div>

            <div className="flex items-center gap-2 border-t border-stone-200 bg-white p-4">
              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={clearFilters}
                  className="inline-flex h-11 shrink-0 items-center justify-center rounded-xl border border-stone-300 bg-white px-3.5 text-xs font-extrabold text-brand-black transition hover:border-brand-orange hover:text-brand-orange"
                >
                  {t('catalog.clearFilters')}
                </button>
              )}
              <button
                type="button"
                onClick={() => setFiltersOpen(false)}
                className="inline-flex h-11 flex-1 items-center justify-center rounded-xl bg-brand-black px-4 text-xs font-extrabold text-brand-volt transition hover:bg-brand-slate"
              >
                {t('catalog.showResults', { count: visibleProducts.length })}
              </button>
            </div>
          </div>
        </div>
      )}

      <SizeGuideModal
        isOpen={sizeGuideOpen}
        onClose={() => setSizeGuideOpen(false)}
        department="APPAREL"
        productName={t('sizeGuide.generalProduct')}
        sizeGuideJson={{}}
      />

      {toastMessage && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-5 left-1/2 z-[90] flex max-w-[calc(100vw-2rem)] -translate-x-1/2 items-center gap-2 rounded-full bg-brand-black px-4 py-2.5 text-xs font-extrabold text-white shadow-2xl ring-1 ring-white/10"
        >
          <Check className="h-4 w-4 shrink-0 text-brand-volt" aria-hidden="true" />
          <span>{toastMessage}</span>
        </div>
      )}
    </div>
  );
};
