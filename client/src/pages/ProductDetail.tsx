import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Feather,
  Footprints,
  Gauge,
  Heart,
  Layers,
  MapPin,
  Maximize2,
  Minus,
  Package,
  Plus,
  RefreshCw,
  RotateCcw,
  Ruler,
  ShieldCheck,
  ShoppingBag,
  Star,
  Truck,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { api } from '../services/api';
import { Product, ProductReview, ProductVariant } from '../types';
import { useCartStore } from '../store/cartStore';
import { useFavoritesStore } from '../store/favoritesStore';
import { SizeGuideModal } from '../components/SizeGuideModal';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import { hasTranslation, TranslationKey } from '../i18n';
import {
  getAudienceLabel,
  getCategoryLabel,
  getFallbackProducts,
  getLocalizedDescription,
  getLocalizedProductName,
  getTotalStock,
  LOW_STOCK_THRESHOLD,
} from '../lib/catalog';
import {
  buildSizeChartRows,
  deriveProductSpecs,
  formatSpecNumber,
  getColorways,
  getContrastText,
  getFitPercentagesWithLive,
  getFitProfile,
  getGalleryImages,
  getInitialSelection,
  getInitialSizeForColor,
  getPricing,
  getProductCardImage,
  getReviewSummaryWithLive,
  mergeCustomerReviews,
  pickRelatedProducts,
  type FitVerdict,
  type GalleryImage,
  type SizeChartRow,
} from '../lib/productDetail';

type TranslateFn = (key: TranslationKey, vars?: Record<string, string | number>) => string;

const FIT_META: Record<FitVerdict, { labelKey: TranslationKey }> = {
  true: { labelKey: 'product.fit.trueToSize' },
  small: { labelKey: 'product.fit.runsSmall' },
  large: { labelKey: 'product.fit.runsLarge' },
};

function getDepartmentLabel(department: string, t: TranslateFn): string {
  const key = `department.${department}`;
  return hasTranslation(key) ? t(key) : department;
}

function getMetricLabel(metric: string, t: TranslateFn): string {
  const key = `sizeGuide.metric.${metric}`;
  return hasTranslation(key) ? t(key) : metric.replace(/_/g, ' ');
}

interface ProductGalleryProps {
  images: GalleryImage[];
  activeIndex: number;
  onIndexChange: (index: number) => void;
  productName: string;
  selectedColor: string;
  soldOut: boolean;
  discountPct: number;
}

const ProductGallery: React.FC<ProductGalleryProps> = ({
  images,
  activeIndex,
  onIndexChange,
  productName,
  selectedColor,
  soldOut,
  discountPct,
}) => {
  const { t } = useLanguage();
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const [zoom, setZoom] = useState(1);
  const closeButtonRef = useRef<HTMLButtonElement>(null);

  const total = images.length;
  const safeIndex = total > 0 ? Math.min(Math.max(activeIndex, 0), total - 1) : 0;
  const current = images[safeIndex] || images[0];

  const goPrev = useCallback(() => {
    if (total <= 1) return;
    onIndexChange((safeIndex - 1 + total) % total);
    setZoom(1);
  }, [onIndexChange, safeIndex, total]);

  const goNext = useCallback(() => {
    if (total <= 1) return;
    onIndexChange((safeIndex + 1) % total);
    setZoom(1);
  }, [onIndexChange, safeIndex, total]);

  const openLightbox = () => {
    setZoom(1);
    setLightboxOpen(true);
  };

  const closeLightbox = useCallback(() => {
    setLightboxOpen(false);
    setZoom(1);
  }, []);

  useEffect(() => {
    if (!lightboxOpen) return;
    closeButtonRef.current?.focus();
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        closeLightbox();
      } else if (event.key === 'ArrowLeft') {
        event.preventDefault();
        goPrev();
      } else if (event.key === 'ArrowRight') {
        event.preventDefault();
        goNext();
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      document.body.style.overflow = previousOverflow;
    };
  }, [lightboxOpen, closeLightbox, goPrev, goNext]);

  if (!current) return null;

  const imageAlt = (image: GalleryImage, index: number) =>
    t('product.gallery.imageAlt', {
      name: productName,
      color: image.color || selectedColor,
      index: index + 1,
    });

  const zoomOut = () => setZoom((value) => Math.max(1, Number((value - 0.5).toFixed(1))));
  const zoomIn = () => setZoom((value) => Math.min(3, Number((value + 0.5).toFixed(1))));

  return (
    <>
      <div className="relative overflow-hidden rounded-3xl border border-stone-200 bg-stone-100">
        <button
          type="button"
          onClick={openLightbox}
          aria-label={t('product.gallery.openZoom')}
          className="group relative block aspect-square w-full cursor-zoom-in overflow-hidden bg-stone-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand-black"
        >
          <img
            src={current.url}
            alt={imageAlt(current, safeIndex)}
            className="h-full w-full object-cover transition duration-500 group-hover:scale-[1.03]"
          />
          <span className="pointer-events-none absolute inset-x-0 bottom-0 flex items-end justify-between gap-2 bg-gradient-to-t from-black/60 via-black/10 to-transparent px-4 pb-3.5 pt-12 text-white">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-black/45 px-2.5 py-1 text-[10px] font-extrabold uppercase tracking-wider backdrop-blur-sm">
              <Maximize2 className="h-3 w-3" aria-hidden="true" />
              {t('product.gallery.zoomIn')}
            </span>
            <span className="rounded-full bg-black/45 px-2.5 py-1 text-[10px] font-extrabold tabular-nums backdrop-blur-sm">
              {safeIndex + 1} / {total}
            </span>
          </span>
        </button>

        <div className="pointer-events-none absolute left-4 top-4 z-10 flex flex-col items-start gap-2">
          {soldOut ? (
            <span className="rounded-full bg-brand-black px-3 py-1.5 text-[10px] font-extrabold uppercase tracking-wider text-white shadow-sm">
              {t('stock.out')}
            </span>
          ) : null}
          {!soldOut && discountPct > 0 ? (
            <span className="rounded-full bg-brand-orange px-3 py-1.5 text-[10px] font-extrabold uppercase tracking-wider text-white shadow-sm">
              -{discountPct}% {t('product.sale')}
            </span>
          ) : null}
        </div>

        {total > 1 ? (
          <>
            <button
              type="button"
              onClick={goPrev}
              aria-label={t('product.gallery.previous')}
              className="absolute left-3 top-1/2 z-10 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full border border-stone-200 bg-white/90 text-brand-black shadow-sm backdrop-blur transition hover:bg-white"
            >
              <ChevronLeft className="h-4 w-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={goNext}
              aria-label={t('product.gallery.next')}
              className="absolute right-3 top-1/2 z-10 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full border border-stone-200 bg-white/90 text-brand-black shadow-sm backdrop-blur transition hover:bg-white"
            >
              <ChevronRight className="h-4 w-4" aria-hidden="true" />
            </button>
          </>
        ) : null}

        {total > 0 ? (
          <div
            role="group"
            aria-label={t('product.gallery.thumbnails')}
            className="no-scrollbar flex gap-2.5 overflow-x-auto border-t border-stone-200 bg-white p-3"
          >
            {images.map((image, index) => {
              const isActive = index === safeIndex;
              return (
                <button
                  key={`${image.url}-${index}`}
                  type="button"
                  onClick={() => {
                    onIndexChange(index);
                    setZoom(1);
                  }}
                  aria-label={imageAlt(image, index)}
                  aria-current={isActive ? 'true' : undefined}
                  className={`relative h-16 w-16 shrink-0 overflow-hidden rounded-xl border-2 bg-stone-100 transition sm:h-[74px] sm:w-[74px] ${
                    isActive
                      ? 'border-brand-black ring-2 ring-brand-volt/70 ring-offset-1'
                      : 'border-stone-200 opacity-75 hover:border-stone-400 hover:opacity-100'
                  }`}
                >
                  <img
                    src={image.url}
                    alt=""
                    aria-hidden="true"
                    loading="lazy"
                    className="h-full w-full object-cover"
                  />
                </button>
              );
            })}
          </div>
        ) : null}
      </div>

      {lightboxOpen ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={t('product.gallery.zoomIn')}
          className="fixed inset-0 z-[90] flex flex-col bg-black/95 text-white backdrop-blur-sm"
          onClick={(event) => {
            if (event.target === event.currentTarget) closeLightbox();
          }}
        >
          <div className="flex items-center justify-between gap-3 border-b border-white/10 px-4 py-3 sm:px-6">
            <div className="min-w-0">
              <p className="truncate text-sm font-extrabold text-white">{productName}</p>
              <p className="truncate text-[11px] text-stone-400">
                {current.color || selectedColor} · {safeIndex + 1} / {total}
              </p>
            </div>
            <div className="flex shrink-0 items-center gap-1.5">
              <button
                type="button"
                onClick={zoomOut}
                disabled={zoom <= 1}
                aria-label={t('product.gallery.zoomOut')}
                className="flex h-9 w-9 items-center justify-center rounded-full border border-white/15 bg-white/10 text-white transition hover:bg-white/20 disabled:cursor-not-allowed disabled:opacity-35"
              >
                <ZoomOut className="h-4 w-4" aria-hidden="true" />
              </button>
              <span className="w-12 text-center text-[11px] font-extrabold tabular-nums text-stone-200">
                {Math.round(zoom * 100)}%
              </span>
              <button
                type="button"
                onClick={zoomIn}
                disabled={zoom >= 3}
                aria-label={t('product.gallery.zoomIn')}
                className="flex h-9 w-9 items-center justify-center rounded-full border border-white/15 bg-white/10 text-white transition hover:bg-white/20 disabled:cursor-not-allowed disabled:opacity-35"
              >
                <ZoomIn className="h-4 w-4" aria-hidden="true" />
              </button>
              <button
                ref={closeButtonRef}
                type="button"
                onClick={closeLightbox}
                aria-label={t('product.gallery.closeZoom')}
                className="ml-1 flex h-10 w-10 items-center justify-center rounded-full bg-white text-brand-black transition hover:bg-brand-volt focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-volt focus-visible:ring-offset-2 focus-visible:ring-offset-black"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>
          </div>

          <div
            className="relative flex flex-1 items-center justify-center overflow-auto p-3 sm:p-6"
            onClick={(event) => {
              if (event.target === event.currentTarget) closeLightbox();
            }}
          >
            <img
              src={current.url}
              alt={imageAlt(current, safeIndex)}
              onDoubleClick={() => setZoom((value) => (value > 1 ? 1 : 2))}
              draggable={false}
              style={
                zoom === 1
                  ? { maxHeight: '76vh', maxWidth: '100%' }
                  : { width: `${zoom * 100}%`, maxWidth: 'none' }
              }
              className="h-auto shrink-0 rounded-2xl object-contain shadow-2xl transition-all duration-200"
            />
            {total > 1 ? (
              <>
                <button
                  type="button"
                  onClick={goPrev}
                  aria-label={t('product.gallery.previous')}
                  className="fixed left-3 top-1/2 z-10 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full border border-white/15 bg-black/50 text-white backdrop-blur transition hover:bg-black/75 sm:left-6"
                >
                  <ChevronLeft className="h-5 w-5" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={goNext}
                  aria-label={t('product.gallery.next')}
                  className="fixed right-3 top-1/2 z-10 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full border border-white/15 bg-black/50 text-white backdrop-blur transition hover:bg-black/75 sm:right-6"
                >
                  <ChevronRight className="h-5 w-5" aria-hidden="true" />
                </button>
              </>
            ) : null}
          </div>
        </div>
      ) : null}
    </>
  );
};

