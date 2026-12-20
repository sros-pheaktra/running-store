import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  ArrowUpRight,
  Backpack,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  CreditCard,
  Droplets,
  Flame,
  Footprints,
  Heart,
  Instagram,
  Mail,
  MapPin,
  Music2,
  Phone,
  QrCode,
  RefreshCw,
  Ruler,
  Send,
  ShieldCheck,
  Shirt,
  ShoppingBag,
  Sparkles,
  Sun,
  Truck,
  Wind,
} from 'lucide-react';
import { api } from '../services/api';
import { Product } from '../types';
import { useCartStore } from '../store/cartStore';
import { useFavoritesStore } from '../store/favoritesStore';
import { useLanguage } from '../context/LanguageContext';
import {
  getCategoryLabel,
  getFallbackProducts,
  HOME_COLLECTIONS,
} from '../lib/catalog';
import { SizeGuideModal } from '../components/SizeGuideModal';

const HERO_SLIDES = [
  {
    id: 'riverside',
    desktop: '/home/hero-desktop-1.svg',
    mobile: '/home/hero-mobile-1.svg',
    eyebrowKey: 'hero.eyebrow1',
    headlineKey: 'hero.headline',
    bodyKey: 'hero.body',
    primaryTo: '/catalog?sort=newest',
  },
  {
    id: 'heat',
    desktop: '/home/hero-desktop-2.svg',
    mobile: '/home/hero-mobile-2.svg',
    eyebrowKey: 'hero.eyebrow2',
    headlineKey: 'hero.headline2',
    bodyKey: 'hero.body2',
    primaryTo: '/catalog?department=APPAREL',
  },
  {
    id: 'khqr',
    desktop: '/home/hero-desktop-3.svg',
    mobile: '/home/hero-mobile-3.svg',
    eyebrowKey: 'hero.eyebrow3',
    headlineKey: 'hero.headline3',
    bodyKey: 'hero.body3',
    primaryTo: '/catalog',
  },
] as const;

const CATEGORY_TILES = [
  {
    id: 'tops',
    titleKey: 'home.tile.tops.title',
    bodyKey: 'home.tile.tops.body',
    to: HOME_COLLECTIONS.tops,
    icon: Shirt,
    surface:
      'border-lime-200/80 bg-gradient-to-br from-lime-100 via-white to-stone-100',
    glow: 'bg-brand-volt/40',
    iconBox: 'bg-brand-black text-brand-volt',
    title: 'text-brand-black',
    body: 'text-stone-600',
    index: 'text-brand-black/20',
    cta: 'text-brand-black',
  },
  {
    id: 'shorts',
    titleKey: 'home.tile.shorts.title',
    bodyKey: 'home.tile.shorts.body',
    to: HOME_COLLECTIONS.shorts,
    icon: Footprints,
    surface:
      'border-orange-200/80 bg-gradient-to-br from-orange-100 via-stone-50 to-white',
    glow: 'bg-brand-orange/30',
    iconBox: 'bg-brand-orange text-white',
    title: 'text-brand-black',
    body: 'text-stone-600',
    index: 'text-brand-orange/30',
    cta: 'text-brand-black',
  },
  {
    id: 'hydration',
    titleKey: 'home.tile.hydration.title',
    bodyKey: 'home.tile.hydration.body',
    to: HOME_COLLECTIONS.hydration,
    icon: Droplets,
    surface:
      'border-teal-900 bg-gradient-to-br from-teal-900 via-brand-slate to-brand-black',
    glow: 'bg-teal-400/25',
    iconBox: 'bg-brand-volt text-brand-black',
    title: 'text-white',
    body: 'text-stone-300',
    index: 'text-white/20',
    cta: 'text-brand-volt',
  },
  {
    id: 'caps',
    titleKey: 'home.tile.caps.title',
    bodyKey: 'home.tile.caps.body',
    to: HOME_COLLECTIONS.caps,
    icon: Sun,
    surface:
      'border-stone-800 bg-gradient-to-br from-stone-800 via-brand-black to-black',
    glow: 'bg-brand-orange/30',
    iconBox: 'bg-white text-brand-black',
    title: 'text-white',
    body: 'text-stone-300',
    index: 'text-white/20',
    cta: 'text-brand-orange',
  },
] as const;

const TRUST_ITEMS = [
  {
    icon: Wind,
    titleKey: 'trust.item1.title',
    bodyKey: 'trust.item1.body',
    iconBox: 'bg-brand-volt text-brand-black',
  },
  {
    icon: QrCode,
    titleKey: 'trust.item2.title',
    bodyKey: 'trust.item2.body',
    iconBox: 'bg-brand-black text-brand-volt',
  },
  {
    icon: Truck,
    titleKey: 'trust.item3.title',
    bodyKey: 'trust.item3.body',
    iconBox: 'bg-brand-orange text-white',
  },
  {
    icon: RefreshCw,
    titleKey: 'trust.item4.title',
    bodyKey: 'trust.item4.body',
    iconBox: 'bg-teal-900 text-teal-100',
  },
] as const;

