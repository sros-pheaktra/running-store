import React, { useCallback, useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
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
  LifeBuoy,
  Truck,
  Wind,
  Glasses,
  Headset,
  Zap,
  Bandage,
  Users,
  Compass,
  HeartPulse,
} from "lucide-react";
import { api } from "../services/api";
import { formatEventSchedule } from "../lib/eventSchedule";
import { HomeContent, Product } from "../types";
import { useCartStore } from "../store/cartStore";
import { useLanguage } from "../context/LanguageContext";
import { getCategoryLabel, HOME_COLLECTIONS } from "../lib/catalog";
import { Footer } from "../components/Footer";
import { RunnerKitSection } from "../components/RunnerKit";

const CATEGORY_TILES = [
  {
    id: "apparel",
    titleKey: "home.tile.apparel.title",
    bodyKey: "home.tile.apparel.body",
    to: HOME_COLLECTIONS.apparel,
    image: "/home/apparel.jpg",
    icon: Shirt,
    surface: "border-brand-stone/20 bg-brand-black",
    iconBox: "bg-brand-black/90 text-brand-volt backdrop-blur-sm",
    title: "text-white",
    body: "text-stone-200",
    index: "text-white/70",
    cta: "text-brand-volt",
  },
  {
    id: "footwear",
    titleKey: "home.tile.footwear.title",
    bodyKey: "home.tile.footwear.body",
    to: HOME_COLLECTIONS.footwear,
    image: "/home/footwear.avif",
    icon: Footprints,
    surface: "border-brand-stone/20 bg-brand-black",
    iconBox: "bg-brand-black/90 text-brand-volt backdrop-blur-sm",
    title: "text-white",
    body: "text-stone-200",
    index: "text-white/70",
    cta: "text-brand-volt",
  },
  {
    id: "accessories",
    titleKey: "home.tile.accessories.title",
    bodyKey: "home.tile.accessories.body",
    to: HOME_COLLECTIONS.accessories,
    image: "/home/accessories.avif",
    icon: Glasses,
    surface: "border-brand-stone/20 bg-brand-black",
    iconBox: "bg-brand-black/90 text-brand-volt backdrop-blur-sm",
    title: "text-white",
    body: "text-stone-200",
    index: "text-white/70",
    cta: "text-brand-volt",
  },
  {
    id: "support",
    titleKey: "home.tile.support.title",
    bodyKey: "home.tile.support.body",
    to: HOME_COLLECTIONS.support,
    image: "/home/support.png",
    icon: Bandage,
    surface: "border-brand-stone/20 bg-brand-black",
    iconBox: "bg-brand-black/90 text-brand-volt backdrop-blur-sm",
    title: "text-white",
    body: "text-stone-200",
    index: "text-white/70",
    cta: "text-brand-volt",
  },
] as const;
const WHY_RUN_ITEMS = [
  {
    icon: Wind,
    titleKey: "whyRun.item1.title",
    bodyKey: "whyRun.item1.body",
    image: "/home/run-mood.webp",
    iconBox: "bg-brand-volt text-brand-black",
  },
  {
    icon: HeartPulse,
    titleKey: "whyRun.item2.title",
    bodyKey: "whyRun.item2.body",
    image: "/home/run-endurance.jpg",
    iconBox: "bg-brand-orange text-white",
  },
  {
    icon: Users,
    titleKey: "whyRun.item3.title",
    bodyKey: "whyRun.item3.body",
    image: "/home/run-community.jpeg",
    iconBox: "bg-brand-black text-brand-volt",
  },
] as const;

const PROMO_ITEMS = [
  { icon: Shirt, key: "promo.item1" },
  { icon: Wind, key: "promo.item2" },
  { icon: Glasses, key: "promo.item3" },
  { icon: Droplets, key: "promo.item4" },
] as const;

const RACE_KIT_LINK = `/catalog?categories=${encodeURIComponent(
  "Short Sleeves T-Shirt,Shorts,Tank Top,Socks,Cap,Flask",
)}`;

const FEATURED_LIMIT = 6;