interface QuantitySelectorProps {
  value: number;
  max: number;
  disabled?: boolean;
  onChange: (next: number) => void;
}

const QuantitySelector: React.FC<QuantitySelectorProps> = ({
  value,
  max,
  disabled = false,
  onChange,
}) => {
  const { t } = useLanguage();
  const canDecrease = !disabled && value > 1;
  const canIncrease = !disabled && max > 0 && value < max;

  return (
    <div
      role="group"
      aria-label={t('product.quantity')}
      className="inline-flex h-[50px] items-center rounded-xl border border-stone-300 bg-white"
    >
      <button
        type="button"
        onClick={() => onChange(Math.max(1, value - 1))}
        disabled={!canDecrease}
        aria-label={t('product.decreaseQuantity')}
        className="flex h-full w-11 items-center justify-center rounded-l-xl text-brand-black transition hover:bg-stone-100 disabled:cursor-not-allowed disabled:text-stone-300"
      >
        <Minus className="h-4 w-4" aria-hidden="true" />
      </button>
      <span
        aria-live="polite"
        className="w-9 text-center text-sm font-extrabold tabular-nums text-brand-black"
      >
        {value}
      </span>
      <button
        type="button"
        onClick={() => onChange(Math.min(Math.max(1, max), value + 1))}
        disabled={!canIncrease}
        aria-label={t('product.increaseQuantity')}
        className="flex h-full w-11 items-center justify-center rounded-r-xl text-brand-black transition hover:bg-stone-100 disabled:cursor-not-allowed disabled:text-stone-300"
      >
        <Plus className="h-4 w-4" aria-hidden="true" />
      </button>
    </div>
  );
};

interface AccordionSectionData {
  id: string;
  title: string;
  body: string;
  icon: React.ReactNode;
}

interface AccordionProps {
  sections: AccordionSectionData[];
  openIds: string[];
  onToggle: (id: string) => void;
}

const Accordion: React.FC<AccordionProps> = ({ sections, openIds, onToggle }) => (
  <div className="overflow-hidden rounded-2xl border border-stone-200 bg-white">
    {sections.map((section, index) => {
      const open = openIds.includes(section.id);
      const triggerId = `accordion-trigger-${section.id}`;
      const panelId = `accordion-panel-${section.id}`;
      return (
        <div key={section.id} className={index > 0 ? 'border-t border-stone-200' : ''}>
          <h3>
            <button
              id={triggerId}
              type="button"
              aria-expanded={open}
              aria-controls={panelId}
              onClick={() => onToggle(section.id)}
              className="flex w-full items-center justify-between gap-4 px-4 py-4 text-left transition hover:bg-stone-50 sm:px-6"
            >
              <span className="flex items-center gap-3">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-stone-100 text-brand-black">
                  {section.icon}
                </span>
                <span className="text-sm font-extrabold text-brand-black sm:text-base">
                  {section.title}
                </span>
              </span>
              <ChevronDown
                className={`h-4 w-4 shrink-0 text-stone-500 transition-transform duration-200 ${
                  open ? 'rotate-180' : ''
                }`}
                aria-hidden="true"
              />
            </button>
          </h3>
          {open ? (
            <div
              id={panelId}
              role="region"
              aria-labelledby={triggerId}
              className="px-4 pb-5 sm:px-6 sm:pl-[4.5rem]"
            >
              <p className="text-sm leading-relaxed text-stone-600">{section.body}</p>
            </div>
          ) : null}
        </div>
      );
    })}
  </div>
);

interface RelatedProductsRowProps {
  products: Product[];
}

const RelatedProductsRow: React.FC<RelatedProductsRowProps> = ({ products }) => {
  const { language, t } = useLanguage();

  return (
    <section
      aria-labelledby="related-heading"
      className="rounded-2xl border border-stone-200 bg-white p-5 sm:p-6 lg:p-8"
    >
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2
            id="related-heading"
            className="text-2xl font-black tracking-tight text-brand-black sm:text-3xl"
          >
            {t('related.title')}
          </h2>
        </div>
        <Link
          to="/catalog"
          className="inline-flex items-center gap-1.5 rounded-full border border-stone-300 bg-white px-3.5 py-2 text-xs font-extrabold text-brand-black transition hover:border-brand-black"
        >
          {t('related.viewAll')}
          <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
        </Link>
      </div>

      {products.length === 0 ? (
        <div className="mt-6 flex flex-col items-center rounded-2xl border border-dashed border-stone-300 bg-stone-50/50 px-6 py-10 text-center">
          <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-stone-100 text-stone-500">
            <Package className="h-5 w-5" aria-hidden="true" />
          </span>
          <p className="mt-3 text-sm font-bold text-stone-600">{t('related.empty')}</p>
        </div>
      ) : (
        <div className="mt-6 grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-3 lg:grid-cols-5">
          {products.map((related) => {
            const name = getLocalizedProductName(related, language);
            const categoryLabel = getCategoryLabel(related.category, t);
            const colors = Array.from(
              new Map(
                (related.variants || []).map((variant) => [variant.color, variant.color_hex])
              ).keys()
            );
            const colorLabel = colors.join(', ') || '—';
            const pricing = getPricing(related, null);
            const hasStock = getTotalStock(related) > 0;

            return (
              <Link
                key={related.id}
                to={`/product/${related.id}`}
                className="group flex flex-col overflow-hidden rounded-2xl border border-stone-200 bg-white transition duration-300 hover:-translate-y-0.5 hover:border-brand-black/20 hover:shadow-lg focus:outline-none"
              >
                <div className="relative aspect-square overflow-hidden bg-stone-100">
                  <img
                    src={getProductCardImage(related)}
                    alt={name}
                    loading="lazy"
                    className="h-full w-full object-cover transition duration-500 group-hover:scale-105"
                  />
                  <div className="pointer-events-none absolute left-3 top-3 flex flex-col items-start gap-1.5">
                    {!hasStock ? (
                      <span className="rounded-full bg-brand-black px-2.5 py-1 text-[10px] font-extrabold uppercase tracking-wide text-white shadow-sm">
                        {t('stock.out')}
                      </span>
                    ) : null}
                    {hasStock && pricing.discountPct > 0 ? (
                      <span className="rounded-full bg-brand-orange px-2.5 py-1 text-[10px] font-extrabold uppercase tracking-wide text-white shadow-sm">
                        -{pricing.discountPct}%
                      </span>
                    ) : null}
                  </div>
                </div>
                <div className="flex flex-1 flex-col p-3.5 sm:p-4">
                  <div
                    className="flex items-center justify-between gap-2 text-[10px] font-extrabold uppercase tracking-wider text-stone-400"
                    title={`${categoryLabel} ${colorLabel}`}
                  >
                    <span className="truncate">{categoryLabel}</span>
                    <span className="shrink-0">{colorLabel}</span>
                  </div>
                  <h3 className="mt-1.5 line-clamp-2 text-sm font-black leading-snug tracking-tight text-brand-black transition group-hover:text-brand-orange">
                    {name}
                  </h3>
                  <div className="mt-auto flex items-center justify-between gap-2 pt-3">
                    <div className="flex flex-wrap items-baseline gap-x-1.5">
                      <span className="text-sm font-black text-brand-black">
                        ${pricing.current.toFixed(2)}
                      </span>
                      {pricing.compareAt !== null ? (
                        <span className="text-[11px] font-bold text-stone-400 line-through">
                          ${pricing.compareAt.toFixed(2)}
                        </span>
                      ) : null}
                    </div>
                    <span className="inline-flex shrink-0 items-center gap-1 text-[11px] font-extrabold text-brand-orange">
                      {t('home.viewDetails')}
                      <ArrowRight
                        className="h-3 w-3 transition group-hover:translate-x-0.5"
                        aria-hidden="true"
                      />
                    </span>
                  </div>
                </div>
              </Link>
            );
          })}
        </div>
      )}
    </section>
  );
};