const PROMO_ITEMS = [
  { icon: Shirt, key: 'promo.item1' },
  { icon: Wind, key: 'promo.item2' },
  { icon: Backpack, key: 'promo.item3' },
  { icon: Droplets, key: 'promo.item4' },
] as const;

const RACE_KIT_LINK = `/catalog?categories=${encodeURIComponent(
  'Short Sleeves T-Shirt,Shorts,Tank Top,Socks,Cap,Flask'
)}`;

const COMMUNITY_TILES = [
  {
    id: 'telegram',
    href: 'https://t.me/khmerpace',
    image: '/home/community-telegram.svg',
    titleKey: 'community.telegram.title',
    bodyKey: 'community.telegram.body',
    ctaKey: 'community.join',
    icon: Send,
    iconBox: 'bg-sky-500 text-white',
  },
  {
    id: 'instagram',
    href: 'https://www.instagram.com/khmerpace',
    image: '/home/community-instagram.svg',
    titleKey: 'community.instagram.title',
    bodyKey: 'community.instagram.body',
    ctaKey: 'community.follow',
    icon: Instagram,
    iconBox: 'bg-gradient-to-br from-fuchsia-500 to-orange-400 text-white',
  },
  {
    id: 'tiktok',
    href: 'https://www.tiktok.com/@khmerpace',
    image: '/home/community-tiktok.svg',
    titleKey: 'community.tiktok.title',
    bodyKey: 'community.tiktok.body',
    ctaKey: 'community.follow',
    icon: Music2,
    iconBox: 'bg-teal-400 text-brand-black',
  },
] as const;

const FEATURED_LIMIT = 8;