export const Home: React.FC = () => {
  const { t, language } = useLanguage();
  const addItem = useCartStore((s) => s.addItem);
  const navigate = useNavigate();

  const [currentSlide, setCurrentSlide] = useState(0);
  const [heroPaused, setHeroPaused] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(false);
  const touchStartX = useRef<number | null>(null);

  const [homeContent, setHomeContent] = useState<HomeContent | null>(null);
  const [homeContentLoading, setHomeContentLoading] = useState(true);
  const [eventSlide, setEventSlide] = useState(0);

  useEffect(() => {
    let active = true;
    setHomeContentLoading(true);
    api
      .getHomeContent()
      .then((content) => {
        if (active) setHomeContent(content);
      })
      .catch(() => {
        // No slides are shown until the admin adds them in Home Content.
      })
      .finally(() => {
        if (active) setHomeContentLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const heroSlides = (homeContent?.hero_slides || []).map((slide) => ({
    id: slide.id,
    desktop: slide.desktop_image_url,
    mobile: slide.mobile_image_url || slide.desktop_image_url,
    link: slide.primary_to || "",
  }));

  const eventSlides = (homeContent?.event_slides || []).map((slide) => ({
    id: slide.id,
    image: slide.image_url,
    alt: slide.alt_text || "",
    link: slide.link_url || "",
    title: slide.title || "",
    description: slide.description || "",
    date: formatEventSchedule(
      slide.date,
      language === "km" ? "km-KH" : "en-GB",
    ),
  }));

  const activeHeroIndex = heroSlides.length
    ? currentSlide % heroSlides.length
    : 0;
  const activeEventIndex = eventSlides.length
    ? eventSlide % eventSlides.length
    : 0;
  const activeEvent = eventSlides.length ? eventSlides[activeEventIndex] : null;
  const activeEventLink = activeEvent?.link || "";
  const isExternalEventLink = /^https?:\/\//i.test(activeEventLink);

  const nextEventSlide = useCallback(() => {
    setEventSlide((prev) => (prev + 1) % Math.max(eventSlides.length, 1));
  }, [eventSlides.length]);
  const prevEventSlide = useCallback(() => {
    const count = Math.max(eventSlides.length, 1);
    setEventSlide((prev) => (prev - 1 + count) % count);
  }, [eventSlides.length]);

  const [products, setProducts] = useState<Product[]>([]);
  const [productsLoading, setProductsLoading] = useState(true);
  const [productsError, setProductsError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    const mediaQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
    setReducedMotion(mediaQuery.matches);
    const handleChange = (event: MediaQueryListEvent) =>
      setReducedMotion(event.matches);
    mediaQuery.addEventListener?.("change", handleChange);
    return () => mediaQuery.removeEventListener?.("change", handleChange);
  }, []);

  const nextSlide = useCallback(() => {
    setCurrentSlide((prev) => (prev + 1) % Math.max(heroSlides.length, 1));
  }, [heroSlides.length]);

  const prevSlide = useCallback(() => {
    const count = Math.max(heroSlides.length, 1);
    setCurrentSlide((prev) => (prev - 1 + count) % count);
  }, [heroSlides.length]);

  useEffect(() => {
    if (heroPaused || reducedMotion || heroSlides.length < 2) return;
    const timer = window.setInterval(nextSlide, 6500);
    return () => window.clearInterval(timer);
  }, [heroPaused, reducedMotion, heroSlides.length, nextSlide]);

  useEffect(() => {
    let cancelled = false;

    async function loadFeatured() {
      setProductsLoading(true);
      setProductsError(null);
      try {
        const data = await api.getProducts({ sort: "newest" });
        if (cancelled) return;
        const activeProducts = (data || []).filter(
          (product) => product.is_active !== false,
        );
        setProducts(activeProducts.slice(0, FEATURED_LIMIT));
      } catch (err: any) {
        if (cancelled) return;
        setProducts([]);
        setProductsError(err?.message || t("home.productsErrorTitle"));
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
    const delta =
      touchStartX.current -
      (event.changedTouches[0]?.clientX ?? touchStartX.current);
    if (delta > 48) nextSlide();
    if (delta < -48) prevSlide();
    touchStartX.current = null;
  };

  const handleHeroKeyDown = (event: React.KeyboardEvent) => {
    if (event.key === "ArrowLeft") {
      event.preventDefault();
      prevSlide();
    } else if (event.key === "ArrowRight") {
      event.preventDefault();
      nextSlide();
    }
  };

  const handleQuickAdd = (product: Product) => {
    const variant = (product.variants || []).find((v) => v.stock_quantity > 0);
    if (!variant) {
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
  };

  return (
    <div className="w-full bg-white">
      {/* 1. Hero carousel (only shown when admin has added slides) */}
      {homeContentLoading && heroSlides.length === 0 && (
        <section
          aria-hidden="true"
          className="relative w-full overflow-hidden bg-stone-200"
        >
          <div className="relative h-[clamp(520px,125vw,660px)] w-full animate-pulse sm:h-[min(84vw,560px)] lg:h-[clamp(500px,36.46vw,700px)]">
            <div className="absolute inset-0 bg-gradient-to-br from-stone-200 via-stone-100 to-stone-300" />
            <div className="absolute inset-x-0 bottom-0 h-40 bg-gradient-to-t from-stone-300/60 to-transparent" />
          </div>
        </section>
      )}
      {heroSlides.length > 0 && (
        <section
          aria-roledescription="carousel"
          aria-label={t("hero.eyebrow1")}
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
            {heroSlides.map((slide, index) => {
              const active = index === activeHeroIndex;
              return (
                <div
                  key={slide.id}
                  aria-hidden={!active}
                  className={`absolute inset-0 transition-opacity duration-700 ease-out ${
                    active
                      ? "z-10 opacity-100"
                      : "pointer-events-none z-0 opacity-0"
                  }`}
                >
                  {active && slide.link ? (
                    /^https?:\/\//i.test(slide.link) ? (
                      <a
                        href={slide.link}
                        target="_blank"
                        rel="noopener noreferrer"
                        tabIndex={0}
                        aria-label={t("hero.openLink")}
                        className="absolute inset-0 block h-full w-full focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand-volt"
                      >
                        <picture className="block h-full w-full">
                          <source
                            media="(min-width: 1024px)"
                            srcSet={slide.desktop}
                          />
                          <img
                            src={slide.mobile}
                            alt=""
                            draggable={false}
                            className="h-full w-full object-cover object-center"
                          />
                        </picture>
                      </a>
                    ) : (
                      <Link
                        to={slide.link}
                        tabIndex={0}
                        aria-label={t("hero.openLink")}
                        className="absolute inset-0 block h-full w-full focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand-volt"
                      >
                        <picture className="block h-full w-full">
                          <source
                            media="(min-width: 1024px)"
                            srcSet={slide.desktop}
                          />
                          <img
                            src={slide.mobile}
                            alt=""
                            draggable={false}
                            className="h-full w-full object-cover object-center"
                          />
                        </picture>
                      </Link>
                    )
                  ) : (
                    <picture className="absolute inset-0 block h-full w-full">
                      <source
                        media="(min-width: 1024px)"
                        srcSet={slide.desktop}
                      />
                      <img
                        src={slide.mobile}
                        alt=""
                        draggable={false}
                        className="h-full w-full object-cover object-center"
                      />
                    </picture>
                  )}
                </div>
              );
            })}
          </div>

          {/* Carousel controls */}
          <button
            type="button"
            onClick={prevSlide}
            aria-label={t("hero.prev")}
            className="absolute left-4 top-1/2 z-20 inline-flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full border border-white/20 bg-black/35 text-white backdrop-blur-sm transition hover:border-brand-volt hover:bg-brand-black hover:text-brand-volt sm:left-6 sm:h-10 sm:w-10 lg:left-10 xl:left-16"
          >
            <ChevronLeft className="h-4 w-4" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={nextSlide}
            aria-label={t("hero.next")}
            className="absolute right-4 top-1/2 z-20 inline-flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full border border-white/20 bg-black/35 text-white backdrop-blur-sm transition hover:border-brand-volt hover:bg-brand-black hover:text-brand-volt sm:right-6 sm:h-10 sm:w-10 lg:right-10 xl:right-16"
          >
            <ChevronRight className="h-4 w-4" aria-hidden="true" />
          </button>

          <div className="pointer-events-none absolute inset-x-0 bottom-4 z-20 mx-auto flex w-full max-w-[1600px] justify-center px-4 sm:bottom-6 sm:px-6 lg:px-10 xl:px-16">
            <div className="pointer-events-auto flex items-center gap-2 rounded-full bg-black/35 px-2.5 py-1.5 backdrop-blur-sm">
              {heroSlides.map((slide, index) => (
                <button
                  key={slide.id}
                  type="button"
                  onClick={() => setCurrentSlide(index)}
                  aria-label={t("hero.goTo", { number: index + 1 })}
                  aria-current={index === activeHeroIndex ? "true" : undefined}
                  className={`h-2 w-2 rounded-full transition-colors ${
                    index === activeHeroIndex
                      ? "bg-brand-volt"
                      : "bg-white/50 hover:bg-white/90"
                  }`}
                />
              ))}
            </div>
          </div>
        </section>
      )}

      {/* 2. Featured */}
      <section className="w-full border-y bg-white px-4 py-14 sm:px-6 sm:py-16 lg:px-10 lg:py-20 xl:px-16">
        <div className="mx-auto w-full max-w-[1600px]">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
            <div className="max-w-2xl">
              <p className="inline-flex items-center gap-2 text-[11px] font-extrabold uppercase tracking-[0.2em] text-brand-orange">
                {t("home.featuredEyebrow")}
              </p>
              <h2 className="mt-2 text-3xl font-black tracking-tight text-brand-black sm:text-4xl">
                {t("home.featuredTitle")}
              </h2>
            </div>
            <Link
              to="/catalog"
              className="inline-flex w-fit shrink-0 items-center gap-1.5 self-start rounded-full border border-stone-300 bg-white px-4 py-2.5 text-xs font-extrabold text-brand-black transition hover:border-brand-black hover:bg-brand-black hover:text-brand-volt sm:self-auto"
            >
              {t("home.browseCatalog")}
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          </div>

          {productsLoading ? (
            <div aria-busy="true" aria-live="polite">
              <span className="sr-only">{t("home.loadingProducts")}</span>
              <div className="mt-8 flex snap-x snap-mandatory gap-4 overflow-x-auto py-1 pb-3 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden sm:grid sm:grid-cols-2 sm:overflow-visible sm:pb-0 lg:grid-cols-3 xl:grid-cols-6">
                {Array.from({ length: 6 }).map((_, index) => (
                  <div
                    key={index}
                    className="flex w-[76vw] max-w-[280px] shrink-0 snap-start flex-col overflow-hidden rounded-2xl border border-stone-200 bg-white sm:w-auto sm:max-w-none"
                  >
                    <div className="aspect-square w-full animate-pulse bg-stone-200" />
                    <div className="flex flex-1 flex-col p-4">
                      <div className="flex items-center justify-between gap-2">
                        <div className="h-2.5 w-20 animate-pulse rounded-full bg-stone-200" />
                        <div className="flex shrink-0 items-center -space-x-1">
                          <span className="h-3 w-3 animate-pulse rounded-full bg-stone-200 sm:h-3.5 sm:w-3.5" />
                          <span className="h-3 w-3 animate-pulse rounded-full bg-stone-200 sm:h-3.5 sm:w-3.5" />
                        </div>
                      </div>
                      <div className="mt-1.5 h-3.5 w-4/5 animate-pulse rounded-full bg-stone-200" />
                      <div className="mt-1 h-3.5 w-1/2 animate-pulse rounded-full bg-stone-200" />
                      <div className="mt-2 h-4 w-14 animate-pulse rounded-full bg-stone-200" />
                      <div className="mt-auto pt-3.5">
                        <div className="h-9 w-full animate-pulse rounded-xl bg-stone-200" />
                      </div>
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
                {t("home.productsErrorTitle")}
              </h3>
              <p className="mt-1.5 max-w-md text-sm leading-relaxed text-stone-500">
                {t("home.productsErrorBody")}
              </p>
              <button
                type="button"
                onClick={() => setReloadKey((key) => key + 1)}
                className="mt-5 rounded-full bg-brand-black px-5 py-2.5 text-xs font-extrabold text-brand-volt transition hover:bg-brand-slate"
              >
                {t("home.retry")}
              </button>
            </div>
          ) : products.length === 0 ? (
            <div className="mt-8 flex flex-col items-center rounded-3xl border border-dashed border-stone-300 bg-white px-6 py-14 text-center">
              <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-stone-100 text-stone-500">
                <ShoppingBag className="h-6 w-6" aria-hidden="true" />
              </span>
              <h3 className="mt-4 text-lg font-black text-brand-black">
                {t("home.emptyTitle")}
              </h3>
              <p className="mt-1.5 max-w-md text-sm leading-relaxed text-stone-500">
                {t("home.emptyBody")}
              </p>
              <Link
                to="/catalog"
                className="mt-5 inline-flex items-center gap-1.5 rounded-full bg-brand-black px-5 py-2.5 text-xs font-extrabold text-brand-volt transition hover:bg-brand-slate"
              >
                {t("home.browseCatalog")}
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
            </div>
          ) : (
            <div className="mt-8 flex snap-x snap-mandatory gap-4 overflow-x-auto py-1 pb-3 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden sm:grid sm:grid-cols-2 sm:overflow-visible sm:pb-0 lg:grid-cols-3 xl:grid-cols-6">
              {products.slice(0, FEATURED_LIMIT).map((product) => {
                const variants = product.variants || [];
                const firstAvailable = variants.find(
                  (v) => v.stock_quantity > 0,
                );
                const lowStockVariant = variants.find(
                  (v) => v.stock_quantity > 0 && v.stock_quantity <= 3,
                );
                const image =
                  (firstAvailable || variants[0])?.image_url ||
                  variants.find((v) => v.image_url)?.image_url ||
                  `https://placehold.co/800x1000/0F1115/A3E635?text=${encodeURIComponent(
                    product.name,
                  )}`;
                const colors = Array.from(
                  new Map(
                    variants.map((v) => [v.color, v.color_hex]),
                  ).entries(),
                );
                const categoryLabel = getCategoryLabel(product.category, t);

                return (
                  <article
                    key={product.id}
                    onClick={(event) => {
                      if ((event.target as HTMLElement).closest("button, a"))
                        return;
                      navigate(`/product/${product.id}`);
                    }}
                    className="group flex w-[76vw] max-w-[280px] shrink-0 snap-start cursor-pointer flex-col overflow-hidden rounded-2xl border border-stone-200 bg-white transition duration-300 hover:-translate-y-0.5 hover:border-brand-black/20 hover:shadow-lg sm:w-auto sm:max-w-none"
                  >
                    <div className="relative aspect-square overflow-hidden bg-stone-100">
                      <Link
                        to={`/product/${product.id}`}
                        aria-label={`${t("home.viewDetails")}: ${product.name}`}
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
                            {t("stock.out")}
                          </span>
                        ) : lowStockVariant ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-amber-400 px-2.5 py-1 text-[10px] font-extrabold leading-snug text-brand-black shadow-sm">
                            <Flame
                              className="h-3 w-3 shrink-0"
                              aria-hidden="true"
                            />
                            {t("home.lowStock", {
                              count: lowStockVariant.stock_quantity,
                            })}
                          </span>
                        ) : null}
                      </div>
                    </div>

                    <div className="flex flex-1 flex-col p-4">
                      <div className="flex items-center justify-between gap-2 text-[8px] font-extrabold uppercase tracking-wider text-stone-400 sm:text-[9px]">
                        <span
                          className="min-w-0 flex-1 truncate text-left"
                          title={categoryLabel}
                        >
                          {categoryLabel}
                        </span>
                        {colors.length > 0 && (
                          <div className="flex shrink-0 items-center -space-x-1">
                            {colors.slice(0, 4).map(([colorName, hex]) => (
                              <span
                                key={colorName}
                                title={colorName}
                                style={{ backgroundColor: hex || "#D6D3D1" }}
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

                      <Link to={`/product/${product.id}`} className="mt-1.5">
                        <h3 className="line-clamp-2 text-[15px] font-black leading-snug tracking-tight text-brand-black transition group-hover:text-brand-orange">
                          {product.name}
                        </h3>
                      </Link>

                      <div className="mt-2 flex items-center justify-between gap-3">
                        <span className="text-base font-black text-brand-black">
                          ${Number(product.base_price).toFixed(2)}
                        </span>
                      </div>

                      <div className="mt-auto flex items-center gap-2 pt-3.5">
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
                          {firstAvailable ? t("home.addToBag") : t("stock.out")}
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

      {/* 3. Shop by category */}
      <section className="w-full border-stone-200/70 bg-stone-50 px-4 py-14 sm:px-6 sm:py-16 lg:px-10 lg:py-20 xl:px-16">
        <div className="mx-auto w-full max-w-[1600px]">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
            <div className="max-w-2xl">
              <p className="text-[11px] font-extrabold uppercase tracking-[0.2em] text-brand-orange">
                {t("home.categoriesEyebrow")}
              </p>
              <h2 className="mt-2 text-3xl font-black tracking-tight text-brand-black sm:text-4xl">
                {t("home.shopByCategory")}
              </h2>
            </div>
            <Link
              to="/catalog"
              className="inline-flex shrink-0 items-center gap-1.5 text-sm font-extrabold text-brand-black underline decoration-brand-volt decoration-2 underline-offset-4 transition hover:text-brand-orange"
            >
              {t("home.viewAll")}
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </div>

          <div className="mt-8 flex snap-x snap-mandatory gap-4 overflow-x-auto py-1 pb-3 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden sm:grid sm:grid-cols-2 sm:overflow-visible sm:pb-0 lg:grid-cols-4">
            {CATEGORY_TILES.map((tile, index) => {
              const Icon = tile.icon;
              return (
                <Link
                  key={tile.id}
                  to={tile.to}
                  className={`group relative flex min-h-[280px] w-[78vw] max-w-[320px] shrink-0 snap-start flex-col justify-between overflow-hidden rounded-3xl border p-6 transition duration-300 hover:-translate-y-1 hover:shadow-xl sm:min-h-[320px] sm:w-auto sm:max-w-none lg:min-h-[360px] ${tile.surface}`}
                >
                  {/* Background Image */}
                  <img
                    src={tile.image}
                    alt={t(tile.titleKey)}
                    className="absolute inset-0 h-full w-full object-cover transition duration-500 group-hover:scale-105"
                    loading="lazy"
                  />
                  {/* Gradient Overlay (deepens on hover for description legibility) */}
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/40 to-transparent transition duration-300 group-hover:from-black/90"
                  />

                  <div className="relative z-10 flex items-start justify-between">
                    <span
                      className={`inline-flex h-12 w-12 items-center justify-center rounded-2xl shadow-sm transition-colors duration-300 group-hover:bg-brand-orange ${tile.iconBox}`}
                    >
                      <Icon
                        className="h-5 w-5 transition-colors duration-300 group-hover:text-white"
                        aria-hidden="true"
                      />
                    </span>
                    <span
                      className={`text-xs font-black tracking-widest ${tile.index}`}
                    >
                      {String(index + 1).padStart(2, "0")}
                    </span>
                  </div>

                  <div className="relative z-10 mt-8">
                    <h3
                      className={`text-xl font-black leading-tight tracking-tight sm:text-2xl ${tile.title}`}
                    >
                      {t(tile.titleKey)}
                    </h3>

                    {/* Hover-only description */}
                    <div className="grid grid-rows-[0fr] opacity-0 transition-all duration-300 ease-out group-hover:grid-rows-[1fr] group-hover:opacity-100">
                      <div className="overflow-hidden">
                        <p
                          className={`pt-2 text-xs leading-relaxed sm:text-sm ${tile.body}`}
                        >
                          {t(tile.bodyKey)}
                        </p>
                      </div>
                    </div>

                    <span
                      className={`mt-4 inline-flex items-center gap-1.5 text-xs font-extrabold transition-colors duration-300 group-hover:text-brand-orange ${tile.cta}`}
                    >
                      {t("home.shopNow")}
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

      <RunnerKitSection />

      {/* 4. Why run */}
      <section
        id="delivery"
        className="w-full scroll-mt-28 px-4 py-14 sm:px-6 sm:py-16 lg:px-10 lg:py-20 xl:px-16"
      >
        <div className="mx-auto w-full max-w-[1600px]">
          <div className="max-w-2xl">
            <p className="text-[11px] font-extrabold uppercase tracking-[0.2em] text-brand-orange">
              {t("whyRun.eyebrow")}
            </p>
            <h2 className="mt-2 text-3xl font-black tracking-tight text-brand-black sm:text-4xl">
              {t("whyRun.title")}
            </h2>
          </div>

          <div className="mt-8 flex snap-x snap-mandatory gap-4 overflow-x-auto py-1 pb-3 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden sm:grid sm:grid-cols-2 sm:overflow-visible sm:pb-0 md:grid-cols-3">
            {WHY_RUN_ITEMS.map((item) => (
              <article
                key={item.titleKey}
                className="relative flex min-h-[260px] w-[78vw] max-w-[320px] shrink-0 snap-start flex-col justify-end overflow-hidden rounded-3xl bg-brand-black p-6 text-white sm:min-h-[300px] sm:w-auto sm:max-w-none"
              >
                <img
                  src={item.image}
                  alt={t(item.titleKey)}
                  loading="lazy"
                  className="absolute inset-0 h-full w-full object-cover"
                />
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 "
                />

                <div className="relative z-10">
                  <h3 className="text-xl font-black tracking-tight text-white">
                    {t(item.titleKey)}
                  </h3>
                  <p className="mt-2 text-sm leading-relaxed text-stone-200">
                    {t(item.bodyKey)}
                  </p>
                </div>
              </article>
            ))}
          </div>
        </div>
      </section>

      {/* 5. Mid-page promo banner */}
      <section className="w-full px-4 pb-14 sm:px-6 sm:pb-16 lg:px-10 lg:pb-20 xl:px-16">
        <div className="mx-auto w-full max-w-[1600px]">
          <div className="relative overflow-hidden rounded-[2rem] bg-brand-black text-white">
            <div
              className={`relative grid grid-cols-1 gap-10 p-6 sm:p-10 lg:items-center lg:p-14 ${
                eventSlides.length > 0 ? "lg:grid-cols-[1.08fr_0.92fr]" : ""
              }`}
            >
              <div>
                <p className="text-[11px] font-extrabold uppercase tracking-[0.2em] text-brand-volt">
                  {t("promo.eyebrow")}
                </p>
                <h2 className="mt-3 text-3xl font-black leading-tight tracking-tight sm:text-4xl lg:text-5xl">
                  {t("promo.title")}
                </h2>
                <p className="mt-2 text-lg font-extrabold text-brand-orange sm:text-xl">
                  {t("promo.kitLabel")}
                </p>
                <p className="mt-4 max-w-xl text-sm leading-relaxed text-stone-300 sm:text-base">
                  {t("promo.body")}
                </p>

                <div className="mt-6 grid max-w-lg grid-cols-1 gap-2.5 sm:grid-cols-2">
                  {PROMO_ITEMS.map((item) => {
                    const Icon = item.icon;
                    return (
                      <div
                        key={item.key}
                        className="flex items-center gap-2.5 rounded-xl bg-white/5 px-3 py-2.5 text-xs font-bold text-stone-100"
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
                    {t("promo.cta")}
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </Link>
                </div>
              </div>

              {/* Right column: Upcoming Cambodia event card with photo */}
              {eventSlides.length > 0 && activeEvent && (
                <div
                  className="group relative flex min-h-[280px] flex-col justify-between overflow-hidden rounded-3xl bg-brand-black p-6 pb-14 sm:min-h-[360px] sm:p-8 sm:pb-14"
                  aria-roledescription="carousel"
                  aria-label={activeEvent.title}
                >
                  {eventSlides.map((slide, index) => {
                    const active = index === activeEventIndex;
                    return (
                      <div
                        key={slide.id}
                        aria-hidden={!active}
                        className={`absolute inset-0 transition-opacity duration-700 ease-out ${
                          active ? "opacity-100" : "pointer-events-none opacity-0"
                        }`}
                      >
                        <img
                          src={slide.image}
                          alt={active ? slide.alt : ""}
                          loading="lazy"
                          draggable={false}
                          className="h-full w-full object-cover"
                        />
                      </div>
                    );
                  })}
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/90 via-black/55 to-black/30"
                  />

                  <div className="relative z-10 flex items-center justify-end gap-3">
                    <span className="rounded-full border border-white/15 bg-black/55 px-3 py-1 text-xs font-extrabold uppercase tracking-[0.18em] text-brand-orange backdrop-blur-sm">
                      {activeEvent.date}
                    </span>
                  </div>

                  <div className="relative z-10 mt-10 flex flex-col justify-end">
                    <div className="min-w-0">
                      <h3 className="mt-1.5 text-2xl font-black leading-tight tracking-tight text-white sm:text-3xl">
                        {activeEvent.title}
                      </h3>
                      {activeEvent.description ? (
                        <div className="max-h-0 overflow-hidden opacity-0 transition-all duration-300 ease-out group-hover:mt-2 group-hover:max-h-48 group-hover:opacity-100 group-has-[a:focus-visible]:mt-2 group-has-[a:focus-visible]:max-h-48 group-has-[a:focus-visible]:opacity-100">
                          <p className="max-w-md text-xs font-semibold leading-relaxed text-stone-200">
                            {activeEvent.description}
                          </p>
                        </div>
                      ) : null}
                    </div>
                  </div>

                  {activeEventLink ? (
                    isExternalEventLink ? (
                      <a
                        href={activeEventLink}
                        target="_blank"
                        rel="noopener noreferrer"
                        aria-label={t("promo.event.openLink")}
                        className="absolute inset-0 z-[15] focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand-volt"
                      />
                    ) : (
                      <Link
                        to={activeEventLink}
                        aria-label={t("promo.event.openLink")}
                        className="absolute inset-0 z-[15] focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand-volt"
                      />
                    )
                  ) : null}

                  <button
                    type="button"
                    onClick={prevEventSlide}
                    aria-label={t("hero.prev")}
                    className="absolute left-3 top-1/2 z-20 inline-flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full border border-white/20 bg-black/35 text-white backdrop-blur-sm transition hover:border-brand-volt hover:bg-brand-black hover:text-brand-volt sm:left-4"
                  >
                    <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={nextEventSlide}
                    aria-label={t("hero.next")}
                    className="absolute right-3 top-1/2 z-20 inline-flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full border border-white/20 bg-black/35 text-white backdrop-blur-sm transition hover:border-brand-volt hover:bg-brand-black hover:text-brand-volt sm:right-4"
                  >
                    <ChevronRight className="h-4 w-4" aria-hidden="true" />
                  </button>

                  <div className="pointer-events-none absolute inset-x-0 bottom-3 z-20 flex justify-center sm:bottom-4">
                    <div className="pointer-events-auto flex items-center gap-2 rounded-full bg-black/35 px-2.5 py-1.5 backdrop-blur-sm">
                      {eventSlides.map((slide, index) => (
                        <button
                          key={slide.id}
                          type="button"
                          onClick={() => setEventSlide(index)}
                          aria-label={t("hero.goTo", { number: index + 1 })}
                          aria-current={
                            index === activeEventIndex ? "true" : undefined
                          }
                          className={`h-2 w-2 rounded-full transition-colors ${
                            index === activeEventIndex
                              ? "bg-brand-volt"
                              : "bg-white/50 hover:bg-white/90"
                          }`}
                        />
                      ))}
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* 6. Bottom CTA */}
      <section
        aria-labelledby="home-cta-heading"
        className="relative w-full overflow-hidden bg-brand-black py-10 text-white sm:py-12 lg:py-14"
      >
        <h2 id="home-cta-heading" className="sr-only">
          {t("home.cta.title")}
        </h2>
        <div className="flex w-max animate-marquee-horizontal">
          {Array.from({ length: 8 }).map((_, index) => (
            <div
              key={index}
              aria-hidden={index > 0 ? "true" : undefined}
              className="flex shrink-0 items-center gap-5 pr-5 sm:gap-8 sm:pr-8"
            >
              <Link
                to="/"
                aria-label="Glit home"
                tabIndex={index > 0 ? -1 : undefined}
                className="shrink-0 transition hover:opacity-80"
              >
                <img
                  src="/glit-logo-white.svg"
                  alt=""
                  className="h-12 w-auto object-contain sm:h-20 lg:h-24"
                />
              </Link>
              <span className="whitespace-nowrap text-2xl font-black leading-tight tracking-tight sm:text-5xl lg:text-7xl">
                {t("home.cta.title")}
              </span>
            </div>
          ))}
        </div>
      </section>

      <Footer />
    </div>
  );
};