export interface ProductDetailViewProps {
  product: Product;
  relatedProducts?: Product[];
}

export const ProductDetailView: React.FC<ProductDetailViewProps> = ({
  product,
  relatedProducts = [],
}) => {
  const { language, t } = useLanguage();
  const { user } = useAuth();
  const addItem = useCartStore((state) => state.addItem);
  const favoriteIds = useFavoritesStore((state) => state.productIds);
  const toggleFavorite = useFavoritesStore((state) => state.toggleFavorite);

  const localizedName = getLocalizedProductName(product, language);
  const localizedDescription = getLocalizedDescription(product, language);
  const categoryLabel = getCategoryLabel(product.category, t);
  const audienceLabel = getAudienceLabel(product.audience, t);
  const departmentLabel = getDepartmentLabel(product.department, t);

  const variants = useMemo(() => product.variants || [], [product]);
  const colorways = useMemo(() => getColorways(product), [product]);
  const initialSelection = useMemo(() => getInitialSelection(product), [product]);

  const [selectedColor, setSelectedColor] = useState(initialSelection.color);
  const [selectedSize, setSelectedSize] = useState(initialSelection.size);
  const [activeImageIndex, setActiveImageIndex] = useState(0);
  const [quantity, setQuantity] = useState(1);
  const [openAccordions, setOpenAccordions] = useState<string[]>(['shipping']);
  const [sizeFinderOpen, setSizeFinderOpen] = useState(false);
  const [sizeGuideOpen, setSizeGuideOpen] = useState(false);
  const [showToast, setShowToast] = useState(false);
  const [finderHeight, setFinderHeight] = useState('');
  const [finderWeight, setFinderWeight] = useState('');
  const [finderSuggestion, setFinderSuggestion] = useState<string | null>(null);
  const [finderError, setFinderError] = useState<string | null>(null);

  const [liveReviews, setLiveReviews] = useState<ProductReview[]>([]);
  const [reviewFormOpen, setReviewFormOpen] = useState(false);
  const [reviewRating, setReviewRating] = useState(5);
  const [reviewTitle, setReviewTitle] = useState('');
  const [reviewBody, setReviewBody] = useState('');
  const [reviewFit, setReviewFit] = useState<FitVerdict>('true');
  const [reviewSize, setReviewSize] = useState('');
  const [reviewColor, setReviewColor] = useState('');
  const [reviewSubmitting, setReviewSubmitting] = useState(false);
  const [reviewError, setReviewError] = useState<string | null>(null);
  const [reviewSuccess, setReviewSuccess] = useState(false);

  useEffect(() => {
    let active = true;
    setLiveReviews([]);
    setReviewFormOpen(false);
    setReviewSuccess(false);
    api
      .getProductReviews(product.id)
      .then((reviews) => {
        if (active) setLiveReviews(reviews || []);
      })
      .catch(() => {
        // Reviews are optional; keep the page usable if the reviews API is unavailable.
      });
    return () => {
      active = false;
    };
  }, [product.id]);

  const existingReview = liveReviews.find((review) => review.is_mine) || null;

  const openReviewForm = () => {
    setReviewRating(existingReview?.rating ?? 5);
    setReviewTitle(existingReview?.title ?? '');
    setReviewBody(existingReview?.body ?? '');
    setReviewFit((existingReview?.fit_verdict as FitVerdict) ?? 'true');
    setReviewSize(existingReview?.size ?? selectedSize);
    setReviewColor(existingReview?.color ?? selectedColor);
    setReviewError(null);
    setReviewSuccess(false);
    setReviewFormOpen(true);
  };

  const handleReviewSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setReviewError(null);
    setReviewSuccess(false);
    if (reviewRating < 1 || reviewRating > 5) {
      setReviewError(t('reviews.selectRating'));
      return;
    }
    setReviewSubmitting(true);
    try {
      const saved = await api.submitProductReview({
        product_id: product.id,
        rating: reviewRating,
        title: reviewTitle.trim(),
        body: reviewBody.trim(),
        fit_verdict: reviewFit,
        size: reviewSize || null,
        color: reviewColor || null,
      });
      setLiveReviews((prev) => [saved, ...prev.filter((r) => r.id !== saved.id)]);
      setReviewSuccess(true);
      setReviewFormOpen(false);
    } catch (err: any) {
      setReviewError(err?.message || t('reviews.error'));
    } finally {
      setReviewSubmitting(false);
    }
  };

  const variantsForColor = useMemo(
    () => variants.filter((variant) => variant.color === selectedColor),
    [variants, selectedColor]
  );

  const activeVariant = useMemo<ProductVariant | null>(
    () => variantsForColor.find((variant) => variant.size === selectedSize) || null,
    [variantsForColor, selectedSize]
  );

  const currentStock = activeVariant?.stock_quantity ?? 0;
  const totalStock = getTotalStock(product);
  const productSoldOut = totalStock <= 0;
  const pricing = useMemo(() => getPricing(product, activeVariant), [product, activeVariant]);
  const canAddToCart = !productSoldOut && Boolean(activeVariant) && currentStock > 0;
  const isFavorite = favoriteIds.includes(product.id);
  const galleryImages = useMemo(
    () => getGalleryImages(product, selectedColor),
    [product, selectedColor]
  );
  const fitProfile = useMemo(() => getFitProfile(product), [product]);
  const fitMeta = FIT_META[fitProfile.verdict];
  const reviewSummary = useMemo(
    () => getReviewSummaryWithLive(product, liveReviews),
    [product, liveReviews]
  );
  const customerReviews = useMemo(
    () => mergeCustomerReviews(product, liveReviews, language),
    [product, liveReviews, language]
  );
  const specs = useMemo(() => deriveProductSpecs(product), [product]);
  const sizeChartRows = useMemo(() => buildSizeChartRows(product), [product]);

  useEffect(() => {
    setQuantity(1);
  }, [activeVariant?.id]);

  const handleSelectColor = (color: string) => {
    if (!color || color === selectedColor) return;
    setSelectedColor(color);
    setSelectedSize(getInitialSizeForColor(product, color));
    setActiveImageIndex(0);
    setQuantity(1);
  };

  const handleSelectSize = (variant: ProductVariant) => {
    if (variant.stock_quantity <= 0) return;
    setSelectedSize(variant.size);
  };

  const suggestSize = () => {
    const height = Number(finderHeight);
    const weight = Number(finderWeight);
    if (!Number.isFinite(height) || !Number.isFinite(weight) || height < 100 || height > 230 || weight < 30 || weight > 180) {
      setFinderError(t('product.sizeCalculatorInvalid'));
      setFinderSuggestion(null);
      return;
    }
    setFinderError(null);
    const available = Array.from(new Set(variantsForColor.map((v) => v.size))).filter(Boolean);
    const pool = available.length > 0 ? available : Array.from(new Set(variants.map((v) => v.size))).filter(Boolean);
    if (pool.length === 0) {
      setFinderSuggestion(null);
      setFinderError(t('product.sizeCalculatorNoMatch'));
      return;
    }
    // If only one size (OS), suggest it.
    if (pool.length === 1) {
      setFinderSuggestion(pool[0]);
      return;
    }

    const numeric = pool.map((s) => {
      const m = s.match(/(\d{2,3})/);
      return { size: s, n: m ? Number(m[1]) : null };
    });
    const allNumeric = numeric.every((x) => x.n !== null);
    let pick = pool[0];

    if (allNumeric) {
      // Shoe-like EU sizes (36-48) vs waist/garment numbers
      const nums = numeric.map((x) => x.n as number);
      const min = Math.min(...nums);
      const max = Math.max(...nums);
      if (min >= 35 && max <= 49) {
        // EU shoe sizing rough estimate from height
        let target = 40;
        if (height < 160) target = 38;
        else if (height < 165) target = 39;
        else if (height < 170) target = 40;
        else if (height < 175) target = 41;
        else if (height < 180) target = 42;
        else if (height < 185) target = 43;
        else target = 44;
        if (weight > 85 && target < max) target += 1;
        if (weight < 55 && target > min) target -= 1;
        pick = numeric.reduce((best, cur) => Math.abs((cur.n as number) - target) < Math.abs((best.n as number) - target) ? cur : best, numeric[0]).size;
      } else {
        // garment numeric (e.g. waist cm) - use weight-driven rough pick
        let target = min;
        if (weight < 55) target = min;
        else if (weight < 65) target = min + (max - min) * 0.25;
        else if (weight < 75) target = min + (max - min) * 0.5;
        else if (weight < 85) target = min + (max - min) * 0.75;
        else target = max;
        pick = numeric.reduce((best, cur) => Math.abs((cur.n as number) - target) < Math.abs((best.n as number) - target) ? cur : best, numeric[0]).size;
      }
    } else {
      // Letter sizes
      const order = ['XXS','XS','S','M','L','XL','XXL','2XL','3XL'];
      const normalized = pool.map((s) => ({ size: s, idx: order.indexOf(s.toUpperCase().replace(/\s+/g,'')) }));
      const known = normalized.filter((x) => x.idx >= 0);
      if (known.length > 0) {
        let targetIdx = 2; // M
        const bmi = weight / Math.pow(height / 100, 2);
        if (height < 160 || weight < 50 || bmi < 19) targetIdx = 1; // S
        if (height >= 160 && height < 172 && weight >= 50 && weight < 68) targetIdx = 2; // M
        if (height >= 172 && height < 180 && weight >= 68 && weight < 80) targetIdx = 3; // L
        if (height >= 180 || weight >= 80 || bmi >= 27) targetIdx = 4; // XL
        if (weight >= 95) targetIdx = 5;
        pick = known.reduce((best, cur) => Math.abs(cur.idx - targetIdx) < Math.abs(best.idx - targetIdx) ? cur : best, known[0]).size;
      } else {
        // fallback: middle option
        pick = pool[Math.floor(pool.length / 2)];
      }
    }
    setFinderSuggestion(pick);
  };

  const handleAddToCart = () => {
    if (!activeVariant || activeVariant.stock_quantity <= 0 || productSoldOut) return;
    const safeQuantity = Math.max(1, Math.min(quantity, activeVariant.stock_quantity));
    addItem({
      variantId: activeVariant.id,
      productId: product.id,
      name: localizedName,
      sku: activeVariant.sku,
      size: activeVariant.size,
      color: activeVariant.color,
      price: pricing.current,
      maxStock: activeVariant.stock_quantity,
      image: activeVariant.image_url || galleryImages[0]?.url || getProductCardImage(product),
      quantity: safeQuantity,
    });
    setShowToast(true);
    window.setTimeout(() => setShowToast(false), 2600);
  };

  const handleToggleFavorite = () => {
    const added = toggleFavorite(product.id);
  };

  const toggleAccordion = (id: string) => {
    setOpenAccordions((current) =>
      current.includes(id) ? current.filter((item) => item !== id) : [...current, id]
    );
  };

  const specItems = [
    {
      id: 'weight',
      Icon: Feather,
      label: t('specs.weight'),
      value:
        specs.weightGrams !== null
          ? t('specs.unit.grams', { value: formatSpecNumber(specs.weightGrams) })
          : t('specs.notApplicable'),
    },
    {
      id: 'drop',
      Icon: Footprints,
      label: t('specs.drop'),
      value:
        specs.dropMm !== null
          ? t('specs.unit.mm', { value: formatSpecNumber(specs.dropMm) })
          : t('specs.notApplicable'),
    },
    {
      id: 'stack',
      Icon: Layers,
      label: t('specs.stack'),
      value:
        specs.stackHeightMm !== null
          ? t('specs.unit.mm', { value: formatSpecNumber(specs.stackHeightMm) })
          : t('specs.notApplicable'),
    },
    {
      id: 'support',
      Icon: ShieldCheck,
      label: t('specs.support'),
      value: t(specs.supportKey),
    },
    {
      id: 'surface',
      Icon: MapPin,
      label: t('specs.surface'),
      value: t(specs.surfaceKey),
    },
  ];

  const detailCards = [
    product.material_tech
      ? { title: t('product.materialTech'), body: product.material_tech }
      : null,
    product.fabric_details
      ? { title: t('product.fabricDetails'), body: product.fabric_details }
      : null,
    product.capacity_weight
      ? { title: t('product.capacityWeight'), body: product.capacity_weight }
      : null,
    product.fit_note ? { title: t('product.fitNote'), body: product.fit_note } : null,
  ].filter((card): card is { title: string; body: string } => Boolean(card));

  const availableSizesLabel =
    Array.from(new Set(variants.map((variant) => variant.size)))
      .map((size) => (size === 'OS' ? t('product.oneSize') : size))
      .join(', ') || '—';

  const accordionSections: AccordionSectionData[] = [
    {
      id: 'shipping',
      title: t('accordion.shipping.title'),
      body: t('accordion.shipping.body'),
      icon: <Truck className="h-4 w-4" aria-hidden="true" />,
    },
    {
      id: 'returns',
      title: t('accordion.returns.title'),
      body: t('accordion.returns.body'),
      icon: <RotateCcw className="h-4 w-4" aria-hidden="true" />,
    },
    {
      id: 'warranty',
      title: t('accordion.warranty.title'),
      body: t('accordion.warranty.body'),
      icon: <ShieldCheck className="h-4 w-4" aria-hidden="true" />,
    },
  ];

  const fitPercentages = useMemo(
    () => getFitPercentagesWithLive(product, liveReviews),
    [product, liveReviews]
  );

  return (
    <div className="w-full bg-stone-50">
      <section className="border-b border-stone-200 bg-white" aria-labelledby="product-title">
        <div className="mx-auto w-full max-w-[1600px] px-4 pb-10 pt-5 sm:px-6 lg:px-8 lg:pb-14 lg:pt-6 xl:px-12">
          <nav
            aria-label={t('product.breadcrumbCatalog')}
            className="flex flex-wrap items-center gap-1.5 text-xs font-bold text-stone-500"
          >
            <Link to="/" className="transition hover:text-brand-black">
              {t('product.breadcrumbHome')}
            </Link>
            <ChevronRight className="h-3.5 w-3.5 text-stone-300" aria-hidden="true" />
            <Link to="/catalog" className="transition hover:text-brand-black">
              {t('product.breadcrumbCatalog')}
            </Link>
            <ChevronRight className="h-3.5 w-3.5 text-stone-300" aria-hidden="true" />
            <span className="truncate text-brand-black" aria-current="page">
              {categoryLabel}
            </span>
          </nav>

          <div className="mt-5 grid grid-cols-1 gap-8 lg:grid-cols-[minmax(0,1.05fr)_minmax(0,0.95fr)] lg:gap-12 xl:gap-16">
            <div className="lg:sticky lg:top-24 lg:self-start">
              <ProductGallery
                images={galleryImages}
                activeIndex={activeImageIndex}
                onIndexChange={setActiveImageIndex}
                productName={localizedName}
                selectedColor={selectedColor}
                soldOut={productSoldOut}
                discountPct={pricing.discountPct}
              />
            </div>

            <div className="min-w-0">
              {/* 1. Category / Audience */}
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] font-extrabold uppercase tracking-[0.16em] text-stone-500">
                <span>{categoryLabel}</span>
                <span className="text-stone-300" aria-hidden="true">/</span>
                <span>{audienceLabel}</span>
              </div>

              {/* 2. Product name */}
              <h1
                id="product-title"
                className="mt-2.5 text-3xl font-black leading-tight tracking-tight text-brand-black sm:text-4xl"
              >
                {localizedName}
              </h1>

              {/* 3. Star review summary */}
              <a
                href="#reviews"
                className="mt-3 inline-flex items-center gap-2 rounded-md text-sm font-semibold text-stone-700 hover:text-brand-black focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-black focus-visible:ring-offset-2"
                aria-label={t('reviews.ratingLabel', { rating: reviewSummary.rating.toFixed(1) })}
              >
                <span className="flex items-center gap-0.5" aria-hidden="true">
                  {[1, 2, 3, 4, 5].map((star) => (
                    <Star
                      key={star}
                      className={`h-4 w-4 ${star <= Math.round(reviewSummary.rating) ? 'fill-brand-orange text-brand-orange' : 'fill-stone-200 text-stone-200'}`}
                    />
                  ))}
                </span>
                <span className="text-sm font-bold text-brand-black">
                  {t('reviews.inlineSummary', { rating: reviewSummary.rating.toFixed(1), count: reviewSummary.count })}
                </span>
              </a>

              {/* 4. Description (no header) */}
              <p className="mt-4 text-sm leading-7 text-stone-600 sm:text-[15px]">
                {localizedDescription || t('product.noDetails')}
              </p>

              {/* 5. Price */}
              <div className="mt-5" aria-live="polite">
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
                  <span className={`text-3xl font-black tracking-tight ${pricing.compareAt !== null ? 'text-brand-orange' : 'text-brand-black'}`}>
                    ${pricing.current.toFixed(2)}
                  </span>
                  {pricing.compareAt !== null ? (
                    <>
                      <span className="text-lg font-semibold text-stone-400 line-through">${pricing.compareAt.toFixed(2)}</span>
                      <span className="inline-flex items-center rounded-full bg-brand-orange px-2.5 py-1 text-[10px] font-extrabold uppercase tracking-wider text-brand-black">
                        -{pricing.discountPct}% {t('product.sale')}
                      </span>
                    </>
                  ) : null}
                </div>
              </div>

              {/* 6-7. Color + picture swatches */}
              <div className="mt-6">
                <span className="text-[11px] font-extrabold uppercase tracking-wider text-stone-500">
                  {t('product.color')}:{' '}
                  <span className="ml-1 text-xs font-extrabold normal-case tracking-normal text-brand-black">{selectedColor || '—'}</span>
                </span>
                {colorways.length > 0 ? (
                  <div role="group" aria-label={t('product.color')} className="mt-2 flex flex-wrap gap-2.5">
                    {colorways.map((colorway) => {
                      const active = colorway.color === selectedColor;
                      const swatchImage =
                        colorway.imageUrl ||
                        (product.variants || []).find((v) => v.color === colorway.color && v.image_url)?.image_url ||
                        galleryImages.find((img) => img.color === colorway.color)?.url ||
                        '';
                      return (
                        <button
                          key={colorway.color}
                          type="button"
                          onClick={() => handleSelectColor(colorway.color)}
                          aria-label={`${t('product.color')}: ${colorway.color}`}
                          aria-pressed={active}
                          title={colorway.color}
                          className={`relative h-14 w-14 overflow-hidden rounded-xl border-2 transition focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-black focus-visible:ring-offset-2 ${active ? 'border-brand-black ring-1 ring-brand-black' : 'border-stone-200 hover:border-stone-400'}`}
                        >
                          {swatchImage ? (
                            <img src={swatchImage} alt={colorway.color} className="h-full w-full object-cover" loading="lazy" draggable={false} />
                          ) : (
                            <span className="block h-full w-full" style={{ backgroundColor: colorway.hex }} aria-hidden="true" />
                          )}
                          {active ? (
                            <span className="absolute inset-0 flex items-center justify-center bg-black/10">
                              <span className="flex h-5 w-5 items-center justify-center rounded-full bg-white/90 shadow">
                                <Check className="h-3 w-3 text-brand-black" strokeWidth={3} aria-hidden="true" />
                              </span>
                            </span>
                          ) : null}
                        </button>
                      );
                    })}
                  </div>
                ) : null}
              </div>

              {/* 8. Size + Find my size */}
              <div className="mt-6">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[11px] font-extrabold uppercase tracking-wider text-stone-500">{t('product.sizeFit')}</span>
                  <button
                    type="button"
                    onClick={() => { setSizeFinderOpen((v) => !v); setFinderError(null); }}
                    className="inline-flex items-center gap-1.5 text-[11px] font-extrabold text-brand-black underline decoration-stone-300 underline-offset-4 hover:decoration-brand-orange"
                    aria-expanded={sizeFinderOpen}
                    aria-controls="size-finder-panel"
                  >
                    <Ruler className="h-3.5 w-3.5 text-brand-orange" aria-hidden="true" />
                    <span>{t('product.findMySize')}</span>
                    <span className="font-semibold text-stone-500">({t('product.findMySizeHint')})</span>
                  </button>
                </div>

                {sizeFinderOpen ? (
                  <div id="size-finder-panel" className="mt-3 rounded-2xl border border-stone-200 bg-stone-50 p-4">
                    <p className="text-sm font-black text-brand-black">{t('product.sizeCalculatorTitle')}</p>
                    <p className="mt-1 text-xs leading-relaxed text-stone-500">{t('product.sizeCalculatorBody')}</p>
                    <div className="mt-3 grid grid-cols-2 gap-3">
                      <label className="block">
                        <span className="mb-1 block text-[11px] font-bold text-stone-600">{t('product.heightCm')}</span>
                        <input type="number" min={100} max={230} inputMode="numeric" value={finderHeight} onChange={(e) => setFinderHeight(e.target.value)} className="h-10 w-full rounded-lg border border-stone-300 bg-white px-3 text-sm text-brand-black outline-none focus:border-brand-black" placeholder="170" />
                      </label>
                      <label className="block">
                        <span className="mb-1 block text-[11px] font-bold text-stone-600">{t('product.weightKg')}</span>
                        <input type="number" min={30} max={180} inputMode="numeric" value={finderWeight} onChange={(e) => setFinderWeight(e.target.value)} className="h-10 w-full rounded-lg border border-stone-300 bg-white px-3 text-sm text-brand-black outline-none focus:border-brand-black" placeholder="65" />
                      </label>
                    </div>
                    <div className="mt-3 flex flex-wrap items-center gap-3">
                      <button type="button" onClick={suggestSize} className="inline-flex h-10 items-center justify-center rounded-lg bg-brand-black px-4 text-xs font-extrabold text-white hover:bg-brand-slate">{t('product.calculateSize')}</button>
                      {finderSuggestion ? (
                        <p className="text-sm text-stone-700"><span className="font-semibold text-stone-500">{t('product.suggestedSize')}:</span> <span className="font-black text-brand-black">{finderSuggestion === 'OS' ? t('product.oneSize') : finderSuggestion}</span></p>
                      ) : null}
                      {finderError ? <p className="text-xs font-semibold text-red-600">{finderError}</p> : null}
                    </div>
                  </div>
                ) : null}

                {variantsForColor.length > 0 ? (
                  <div role="group" aria-label={`${t('product.sizeFit')} / ${t('product.fit.label')}`} className="mt-3 flex flex-wrap gap-2">
                    {variantsForColor.map((variant) => {
                      const label = variant.size === 'OS' ? t('product.oneSize') : variant.size;
                      const isOut = variant.stock_quantity <= 0;
                      const isSelected = variant.size === selectedSize;
                      const stockHint = isOut ? t('product.outOfStock') : variant.stock_quantity <= LOW_STOCK_THRESHOLD ? t('stock.low', { count: variant.stock_quantity }) : t('product.availableInStock', { count: variant.stock_quantity });
                      return (
                        <button key={variant.id} type="button" disabled={isOut} onClick={() => handleSelectSize(variant)} aria-pressed={isSelected} title={`${label} — ${stockHint}`} className={`relative inline-flex min-w-[58px] items-center justify-center rounded-xl border px-4 py-2.5 text-xs font-extrabold transition focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-black focus-visible:ring-offset-2 ${isOut ? 'cursor-not-allowed border-stone-200 bg-stone-100 text-stone-400 line-through' : isSelected ? 'border-brand-black bg-brand-black text-brand-volt shadow-sm' : 'border-stone-300 bg-white text-brand-black hover:border-brand-black'}`}>
                          {label}
                        </button>
                      );
                    })}
                  </div>
                ) : null}

                {variantsForColor.length > 0 && variantsForColor.every((variant) => variant.stock_quantity <= 0) ? (
                  <p className="mt-2.5 flex items-center gap-1.5 text-xs font-semibold text-amber-700">
                    <AlertCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    {t('product.colorSoldOut')}
                  </p>
                ) : null}
              </div>

              {productSoldOut ? (
                <div role="status" className="mt-5 flex items-start gap-3 rounded-2xl border border-red-200 bg-red-50 p-4">
                  <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-red-600" aria-hidden="true" />
                  <div>
                    <p className="text-sm font-extrabold text-red-900">{t('product.soldOutTitle')}</p>
                    <p className="mt-1 text-xs leading-relaxed text-red-700/90">{t('product.soldOutBody')}</p>
                  </div>
                </div>
              ) : null}

              {/* 9. Amount */}
              <div className="mt-6">
                <span className="text-[11px] font-extrabold uppercase tracking-wider text-stone-500">{t('product.amount')}</span>
                <div className="mt-2 w-fit">
                  <QuantitySelector value={quantity} max={Math.max(0, currentStock)} disabled={!canAddToCart} onChange={setQuantity} />
                </div>
              </div>

              {/* 10. Add to bag -- favorite */}
              <div className="mt-4 flex items-stretch gap-2.5">
                <button type="button" disabled={!canAddToCart} onClick={handleAddToCart} className="inline-flex h-[50px] min-w-[180px] flex-1 items-center justify-center gap-2 rounded-xl bg-brand-black px-5 text-sm font-extrabold text-white transition hover:bg-brand-slate focus:outline-none disabled:cursor-not-allowed disabled:bg-stone-300 disabled:text-stone-500">
                  <ShoppingBag className={`h-4 w-4 ${canAddToCart ? 'text-brand-volt' : 'text-stone-400'}`} aria-hidden="true" />
                  {canAddToCart ? t('product.addToCart') : t('stock.out')}
                </button>
                <button type="button" onClick={handleToggleFavorite} aria-label={`${isFavorite ? t('favorite.remove') : t('favorite.add')}: ${localizedName}`} aria-pressed={isFavorite} title={isFavorite ? t('favorite.remove') : t('favorite.add')} className={`inline-flex h-[50px] w-[50px] shrink-0 items-center justify-center rounded-xl border transition focus:outline-none ${isFavorite ? 'border-red-200 bg-red-50 text-red-600 hover:border-red-300 hover:bg-red-100' : 'border-stone-300 bg-white text-brand-black hover:border-brand-black hover:bg-stone-50'}`}>
                  <Heart className={`h-5 w-5 ${isFavorite ? 'fill-current' : ''}`} aria-hidden="true" />
                </button>
              </div>

              {showToast ? (
                <div role="status" className="mt-3 inline-flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-xs font-extrabold text-emerald-800">
                  <Check className="h-4 w-4" aria-hidden="true" />
                  {t('product.addedToCart')}
                </div>
              ) : null}
            </div>
          </div>
        </div>
      </section>

      <div className="mx-auto w-full max-w-[1600px] space-y-8 px-4 py-8 sm:px-6 lg:space-y-10 lg:px-8 xl:px-12 lg:py-12">
        {/* Quick specs */}
        <section
          aria-labelledby="specs-heading"
          className="rounded-3xl border border-stone-200 bg-white p-5 sm:p-7 lg:p-8"
        >
          <p className="text-[11px] font-extrabold uppercase tracking-[0.18em] text-brand-orange">
            {t('specs.eyebrow')}
          </p>
          <h2
            id="specs-heading"
            className="mt-1.5 text-2xl font-black tracking-tight text-brand-black sm:text-3xl"
          >
            {t('specs.title')}
          </h2>
          <div className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
            {specItems.map(({ id, Icon, label, value }) => (
              <div
                key={id}
                className="flex items-start gap-3 rounded-2xl border border-stone-200 bg-stone-50/70 p-4"
              >
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-brand-black text-brand-volt">
                  <Icon className="h-4 w-4" aria-hidden="true" />
                </span>
                <div className="min-w-0">
                  <p className="text-[10px] font-extrabold uppercase tracking-wider text-stone-500">
                    {label}
                  </p>
                  <p className="mt-1 text-sm font-black leading-snug text-brand-black">{value}</p>
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* Related product */}
        <RelatedProductsRow products={relatedProducts} />                 
        {/* Detailed description + product information */}
        <section
          aria-labelledby="details-heading"
          className="rounded-3xl border border-stone-200 bg-white p-5 sm:p-7 lg:p-8"
        >
          <div className="grid gap-8 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,0.85fr)] lg:gap-12">
            <div>
              <p className="text-[11px] font-extrabold uppercase tracking-[0.18em] text-brand-orange">
                {t('product.detailsEyebrow')}
              </p>
              <h2
                id="details-heading"
                className="mt-1.5 text-2xl font-black tracking-tight text-brand-black sm:text-3xl"
              >
                {t('product.descriptionTitle')}
              </h2>

              {localizedDescription ? (
                <p className="mt-4 whitespace-pre-line text-sm leading-7 text-stone-600 sm:text-[15px]">
                  {localizedDescription}
                </p>
              ) : null}

              {detailCards.length > 0 ? (
                <div className="mt-6 grid gap-3 sm:grid-cols-2">
                  {detailCards.map((card) => (
                    <div
                      key={card.title}
                      className="rounded-2xl border border-stone-200 bg-stone-50/70 p-4"
                    >
                      <h3 className="text-[11px] font-extrabold uppercase tracking-wider text-brand-orange">
                        {card.title}
                      </h3>
                      <p className="mt-1.5 text-sm leading-relaxed text-stone-700">{card.body}</p>
                    </div>
                  ))}
                </div>
              ) : !localizedDescription ? (
                <p className="mt-4 text-sm leading-relaxed text-stone-500">
                  {t('product.noDetails')}
                </p>
              ) : null}
            </div>

            <aside className="self-start rounded-2xl border border-stone-200 bg-stone-50 p-5">
              <h3 className="text-sm font-black text-brand-black">{t('product.info.title')}</h3>
              <dl className="mt-2">
                <div className="flex items-start justify-between gap-4 border-b border-stone-200 py-2.5">
                  <dt className="text-xs font-bold text-stone-500">{t('product.info.department')}</dt>
                  <dd className="text-right text-xs font-extrabold text-brand-black">
                    {departmentLabel}
                  </dd>
                </div>
                <div className="flex items-start justify-between gap-4 border-b border-stone-200 py-2.5">
                  <dt className="text-xs font-bold text-stone-500">{t('product.info.category')}</dt>
                  <dd className="text-right text-xs font-extrabold text-brand-black">
                    {categoryLabel}
                  </dd>
                </div>
                <div className="flex items-start justify-between gap-4 border-b border-stone-200 py-2.5">
                  <dt className="text-xs font-bold text-stone-500">{t('product.info.audience')}</dt>
                  <dd className="text-right text-xs font-extrabold text-brand-black">
                    {audienceLabel}
                  </dd>
                </div>
                <div className="flex items-start justify-between gap-4 border-b border-stone-200 py-2.5">
                  <dt className="text-xs font-bold text-stone-500">{t('product.info.colorways')}</dt>
                  <dd className="text-right text-xs font-extrabold text-brand-black">
                    {colorways.length || '—'}
                  </dd>
                </div>
                <div className="flex items-start justify-between gap-4 border-b border-stone-200 py-2.5">
                  <dt className="text-xs font-bold text-stone-500">{t('product.info.sizes')}</dt>
                  <dd className="text-right text-xs font-extrabold text-brand-black">
                    {availableSizesLabel}
                  </dd>
                </div>
                <div className="flex items-start justify-between gap-4 py-2.5">
                  <dt className="text-xs font-bold text-stone-500">{t('product.fit.label')}</dt>
                  <dd className="text-right text-xs font-extrabold text-brand-black">
                    {t(fitMeta.labelKey)}
                  </dd>
                </div>
              </dl>
            </aside>
          </div>
        </section>

        {/* EU / US / UK / CM size chart */}
        <section
          aria-labelledby="size-chart-heading"
          className="rounded-3xl border border-stone-200 bg-white p-5 sm:p-7 lg:p-8"
        >
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="text-[11px] font-extrabold uppercase tracking-[0.18em] text-brand-orange">
                {t('sizeChart.eyebrow')}
              </p>
              <h2
                id="size-chart-heading"
                className="mt-1.5 text-2xl font-black tracking-tight text-brand-black sm:text-3xl"
              >
                {t('sizeChart.title')}
              </h2>
              <p className="mt-2 max-w-2xl text-sm leading-relaxed text-stone-500">
                {t('sizeChart.subtitle')}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setSizeGuideOpen(true)}
              className="inline-flex h-10 shrink-0 items-center justify-center gap-2 rounded-xl border border-stone-300 px-4 text-xs font-extrabold text-brand-black transition hover:border-brand-black hover:bg-stone-50"
            >
              <Ruler className="h-4 w-4 text-brand-orange" aria-hidden="true" />
              {t('sizeGuide.title')}
            </button>
          </div>

          <div className="mt-6 overflow-x-auto rounded-2xl border border-stone-200">
            <table className="w-full min-w-[760px] border-collapse text-left text-sm">
              <caption className="sr-only">{t('sizeChart.title')}</caption>
              <thead className="bg-stone-50 text-[11px] font-extrabold uppercase tracking-wider text-stone-500">
                <tr>
                  <th scope="col" className="px-4 py-3">
                    {t('sizeChart.col.size')}
                  </th>
                  <th scope="col" className="px-4 py-3">
                    {t('sizeChart.col.eu')}
                  </th>
                  <th scope="col" className="px-4 py-3">
                    {t('sizeChart.col.us')}
                  </th>
                  <th scope="col" className="px-4 py-3">
                    {t('sizeChart.col.uk')}
                  </th>
                  <th scope="col" className="px-4 py-3">
                    {t('sizeChart.col.cm')}
                  </th>
                  <th scope="col" className="px-4 py-3">
                    {t('sizeChart.col.measurements')}
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100">
                {sizeChartRows.map((row: SizeChartRow) => {
                  const isSelected = row.size === selectedSize;
                  return (
                    <tr
                      key={row.size}
                      className={`transition ${
                        isSelected
                          ? 'bg-lime-50/80'
                          : row.carried
                            ? 'bg-white'
                            : 'bg-stone-50/50 text-stone-400'
                      }`}
                    >
                      <th scope="row" className="whitespace-nowrap px-4 py-3 text-left">
                        <span className="inline-flex items-center gap-1.5 font-extrabold text-brand-black">
                          {row.size === 'OS' ? t('sizeChart.oneSize') : row.size}
                          {row.carried ? (
                            <>
                              <Check
                                className="h-3.5 w-3.5 text-emerald-600"
                                aria-hidden="true"
                              />
                              <span className="sr-only">{t('sizeChart.carried')}</span>
                            </>
                          ) : null}
                        </span>
                      </th>
                      <td className="px-4 py-3 font-semibold">{row.eu}</td>
                      <td className="px-4 py-3 font-semibold">{row.us}</td>
                      <td className="px-4 py-3 font-semibold">{row.uk}</td>
                      <td className="px-4 py-3 font-semibold">{row.cm}</td>
                      <td className="px-4 py-3">
                        {row.measurements.length > 0 ? (
                          <div className="flex flex-wrap gap-1.5">
                            {row.measurements.map((measurement) => (
                              <span
                                key={measurement.metric}
                                className="inline-flex items-center gap-1 rounded-md bg-stone-100 px-2 py-1 text-[11px] text-stone-600"
                              >
                                <span className="text-stone-400">
                                  {getMetricLabel(measurement.metric, t)}:
                                </span>
                                <span className="font-bold text-brand-black">
                                  {measurement.value}
                                </span>
                              </span>
                            ))}
                          </div>
                        ) : (
                          <span className="text-xs text-stone-400">
                            {t('sizeChart.noMeasurements')}
                          </span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <p className="mt-4 text-xs leading-relaxed text-stone-500">
            {t('sizeChart.footnote')}
          </p>
        </section>

        {/* Customer reviews summary + fit feedback */}
        <section
          id="reviews"
          aria-labelledby="reviews-heading"
          className="scroll-mt-24 rounded-3xl border border-stone-200 bg-white p-5 sm:p-7 lg:p-8"
        >
          <p className="text-[11px] font-extrabold uppercase tracking-[0.18em] text-brand-orange">
            {t('reviews.eyebrow')}
          </p>
          <h2
            id="reviews-heading"
            className="mt-1.5 text-2xl font-black tracking-tight text-brand-black sm:text-3xl"
          >
            {t('reviews.title')}
          </h2>

          <div className="mt-6 grid gap-5 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)] lg:gap-8">
            <div className="rounded-2xl border border-stone-200 bg-stone-50/70 p-5">
              <div className="flex flex-wrap items-end gap-4">
                <div>
                  <div className="flex items-end gap-1.5">
                    <span className="text-5xl font-black leading-none tracking-tight text-brand-black">
                      {reviewSummary.rating.toFixed(1)}
                    </span>
                    <span className="pb-1 text-xs font-bold text-stone-500">
                      {t('reviews.outOfFive')}
                    </span>
                  </div>
                  <div
                    className="mt-2 flex items-center gap-1"
                    role="img"
                    aria-label={t('reviews.ratingLabel', {
                      rating: reviewSummary.rating.toFixed(1),
                    })}
                  >
                    {[1, 2, 3, 4, 5].map((star) => (
                      <Star
                        key={star}
                        className={`h-4 w-4 ${
                          star <= Math.round(reviewSummary.rating)
                            ? 'fill-brand-orange text-brand-orange'
                            : 'fill-stone-200 text-stone-200'
                        }`}
                        aria-hidden="true"
                      />
                    ))}
                  </div>
                  <p className="mt-2 text-xs text-stone-500">
                    {t('reviews.basedOn', { count: reviewSummary.count })}
                  </p>
                </div>
              </div>

              <h3 className="mt-5 text-xs font-extrabold uppercase tracking-wider text-stone-500">
                {t('reviews.distribution')}
              </h3>
              <div className="mt-3 space-y-2">
                {([5, 4, 3, 2, 1] as const).map((star) => {
                  const pct = reviewSummary.distribution[star];
                  return (
                    <div key={star} className="flex items-center gap-2.5">
                      <span className="w-14 shrink-0 text-[11px] font-bold text-stone-500">
                        {t('reviews.starLabel', { count: star })}
                      </span>
                      <div className="h-2 flex-1 overflow-hidden rounded-full bg-stone-200">
                        <div
                          className="h-full rounded-full bg-brand-orange"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                      <span className="w-9 shrink-0 text-right text-[11px] font-bold tabular-nums text-stone-500">
                        {pct}%
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="rounded-2xl border border-stone-200 bg-stone-50/70 p-5">
              <div className="flex items-start gap-3">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-black text-brand-volt">
                  <Gauge className="h-5 w-5" aria-hidden="true" />
                </span>
                <div>
                  <h3 className="text-base font-black text-brand-black">
                    {t('reviews.fitFeedback')}
                  </h3>
                  <p className="mt-1 text-xs leading-relaxed text-stone-500">
                    {t('reviews.fitFeedbackBody')}
                  </p>
                </div>
              </div>

              <div
                className="mt-6 flex h-3.5 w-full overflow-hidden rounded-full bg-stone-200"
                role="img"
                aria-label={`${t('reviews.fitSmall')} ${fitPercentages.small}%, ${t(
                  'reviews.fitTrue'
                )} ${fitPercentages.true}%, ${t('reviews.fitLarge')} ${fitPercentages.large}%`}
              >
                <div className="bg-amber-400" style={{ width: `${fitPercentages.small}%` }} />
                <div className="bg-brand-volt" style={{ width: `${fitPercentages.true}%` }} />
                <div className="bg-sky-400" style={{ width: `${fitPercentages.large}%` }} />
              </div>

              <div className="mt-4 grid grid-cols-3 gap-2.5">
                <div className="rounded-xl border border-stone-200 bg-white px-3 py-3">
                  <div className="flex items-center gap-1.5 text-[11px] font-bold leading-tight text-stone-500">
                    <span
                      className="h-2 w-2 shrink-0 rounded-full bg-amber-400"
                      aria-hidden="true"
                    />
                    {t('reviews.fitSmall')}
                  </div>
                  <p className="mt-1.5 text-lg font-black leading-none text-brand-black">
                    {fitPercentages.small}%
                  </p>
                </div>
                <div className="rounded-xl border border-stone-200 bg-white px-3 py-3">
                  <div className="flex items-center gap-1.5 text-[11px] font-bold leading-tight text-stone-500">
                    <span
                      className="h-2 w-2 shrink-0 rounded-full bg-brand-volt"
                      aria-hidden="true"
                    />
                    {t('reviews.fitTrue')}
                  </div>
                  <p className="mt-1.5 text-lg font-black leading-none text-brand-black">
                    {fitPercentages.true}%
                  </p>
                </div>
                <div className="rounded-xl border border-stone-200 bg-white px-3 py-3">
                  <div className="flex items-center gap-1.5 text-[11px] font-bold leading-tight text-stone-500">
                    <span
                      className="h-2 w-2 shrink-0 rounded-full bg-sky-400"
                      aria-hidden="true"
                    />
                    {t('reviews.fitLarge')}
                  </div>
                  <p className="mt-1.5 text-lg font-black leading-none text-brand-black">
                    {fitPercentages.large}%
                  </p>
                </div>
              </div>
            </div>
          </div>

          <div className="mt-8 border-t border-stone-200 pt-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h3 className="text-lg font-black tracking-tight text-brand-black">
                {t('reviews.customerTitle')}
              </h3>
              {user ? (
                <button
                  type="button"
                  onClick={() => (reviewFormOpen ? setReviewFormOpen(false) : openReviewForm())}
                  className="rounded-xl bg-brand-black px-4 py-2.5 text-xs font-extrabold text-brand-volt transition hover:bg-brand-slate"
                >
                  {existingReview ? t('reviews.editReview') : t('reviews.writeTitle')}
                </button>
              ) : (
                <Link
                  to={`/login?redirect=${encodeURIComponent(`/product/${product.id}`)}`}
                  className="text-xs font-extrabold text-brand-orange underline underline-offset-4 hover:opacity-80"
                >
                  {t('reviews.signInToReview')} →
                </Link>
              )}
            </div>

            {reviewSuccess && (
              <p role="status" className="mt-4 rounded-xl bg-emerald-50 p-3 text-xs font-semibold text-emerald-800">
                {t('reviews.success')}
              </p>
            )}

            {user && reviewFormOpen && (
              <form
                onSubmit={handleReviewSubmit}
                className="mt-5 rounded-2xl border border-stone-200 bg-stone-50/70 p-5"
              >
                <h4 className="text-sm font-black text-brand-black">{t('reviews.writeTitle')}</h4>
                <p className="mt-1 text-xs text-stone-500">{t('reviews.writeSubtitle')}</p>
                {existingReview && (
                  <p className="mt-2 text-[11px] font-semibold text-stone-500">
                    {t('reviews.editExisting')}
                  </p>
                )}

                <div className="mt-4">
                  <span className="block text-xs font-bold text-stone-700">
                    {t('reviews.yourRating')}
                  </span>
                  <div className="mt-1.5 flex items-center gap-1" role="radiogroup" aria-label={t('reviews.selectRating')}>
                    {[1, 2, 3, 4, 5].map((star) => (
                      <button
                        key={star}
                        type="button"
                        role="radio"
                        aria-checked={reviewRating === star}
                        aria-label={t('reviews.starLabel', { count: star })}
                        onClick={() => setReviewRating(star)}
                        className="rounded p-1 transition hover:scale-110 focus:outline-none"
                      >
                        <Star
                          className={`h-6 w-6 ${
                            star <= reviewRating
                              ? 'fill-brand-orange text-brand-orange'
                              : 'fill-stone-200 text-stone-300'
                          }`}
                          aria-hidden="true"
                        />
                      </button>
                    ))}
                  </div>
                </div>

                <div className="mt-4 grid gap-3 sm:grid-cols-2">
                  <div>
                    <label className="block text-xs font-bold text-stone-700" htmlFor="review-title">
                      {t('reviews.reviewTitle')}
                    </label>
                    <input
                      id="review-title"
                      type="text"
                      required
                      minLength={2}
                      maxLength={160}
                      value={reviewTitle}
                      onChange={(e) => setReviewTitle(e.target.value)}
                      placeholder={t('reviews.reviewTitlePlaceholder')}
                      className="mt-1 w-full rounded-xl border border-stone-300 bg-white px-3 py-2 text-xs focus:border-brand-black focus:outline-none"
                    />
                  </div>
                  <div>
                    <span className="block text-xs font-bold text-stone-700">
                      {t('reviews.fitVerdict')}
                    </span>
                    <div className="mt-1 flex flex-wrap gap-1.5" role="radiogroup">
                      {(['small', 'true', 'large'] as const).map((verdict) => (
                        <button
                          key={verdict}
                          type="button"
                          role="radio"
                          aria-checked={reviewFit === verdict}
                          onClick={() => setReviewFit(verdict)}
                          className={`rounded-lg px-2.5 py-1.5 text-[11px] font-bold transition ${
                            reviewFit === verdict
                              ? 'bg-brand-black text-brand-volt'
                              : 'border border-stone-200 bg-white text-stone-600 hover:border-stone-400'
                          }`}
                        >
                          {t(FIT_META[verdict].labelKey)}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                <div className="mt-3">
                  <label className="block text-xs font-bold text-stone-700" htmlFor="review-body">
                    {t('reviews.reviewBody')}
                  </label>
                  <textarea
                    id="review-body"
                    required
                    minLength={10}
                    maxLength={2000}
                    rows={3}
                    value={reviewBody}
                    onChange={(e) => setReviewBody(e.target.value)}
                    placeholder={t('reviews.reviewBodyPlaceholder')}
                    className="mt-1 w-full rounded-xl border border-stone-300 bg-white px-3 py-2 text-xs focus:border-brand-black focus:outline-none"
                  />
                </div>

                <div className="mt-3 grid gap-3 sm:grid-cols-2">
                  <div>
                    <label className="block text-xs font-bold text-stone-700" htmlFor="review-size">
                      {t('reviews.sizeUsed')}
                    </label>
                    <select
                      id="review-size"
                      value={reviewSize}
                      onChange={(e) => setReviewSize(e.target.value)}
                      className="mt-1 w-full rounded-xl border border-stone-300 bg-white px-3 py-2 text-xs focus:border-brand-black focus:outline-none"
                    >
                      <option value="">—</option>
                      {Array.from(new Set(variants.map((variant) => variant.size))).map((size) => (
                        <option key={size} value={size}>
                          {size}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-stone-700" htmlFor="review-color">
                      {t('reviews.colorUsed')}
                    </label>
                    <select
                      id="review-color"
                      value={reviewColor}
                      onChange={(e) => setReviewColor(e.target.value)}
                      className="mt-1 w-full rounded-xl border border-stone-300 bg-white px-3 py-2 text-xs focus:border-brand-black focus:outline-none"
                    >
                      <option value="">—</option>
                      {colorways.map((colorway) => (
                        <option key={colorway.color} value={colorway.color}>
                          {colorway.color}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {reviewError && (
                  <p role="alert" className="mt-3 rounded-xl bg-red-50 p-2.5 text-xs font-semibold text-red-700">
                    {reviewError}
                  </p>
                )}

                <div className="mt-4 flex flex-wrap gap-2">
                  <button
                    type="submit"
                    disabled={reviewSubmitting}
                    className="rounded-xl bg-brand-black px-4 py-2.5 text-xs font-extrabold text-brand-volt transition hover:bg-brand-slate disabled:opacity-50"
                  >
                    {reviewSubmitting ? t('reviews.submitting') : t('reviews.submit')}
                  </button>
                  <button
                    type="button"
                    onClick={() => setReviewFormOpen(false)}
                    className="rounded-xl border border-stone-200 bg-white px-4 py-2.5 text-xs font-bold text-stone-600 hover:bg-stone-50"
                  >
                    {t('khqr.closeEdit')}
                  </button>
                </div>
              </form>
            )}

            <div className="mt-4 grid gap-4 md:grid-cols-3">
              {customerReviews.map((review) => {
                const initials = review.author
                  .split(/\s+/)
                  .map((part) => part.charAt(0))
                  .join('')
                  .slice(0, 2)
                  .toUpperCase();
                return (
                  <article
                    key={review.id}
                    className="flex flex-col rounded-2xl border border-stone-200 bg-stone-50/70 p-5"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-2.5">
                        <span
                          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-brand-black text-xs font-black text-brand-volt"
                          aria-hidden="true"
                        >
                          {initials}
                        </span>
                        <div>
                          <p className="text-xs font-extrabold text-brand-black">
                            {review.author}
                          </p>
                          <p className="text-[10px] font-bold uppercase tracking-wider text-emerald-600">
                            {review.isUserReview ? t('reviews.yourReviewBadge') : t('reviews.verified')}
                          </p>
                        </div>
                      </div>
                      <span
                        className="flex shrink-0 items-center gap-0.5"
                        role="img"
                        aria-label={t('reviews.ratingLabel', { rating: review.rating })}
                      >
                        {[1, 2, 3, 4, 5].map((star) => (
                          <Star
                            key={star}
                            className={`h-3.5 w-3.5 ${
                              star <= review.rating
                                ? 'fill-brand-orange text-brand-orange'
                                : 'fill-stone-200 text-stone-200'
                            }`}
                            aria-hidden="true"
                          />
                        ))}
                      </span>
                    </div>
                    <h4 className="mt-3 text-sm font-black text-brand-black">
                      {review.title ?? t(review.titleKey)}
                    </h4>
                    <p className="mt-1.5 flex-1 whitespace-pre-line text-xs leading-relaxed text-stone-600">
                      {review.body ?? t(review.bodyKey)}
                    </p>
                    <div className="mt-3 flex flex-wrap items-center gap-x-2 gap-y-1 border-t border-stone-200 pt-3 text-[11px] font-bold text-stone-500">
                      <span>
                        {review.timeLabel ?? t(review.timeKey, { count: review.timeCount })}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>
                        {review.size === 'OS' ? t('product.oneSize') : review.size}
                      </span>
                      {review.color ? (
                        <>
                          <span aria-hidden="true">·</span>
                          <span>{review.color}</span>
                        </>
                      ) : null}
                      <span aria-hidden="true">·</span>
                      <span>{t(FIT_META[review.fitVerdict].labelKey)}</span>
                    </div>
                  </article>
                );
              })}
            </div>
          </div>
        </section>

        {/* Shipping / Returns / Warranty accordions */}
        <section
          aria-labelledby="accordion-heading"
          className="grid gap-5 lg:grid-cols-[minmax(0,0.75fr)_minmax(0,1.25fr)] lg:items-start lg:gap-8"
        >
          <div>
            <p className="text-[11px] font-extrabold uppercase tracking-[0.18em] text-brand-orange">
              {t('accordion.eyebrow')}
            </p>
            <h2
              id="accordion-heading"
              className="mt-1.5 text-2xl font-black tracking-tight text-brand-black sm:text-3xl"
            >
              {t('accordion.title')}
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-stone-500">
              {t('product.deliveryNote')}
            </p>
          </div>
          <Accordion
            sections={accordionSections}
            openIds={openAccordions}
            onToggle={toggleAccordion}
          />
        </section>
      </div>

      <SizeGuideModal
        isOpen={sizeGuideOpen}
        onClose={() => setSizeGuideOpen(false)}
        department={product.department}
        productName={localizedName}
        sizeGuideJson={product.size_guide_json || {}}
      />
    </div>
  );
};

const ProductDetailSkeleton: React.FC = () => {
  const { t } = useLanguage();
  return (
    <div className="w-full bg-white" aria-busy="true">
      <span role="status" className="sr-only">
        {t('product.loading')} {t('product.loadingBody')}
      </span>
      <div className="mx-auto w-full max-w-[1600px] px-4 pb-14 pt-5 sm:px-6 lg:px-8 xl:px-12">
        <div className="h-4 w-40 animate-pulse rounded-full bg-stone-200" />
        <div className="mt-6 grid grid-cols-1 gap-8 lg:grid-cols-[minmax(0,1.05fr)_minmax(0,0.95fr)] lg:gap-12">
          <div>
            <div className="aspect-square w-full animate-pulse rounded-3xl bg-stone-200" />
            <div className="mt-3 flex gap-2.5">
              {[0, 1, 2, 3].map((item) => (
                <div
                  key={item}
                  className="h-16 w-16 animate-pulse rounded-xl bg-stone-200 sm:h-[74px] sm:w-[74px]"
                />
              ))}
            </div>
          </div>
          <div className="space-y-4">
            <div className="h-3 w-48 animate-pulse rounded-full bg-stone-200" />
            <div className="h-9 w-4/5 animate-pulse rounded-xl bg-stone-200" />
            <div className="h-8 w-32 animate-pulse rounded-xl bg-stone-200" />
            <div className="h-16 w-full animate-pulse rounded-2xl bg-stone-200" />
            <div className="flex gap-2.5 pt-2">
              {[0, 1, 2].map((item) => (
                <div
                  key={item}
                  className="h-10 w-10 animate-pulse rounded-full bg-stone-200"
                />
              ))}
            </div>
            <div className="flex flex-wrap gap-2 pt-2">
              {[0, 1, 2, 3].map((item) => (
                <div key={item} className="h-10 w-16 animate-pulse rounded-xl bg-stone-200" />
              ))}
            </div>
            <div className="flex gap-2.5 pt-3">
              <div className="h-[50px] w-32 animate-pulse rounded-xl bg-stone-200" />
              <div className="h-[50px] flex-1 animate-pulse rounded-xl bg-stone-200" />
              <div className="h-[50px] w-[50px] animate-pulse rounded-xl bg-stone-200" />
            </div>
            <div className="grid gap-2.5 pt-2 sm:grid-cols-2">
              <div className="h-12 animate-pulse rounded-xl bg-stone-200" />
              <div className="h-12 animate-pulse rounded-xl bg-stone-200" />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export const ProductDetail: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const { t } = useLanguage();
  const [product, setProduct] = useState<Product | null>(null);
  const [relatedProducts, setRelatedProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let cancelled = false;
    if (typeof window !== 'undefined') {
      window.scrollTo({ top: 0, behavior: 'auto' });
    }

    async function load() {
      if (!id) {
        setLoading(false);
        setError('missing-id');
        return;
      }
      setLoading(true);
      setError(null);
      setProduct(null);
      setRelatedProducts([]);

      try {
        const data = await api.getProductById(id);
        if (cancelled) return;
        setProduct(data);

        let catalog: Product[] = [];
        try {
          catalog = await api.getProducts();
        } catch {
          catalog = getFallbackProducts();
        }
        if (cancelled) return;
        if (!catalog || catalog.length === 0) catalog = getFallbackProducts();

        if (catalog.length <= 1) {
          const merged = [...catalog];
          for (const item of getFallbackProducts()) {
            if (item.id !== data.id && !merged.some((existing) => existing.id === item.id)) {
              merged.push(item);
            }
          }
          catalog = merged;
        }
        setRelatedProducts(pickRelatedProducts(data, catalog));
      } catch (err) {
        if (cancelled) return;
        const fallback = getFallbackProducts().find((item) => item.id === id);
        if (fallback) {
          setProduct(fallback);
          setRelatedProducts(pickRelatedProducts(fallback, getFallbackProducts()));
        } else {
          setError(err instanceof Error ? err.message : 'load-failed');
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    load();
    return () => {
      cancelled = true;
    };
  }, [id, reloadKey]);

  if (loading) {
    return <ProductDetailSkeleton />;
  }

  if (error || !product) {
    return (
      <div className="w-full bg-stone-50 px-4 py-16 sm:px-6 lg:px-8">
        <div className="mx-auto flex max-w-lg flex-col items-center rounded-3xl border border-stone-200 bg-white px-6 py-12 text-center shadow-sm">
          <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-red-50 text-red-600">
            <AlertCircle className="h-7 w-7" aria-hidden="true" />
          </span>
          <h1 className="mt-4 text-2xl font-black tracking-tight text-brand-black">
            {t('product.errorTitle')}
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-stone-500">
            {t('product.errorBody')}
          </p>
          <div className="mt-6 flex flex-wrap items-center justify-center gap-2.5">
            <button
              type="button"
              onClick={() => setReloadKey((value) => value + 1)}
              className="inline-flex items-center gap-2 rounded-xl bg-brand-black px-4 py-2.5 text-xs font-extrabold text-white transition hover:bg-brand-slate focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-black focus-visible:ring-offset-2"
            >
              <RefreshCw className="h-3.5 w-3.5 text-brand-volt" aria-hidden="true" />
              {t('product.retry')}
            </button>
            <Link
              to="/catalog"
              className="inline-flex items-center gap-2 rounded-xl border border-stone-300 bg-white px-4 py-2.5 text-xs font-extrabold text-brand-black transition hover:border-brand-black"
            >
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
              {t('product.backToCatalog')}
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <ProductDetailView key={product.id} product={product} relatedProducts={relatedProducts} />
  );
};