export const Home: React.FC = () => {
  const { t } = useLanguage();
  const addItem = useCartStore((s) => s.addItem);
  const favoriteIds = useFavoritesStore((s) => s.productIds);
  const toggleFavorite = useFavoritesStore((s) => s.toggleFavorite);
  const navigate = useNavigate();

  const [sizeGuideOpen, setSizeGuideOpen] = useState(false);

  const [currentSlide, setCurrentSlide] = useState(0);
  const [heroPaused, setHeroPaused] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(false);
  const touchStartX = useRef<number | null>(null);

  const [products, setProducts] = useState<Product[]>([]);
  const [productsLoading, setProductsLoading] = useState(true);
  const [productsError, setProductsError] = useState<string | null>(null);
  const [usingFallback, setUsingFallback] = useState(false);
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
    const mediaQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    setReducedMotion(mediaQuery.matches);
    const handleChange = (event: MediaQueryListEvent) => setReducedMotion(event.matches);
    mediaQuery.addEventListener?.('change', handleChange);
    return () => mediaQuery.removeEventListener?.('change', handleChange);
  }, []);

  const nextSlide = useCallback(() => {
    setCurrentSlide((prev) => (prev + 1) % HERO_SLIDES.length);
  }, []);

  const prevSlide = useCallback(() => {
    setCurrentSlide((prev) => (prev - 1 + HERO_SLIDES.length) % HERO_SLIDES.length);
  }, []);

  useEffect(() => {
    if (heroPaused || reducedMotion) return;
    const timer = window.setInterval(nextSlide, 6500);
    return () => window.clearInterval(timer);
  }, [heroPaused, reducedMotion, nextSlide]);

  useEffect(() => {
    let cancelled = false;

    async function loadFeatured() {
      setProductsLoading(true);
      setProductsError(null);
      try {
        const data = await api.getProducts({ sort: 'newest' });
        if (cancelled) return;
        const activeProducts = (data || []).filter((product) => product.is_active !== false);
        setProducts(activeProducts.slice(0, FEATURED_LIMIT));
        setUsingFallback(false);
      } catch (err: any) {
        if (cancelled) return;
        const fallback = getFallbackProducts({ sort: 'newest' }).slice(0, FEATURED_LIMIT);
        if (fallback.length > 0) {
          setProducts(fallback);
          setUsingFallback(true);
          setProductsError(null);
        } else {
          setProducts([]);
          setUsingFallback(false);
          setProductsError(err?.message || t('home.productsErrorTitle'));
        }
      } finally {
        if (!cancelled) setProductsLoading(false);
      }
    }

    loadFeatured();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reloadKey]);

  const handleTouchStart = (event: React.TouchEvent) => {
    touchStartX.current = event.touches[0]?.clientX ?? null;
  };

  const handleTouchEnd = (event: React.TouchEvent) => {
    if (touchStartX.current === null) return;
    const delta = touchStartX.current - (event.changedTouches[0]?.clientX ?? touchStartX.current);
    if (delta > 48) nextSlide();
    if (delta < -48) prevSlide();
    touchStartX.current = null;
  };

  const handleHeroKeyDown = (event: React.KeyboardEvent) => {
    if (event.key === 'ArrowLeft') {
      event.preventDefault();
      prevSlide();
    } else if (event.key === 'ArrowRight') {
      event.preventDefault();
      nextSlide();
    }
  };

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

  return (
    <div className="w-full bg-white">
      {/* 1. Hero carousel */}
      <section
        aria-roledescription="carousel"
        aria-label={t('hero.eyebrow1')}
        tabIndex={0}
        className="relative w-full select-none overflow-hidden bg-brand-black outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand-volt"
        onMouseEnter={() => setHeroPaused(true)}
        onMouseLeave={() => setHeroPaused(false)}
        onFocus={() => setHeroPaused(true)}
        onBlur={() => setHeroPaused(false)}
        onTouchStart={handleTouchStart}
        onTouchEnd={handleTouchEnd}
        onKeyDown={handleHeroKeyDown}
      >
        <div className="relative h-[clamp(520px,125vw,660px)] w-full sm:h-[min(84vw,560px)] lg:h-[clamp(500px,36.46vw,700px)]">
          {HERO_SLIDES.map((slide, index) => {
            const active = index === currentSlide;
            return (
              <div
                key={slide.id}
                aria-hidden={!active}
                className={`absolute inset-0 transition-opacity duration-700 ease-out ${
                  active ? 'z-10 opacity-100' : 'pointer-events-none z-0 opacity-0'
                }`}
              >
                <picture className="absolute inset-0 block h-full w-full">
                  <source media="(min-width: 1024px)" srcSet={slide.desktop} />
                  <img
                    src={slide.mobile}
                    alt=""
                    draggable={false}
                    className="h-full w-full object-cover object-center"
                  />
                </picture>
                <div className="absolute inset-0 bg-gradient-to-r from-brand-black/95 via-brand-black/60 to-transparent lg:via-brand-black/45" />
                <div className="absolute inset-0 bg-gradient-to-t from-brand-black/90 via-brand-black/10 to-transparent lg:from-brand-black/60" />

                <div className="relative flex h-full w-full items-end lg:items-center">
                  <div className="mx-auto w-full max-w-[1600px] px-4 pb-20 sm:px-6 sm:pb-24 lg:px-10 lg:pb-0 xl:px-16">
                    <div
                      className={`max-w-xl transition-all duration-700 lg:max-w-2xl ${
                        active ? 'translate-y-0 opacity-100' : 'translate-y-3 opacity-0'
                      }`}
                    >
                      <span className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/10 px-3 py-1 text-[10px] font-extrabold uppercase tracking-[0.18em] text-brand-volt backdrop-blur-sm sm:text-[11px]">
                        <Sparkles className="h-3 w-3 shrink-0" aria-hidden="true" />
                        {t(slide.eyebrowKey)}
                      </span>
                      {(() => {
                        const Heading = active ? 'h1' : 'p';
                        return (
                          <Heading className="mt-4 text-[2.35rem] font-black leading-[1.04] tracking-tight text-white sm:text-5xl lg:text-6xl xl:text-7xl">
                            {t(slide.headlineKey)}
                          </Heading>
                        );
                      })()}
                      <p className="mt-4 max-w-lg text-sm leading-relaxed text-stone-200 sm:text-base lg:mt-5 lg:max-w-xl lg:text-lg">
                        {t(slide.bodyKey)}
                      </p>
                      <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:items-center lg:mt-8">
                        <Link
                          to={slide.primaryTo}
                          tabIndex={active ? 0 : -1}
                          className="inline-flex items-center justify-center gap-2 rounded-full bg-brand-volt px-6 py-3.5 text-sm font-extrabold text-brand-black shadow-lg shadow-brand-volt/20 transition hover:bg-lime-300"
                        >
                          {t('hero.ctaPrimary')}
                          <ArrowRight className="h-4 w-4" aria-hidden="true" />
                        </Link>
                        <button
                          type="button"
                          tabIndex={active ? 0 : -1}
                          onClick={() => setSizeGuideOpen(true)}
                          className="inline-flex items-center justify-center gap-2 rounded-full border border-white/30 bg-white/10 px-6 py-3.5 text-sm font-extrabold text-white backdrop-blur-sm transition hover:border-white hover:bg-white/20"
                        >
                          <Ruler className="h-4 w-4" aria-hidden="true" />
                          {t('hero.ctaSecondary')}
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        {/* Carousel controls */}
        <div className="pointer-events-none absolute inset-x-0 bottom-4 z-20 mx-auto flex w-full max-w-[1600px] items-center justify-between px-4 sm:bottom-6 sm:px-6 lg:px-10 xl:px-16">
          <div className="pointer-events-auto flex items-center gap-2 rounded-full bg-black/35 px-2.5 py-1.5 backdrop-blur-sm">
            {HERO_SLIDES.map((slide, index) => (
              <button
                key={slide.id}
                type="button"
                onClick={() => setCurrentSlide(index)}
                aria-label={t('hero.goTo', { number: index + 1 })}
                aria-current={index === currentSlide ? 'true' : undefined}
                className={`h-2 rounded-full transition-all ${
                  index === currentSlide
                    ? 'w-7 bg-brand-volt'
                    : 'w-2 bg-white/50 hover:bg-white/90'
                }`}
              />
            ))}
          </div>

          <div className="pointer-events-auto flex items-center gap-2">
            <button
              type="button"
              onClick={prevSlide}
              aria-label={t('hero.prev')}
              className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-white/20 bg-black/35 text-white backdrop-blur-sm transition hover:border-brand-volt hover:bg-brand-black hover:text-brand-volt sm:h-10 sm:w-10"
            >
              <ChevronLeft className="h-4 w-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={nextSlide}
              aria-label={t('hero.next')}
              className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-white/20 bg-black/35 text-white backdrop-blur-sm transition hover:border-brand-volt hover:bg-brand-black hover:text-brand-volt sm:h-10 sm:w-10"
            >
              <ChevronRight className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>
      </section>

      {/* 2. Shop by category */}
      <section className="w-full px-4 py-14 sm:px-6 sm:py-16 lg:px-10 lg:py-20 xl:px-16">
        <div className="mx-auto w-full max-w-[1600px]">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
            <div className="max-w-2xl">
              <p className="text-[11px] font-extrabold uppercase tracking-[0.2em] text-brand-orange">
                {t('home.categoriesEyebrow')}
              </p>
              <h2 className="mt-2 text-3xl font-black tracking-tight text-brand-black sm:text-4xl">
                {t('home.shopByCategory')}
              </h2>
              <p className="mt-2 text-sm leading-relaxed text-stone-500 sm:text-base">
                {t('home.categorySubtitle')}
              </p>
            </div>
            <Link
              to="/catalog"
              className="inline-flex shrink-0 items-center gap-1.5 text-sm font-extrabold text-brand-black underline decoration-brand-volt decoration-2 underline-offset-4 transition hover:text-brand-orange"
            >
              {t('home.viewAll')}
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </div>

          <div className="mt-8 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {CATEGORY_TILES.map((tile, index) => {
              const Icon = tile.icon;
              return (
                <Link
                  key={tile.id}
                  to={tile.to}
                  className={`group relative flex min-h-[280px] flex-col justify-between overflow-hidden rounded-3xl border p-6 transition duration-300 hover:-translate-y-1 hover:shadow-xl sm:min-h-[320px] lg:min-h-[360px] ${tile.surface}`}
                >
                  <div
                    aria-hidden="true"
                    className={`pointer-events-none absolute -right-12 -top-12 h-48 w-48 rounded-full blur-3xl ${tile.glow}`}
                  />
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute -bottom-14 -right-10 h-44 w-44 rounded-full border-[20px] border-current opacity-[0.07] transition duration-500 group-hover:scale-110"
                  />

                  <div className="relative flex items-start justify-between">
                    <span
                      className={`inline-flex h-12 w-12 items-center justify-center rounded-2xl shadow-sm ${tile.iconBox}`}
                    >
                      <Icon className="h-5 w-5" aria-hidden="true" />
                    </span>
                    <span className={`text-xs font-black tracking-widest ${tile.index}`}>
                      {String(index + 1).padStart(2, '0')}
                    </span>
                  </div>

                  <div className="relative mt-8">
                    <h3
                      className={`text-xl font-black leading-tight tracking-tight sm:text-2xl ${tile.title}`}
                    >
                      {t(tile.titleKey)}
                    </h3>
                    <p className={`mt-2 text-xs leading-relaxed sm:text-sm ${tile.body}`}>
                      {t(tile.bodyKey)}
                    </p>
                    <span
                      className={`mt-5 inline-flex items-center gap-1.5 text-xs font-extrabold ${tile.cta}`}
                    >
                      {t('home.shopNow')}
                      <ArrowRight
                        className="h-3.5 w-3.5 transition group-hover:translate-x-1"
                        aria-hidden="true"
                      />
                    </span>
                  </div>
                </Link>
              );
            })}
          </div>
        </div>
      </section>

      {/* 3. Featured / Best Sellers */}
      <section className="w-full border-y border-stone-200/70 bg-stone-50 px-4 py-14 sm:px-6 sm:py-16 lg:px-10 lg:py-20 xl:px-16">
        <div className="mx-auto w-full max-w-[1600px]">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
            <div className="max-w-2xl">
              <p className="inline-flex items-center gap-2 text-[11px] font-extrabold uppercase tracking-[0.2em] text-brand-orange">
                <span className="relative flex h-2 w-2" aria-hidden="true">
                  <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-brand-orange opacity-60" />
                  <span className="relative inline-flex h-2 w-2 rounded-full bg-brand-orange" />
                </span>
                {t('home.featuredEyebrow')}
              </p>
              <h2 className="mt-2 text-3xl font-black tracking-tight text-brand-black sm:text-4xl">
                {t('home.featuredTitle')}
              </h2>
              <p className="mt-2 text-sm leading-relaxed text-stone-500 sm:text-base">
                {t('home.featuredSubtitle')}
              </p>
            </div>
            <Link
              to="/catalog"
              className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-stone-300 bg-white px-4 py-2.5 text-xs font-extrabold text-brand-black transition hover:border-brand-black hover:bg-brand-black hover:text-brand-volt"
            >
              {t('home.browseCatalog')}
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          </div>

          {usingFallback && !productsLoading && (
            <div
              role="status"
              className="mt-6 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs font-semibold leading-relaxed text-amber-900"
            >
              {t('home.offlineNotice')}
            </div>
          )}

          {productsLoading ? (
            <div aria-busy="true" aria-live="polite">
              <span className="sr-only">{t('home.loadingProducts')}</span>
              <div className="mt-8 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                {Array.from({ length: 8 }).map((_, index) => (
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
          ) : productsError ? (
            <div className="mt-8 flex flex-col items-center rounded-3xl border border-stone-200 bg-white px-6 py-14 text-center">
              <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-red-50 text-red-600">
                <RefreshCw className="h-6 w-6" aria-hidden="true" />
              </span>
              <h3 className="mt-4 text-lg font-black text-brand-black">
                {t('home.productsErrorTitle')}
              </h3>
              <p className="mt-1.5 max-w-md text-sm leading-relaxed text-stone-500">
                {t('home.productsErrorBody')}
              </p>
              <button
                type="button"
                onClick={() => setReloadKey((key) => key + 1)}
                className="mt-5 rounded-full bg-brand-black px-5 py-2.5 text-xs font-extrabold text-brand-volt transition hover:bg-brand-slate"
              >
                {t('home.retry')}
              </button>
            </div>
          ) : products.length === 0 ? (
            <div className="mt-8 flex flex-col items-center rounded-3xl border border-dashed border-stone-300 bg-white px-6 py-14 text-center">
              <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-stone-100 text-stone-500">
                <ShoppingBag className="h-6 w-6" aria-hidden="true" />
              </span>
              <h3 className="mt-4 text-lg font-black text-brand-black">
                {t('home.emptyTitle')}
              </h3>
              <p className="mt-1.5 max-w-md text-sm leading-relaxed text-stone-500">
                {t('home.emptyBody')}
              </p>
              <Link
                to="/catalog"
                className="mt-5 inline-flex items-center gap-1.5 rounded-full bg-brand-black px-5 py-2.5 text-xs font-extrabold text-brand-volt transition hover:bg-brand-slate"
              >
                {t('home.browseCatalog')}
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
            </div>
          ) : (
            <div className="mt-8 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
              {products.map((product) => {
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
      </section>

      {/* 4. Local trust strip */}
      <section
        id="delivery"
        className="w-full scroll-mt-28 px-4 py-14 sm:px-6 sm:py-16 lg:px-10 lg:py-20 xl:px-16"
      >
        <div className="mx-auto w-full max-w-[1600px]">
          <div className="max-w-2xl">
            <p className="text-[11px] font-extrabold uppercase tracking-[0.2em] text-brand-orange">
              {t('trust.eyebrow')}
            </p>
            <h2 className="mt-2 text-3xl font-black tracking-tight text-brand-black sm:text-4xl">
              {t('trust.title')}
            </h2>
          </div>

          <div className="mt-8 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {TRUST_ITEMS.map((item) => {
              const Icon = item.icon;
              return (
                <div
                  key={item.titleKey}
                  className="rounded-2xl border border-stone-200 bg-stone-50/70 p-5 transition duration-300 hover:-translate-y-0.5 hover:border-brand-black/20 hover:bg-white hover:shadow-sm sm:p-6"
                >
                  <span
                    className={`inline-flex h-11 w-11 items-center justify-center rounded-xl ${item.iconBox}`}
                  >
                    <Icon className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <h3 className="mt-4 text-sm font-black tracking-tight text-brand-black sm:text-base">
                    {t(item.titleKey)}
                  </h3>
                  <p className="mt-1.5 text-xs leading-relaxed text-stone-600 sm:text-sm">
                    {t(item.bodyKey)}
                  </p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* 5. Mid-page promo banner */}
      <section className="w-full px-4 pb-14 sm:px-6 sm:pb-16 lg:px-10 lg:pb-20 xl:px-16">
        <div className="mx-auto w-full max-w-[1600px]">
          <div className="relative overflow-hidden rounded-[2rem] bg-brand-black text-white">
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -right-24 -top-24 h-96 w-96 rounded-full bg-brand-orange/30 blur-3xl"
            />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -bottom-32 left-1/3 h-80 w-80 rounded-full bg-brand-volt/20 blur-3xl"
            />

            <div className="relative grid grid-cols-1 gap-10 p-6 sm:p-10 lg:grid-cols-[1.1fr_0.9fr] lg:items-center lg:p-14">
              <div>
                <p className="text-[11px] font-extrabold uppercase tracking-[0.2em] text-brand-volt">
                  {t('promo.eyebrow')}
                </p>
                <h2 className="mt-3 text-3xl font-black leading-tight tracking-tight sm:text-4xl lg:text-5xl">
                  {t('promo.title')}
                </h2>
                <p className="mt-2 text-lg font-extrabold text-brand-orange sm:text-xl">
                  {t('promo.kitLabel')}
                </p>
                <p className="mt-4 max-w-xl text-sm leading-relaxed text-stone-300 sm:text-base">
                  {t('promo.body')}
                </p>

                <div className="mt-6 grid max-w-lg grid-cols-1 gap-2.5 sm:grid-cols-2">
                  {PROMO_ITEMS.map((item) => {
                    const Icon = item.icon;
                    return (
                      <div
                        key={item.key}
                        className="flex items-center gap-2.5 rounded-xl border border-white/10 bg-white/5 px-3 py-2.5 text-xs font-bold text-stone-100"
                      >
                        <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-brand-volt/15 text-brand-volt">
                          <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                        </span>
                        {t(item.key)}
                      </div>
                    );
                  })}
                </div>

                <div className="mt-7 flex flex-col gap-3 sm:flex-row sm:items-center">
                  <Link
                    to={RACE_KIT_LINK}
                    className="inline-flex items-center justify-center gap-2 rounded-full bg-brand-volt px-6 py-3.5 text-sm font-extrabold text-brand-black transition hover:bg-lime-300"
                  >
                    {t('promo.cta')}
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </Link>
                  <button
                    type="button"
                    onClick={() => setSizeGuideOpen(true)}
                    className="inline-flex items-center justify-center gap-2 rounded-full border border-white/25 bg-white/5 px-6 py-3.5 text-sm font-extrabold text-white transition hover:border-white hover:bg-white/10"
                  >
                    <Ruler className="h-4 w-4" aria-hidden="true" />
                    {t('promo.sizeGuide')}
                  </button>
                </div>
              </div>

              {/* Race kit visual */}
              <div className="relative overflow-hidden rounded-3xl border border-white/10 bg-gradient-to-br from-white/[0.09] to-white/[0.02] p-5 sm:p-6">
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute -right-6 -top-10 select-none text-[10rem] font-black leading-none text-white/[0.04]"
                >
                  21.1
                </div>
                <div className="relative flex items-center justify-between gap-3">
                  <span className="rounded-full bg-brand-volt px-3 py-1 text-[10px] font-extrabold uppercase tracking-wider text-brand-black">
                    {t('promo.badge')}
                  </span>
                  <span className="text-xs font-extrabold uppercase tracking-[0.22em] text-stone-400">
                    21.1K
                  </span>
                </div>

                <div className="relative mt-8 flex items-end justify-between gap-4">
                  <div className="min-w-0">
                    <p className="text-[11px] font-extrabold uppercase tracking-[0.2em] text-brand-orange">
                      {t('promo.distanceLabel')}
                    </p>
                    <p className="mt-1.5 text-2xl font-black leading-tight tracking-tight sm:text-3xl">
                      {t('promo.kitLabel')}
                    </p>
                    <p className="mt-1.5 text-xs text-stone-400">{t('footer.location')}</p>
                  </div>
                  <div className="flex h-20 w-20 shrink-0 flex-col items-center justify-center rounded-2xl border border-dashed border-brand-volt/50 bg-brand-volt/5 text-center">
                    <span className="text-2xl font-black leading-none text-brand-volt">21</span>
                    <span className="mt-1 text-[9px] font-extrabold uppercase tracking-wider text-stone-400">
                      KM
                    </span>
                  </div>
                </div>

                <div className="relative mt-6 grid grid-cols-2 gap-2.5">
                  {PROMO_ITEMS.map((item) => {
                    const Icon = item.icon;
                    return (
                      <div
                        key={item.key}
                        className="flex items-center gap-2 rounded-xl border border-white/10 bg-black/30 px-3 py-2.5 text-[11px] font-bold text-stone-200"
                      >
                        <Icon className="h-3.5 w-3.5 shrink-0 text-brand-volt" aria-hidden="true" />
                        <span className="truncate">{t(item.key)}</span>
                      </div>
                    );
                  })}
                </div>

                <div className="relative mt-5 flex items-center gap-2 text-[11px] font-semibold text-stone-400">
                  <Check className="h-3.5 w-3.5 shrink-0 text-brand-volt" aria-hidden="true" />
                  <span>{t('trust.item2.body')}</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 6. Community photo strip */}
      <section className="w-full border-y border-stone-200/70 bg-stone-50 px-4 py-14 sm:px-6 sm:py-16 lg:px-10 lg:py-20 xl:px-16">
        <div className="mx-auto w-full max-w-[1600px]">
          <div className="max-w-2xl">
            <p className="text-[11px] font-extrabold uppercase tracking-[0.2em] text-brand-orange">
              {t('community.eyebrow')}
            </p>
            <h2 className="mt-2 text-3xl font-black tracking-tight text-brand-black sm:text-4xl">
              {t('community.title')}
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-stone-500 sm:text-base">
              {t('community.body')}
            </p>
          </div>

          <div className="mt-8 grid grid-cols-1 gap-4 sm:grid-cols-3">
            {COMMUNITY_TILES.map((tile) => {
              const Icon = tile.icon;
              return (
                <a
                  key={tile.id}
                  href={tile.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="group relative block aspect-[16/10] overflow-hidden rounded-3xl bg-brand-black sm:aspect-[4/5]"
                >
                  <img
                    src={tile.image}
                    alt=""
                    loading="lazy"
                    className="absolute inset-0 h-full w-full object-cover transition duration-700 group-hover:scale-105"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-brand-black via-brand-black/40 to-black/10" />

                  <div className="absolute inset-x-0 top-0 flex items-start justify-between p-4 sm:p-5">
                    <span
                      className={`inline-flex h-10 w-10 items-center justify-center rounded-full shadow-lg ${tile.iconBox}`}
                    >
                      <Icon className="h-4 w-4" aria-hidden="true" />
                    </span>
                    <span className="inline-flex items-center gap-1 rounded-full border border-white/25 bg-black/25 px-2.5 py-1 text-[10px] font-extrabold uppercase tracking-wider text-white backdrop-blur-sm transition group-hover:border-brand-volt group-hover:text-brand-volt">
                      {t(tile.ctaKey)}
                      <ArrowUpRight className="h-3 w-3" aria-hidden="true" />
                    </span>
                  </div>

                  <div className="absolute inset-x-0 bottom-0 p-4 sm:p-5">
                    <h3 className="text-lg font-black leading-tight tracking-tight text-white sm:text-2xl">
                      {t(tile.titleKey)}
                    </h3>
                    <p className="mt-1.5 text-xs leading-relaxed text-stone-200 sm:text-sm">
                      {t(tile.bodyKey)}
                    </p>
                  </div>
                </a>
              );
            })}
          </div>
        </div>
      </section>

      {/* 7. Footer */}
      <footer className="w-full bg-brand-black text-stone-300">
        <div className="mx-auto w-full max-w-[1600px] px-4 py-14 sm:px-6 lg:px-10 lg:py-16 xl:px-16">
          <div className="grid grid-cols-1 gap-10 md:grid-cols-2 lg:grid-cols-[1.4fr_0.8fr_1fr_1fr]">
            {/* Brand */}
            <div>
              <Link
                to="/"
                aria-label="KHMER PACE home"
                className="inline-flex rounded-2xl bg-white px-4 py-2.5"
              >
                <img
                  src="/khmer-pace-logo.svg"
                  alt="KHMER PACE"
                  className="h-10 w-auto object-contain sm:h-11"
                />
              </Link>
              <p className="mt-4 max-w-sm text-sm leading-relaxed text-stone-400">
                {t('footer.about')}
              </p>
              <div className="mt-5">
                <p className="text-[11px] font-extrabold uppercase tracking-[0.18em] text-stone-500">
                  {t('footer.followUs')}
                </p>
                <div className="mt-2.5 flex items-center gap-2">
                  <a
                    href="https://t.me/khmerpace"
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label="Telegram"
                    className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-white/15 text-stone-300 transition hover:border-brand-volt hover:text-brand-volt"
                  >
                    <Send className="h-4 w-4" aria-hidden="true" />
                  </a>
                  <a
                    href="https://www.instagram.com/khmerpace"
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label="Instagram"
                    className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-white/15 text-stone-300 transition hover:border-brand-volt hover:text-brand-volt"
                  >
                    <Instagram className="h-4 w-4" aria-hidden="true" />
                  </a>
                  <a
                    href="https://www.tiktok.com/@khmerpace"
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label="TikTok"
                    className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-white/15 text-stone-300 transition hover:border-brand-volt hover:text-brand-volt"
                  >
                    <Music2 className="h-4 w-4" aria-hidden="true" />
                  </a>
                </div>
              </div>
            </div>

            {/* Quick links */}
            <div>
              <h3 className="text-xs font-extrabold uppercase tracking-[0.18em] text-white">
                {t('footer.quickLinks')}
              </h3>
              <ul className="mt-4 space-y-2.5 text-sm">
                <li>
                  <Link to="/catalog" className="transition hover:text-brand-volt">
                    {t('footer.shop')}
                  </Link>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => setSizeGuideOpen(true)}
                    className="text-left transition hover:text-brand-volt"
                  >
                    {t('footer.sizeGuide')}
                  </button>
                </li>
                <li>
                  <a href="#delivery" className="transition hover:text-brand-volt">
                    {t('footer.deliveryReturns')}
                  </a>
                </li>
                <li>
                  <Link to="/account" className="transition hover:text-brand-volt">
                    {t('footer.trackOrder')}
                  </Link>
                </li>
              </ul>
            </div>

            {/* Contact */}
            <div>
              <h3 className="text-xs font-extrabold uppercase tracking-[0.18em] text-white">
                {t('footer.contact')}
              </h3>
              <ul className="mt-4 space-y-3 text-sm">
                <li className="flex items-start gap-2.5">
                  <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-brand-volt" aria-hidden="true" />
                  <span className="text-stone-300">{t('footer.location')}</span>
                </li>
                <li className="flex items-start gap-2.5">
                  <Phone className="mt-0.5 h-4 w-4 shrink-0 text-brand-volt" aria-hidden="true" />
                  <a href="tel:+85512345678" className="transition hover:text-brand-volt">
                    +855 12 345 678
                  </a>
                </li>
                <li className="flex items-start gap-2.5">
                  <Mail className="mt-0.5 h-4 w-4 shrink-0 text-brand-volt" aria-hidden="true" />
                  <a
                    href="mailto:hello@khmerpace.com"
                    className="break-all transition hover:text-brand-volt"
                  >
                    hello@khmerpace.com
                  </a>
                </li>
                <li className="flex items-start gap-2.5">
                  <Clock className="mt-0.5 h-4 w-4 shrink-0 text-brand-volt" aria-hidden="true" />
                  <span className="text-stone-300">{t('footer.hours')}</span>
                </li>
              </ul>
            </div>

            {/* Payments */}
            <div>
              <h3 className="text-xs font-extrabold uppercase tracking-[0.18em] text-white">
                {t('footer.payments')}
              </h3>
              <div className="mt-4 space-y-2">
                <div className="flex items-center gap-3 rounded-xl border border-white/10 bg-white/5 px-3.5 py-3">
                  <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white/10 text-brand-volt">
                    <QrCode className="h-4 w-4" aria-hidden="true" />
                  </span>
                  <div className="min-w-0">
                    <p className="text-xs font-extrabold text-white">ABA PayWay · KHQR</p>
                    <p className="text-[10px] text-stone-400">ABA Mobile / Bakong</p>
                  </div>
                </div>
                <div className="flex items-center gap-3 rounded-xl border border-white/10 bg-white/5 px-3.5 py-3">
                  <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white/10 text-brand-volt">
                    <CreditCard className="h-4 w-4" aria-hidden="true" />
                  </span>
                  <div className="min-w-0">
                    <p className="text-xs font-extrabold text-white">{t('checkout.cardTitle')}</p>
                    <p className="text-[10px] text-stone-400">Visa · Mastercard · UnionPay</p>
                  </div>
                </div>
              </div>
            </div>
          </div>

          <div className="mt-12 flex flex-col gap-3 border-t border-white/10 pt-6 text-xs text-stone-400 sm:flex-row sm:items-center sm:justify-between">
            <p>
              © {new Date().getFullYear()} KHMER PACE. {t('footer.rights')}
            </p>
            <p className="inline-flex items-center gap-2">
              <ShieldCheck className="h-3.5 w-3.5 text-brand-volt" aria-hidden="true" />
              {t('footer.securePay')}
            </p>
          </div>
        </div>
      </footer>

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
          className="fixed bottom-5 left-1/2 z-[80] flex max-w-[calc(100vw-2rem)] -translate-x-1/2 items-center gap-2 rounded-full bg-brand-black px-4 py-2.5 text-xs font-extrabold text-white shadow-2xl ring-1 ring-white/10"
        >
          <Check className="h-4 w-4 shrink-0 text-brand-volt" aria-hidden="true" />
          <span>{toastMessage}</span>
        </div>
      )}
    </div>
  );
};
