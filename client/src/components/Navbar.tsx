import React, { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate} from 'react-router-dom';
import {
  Heart,
  Megaphone,
  QrCode,
  Search,
  ShoppingBag,
  Sparkles,
  Tag,
  Truck,
  UserRound,
  X,
} from 'lucide-react';
import { api } from '../services/api';
import { supabase } from '../lib/supabase';
import { AnnouncementItem, Product } from '../types';
import { getCategoryLabel, getFallbackProducts } from '../lib/catalog';
import { useCartStore } from '../store/cartStore';
import { useFavoritesStore } from '../store/favoritesStore';
import { useLanguage } from '../context/LanguageContext';
import { useAuth } from '../context/AuthContext';

const NAV_LINKS = [
  { id: 'product', to: '/catalog', key: 'nav.product' },
  { id: 'men', to: '/catalog?audience=Men', key: 'nav.men' },
  { id: 'women', to: '/catalog?audience=Women', key: 'nav.women' },
  { id: 'accessories', to: '/catalog?department=ACCESSORIES', key: 'nav.accessoriesLink' },
  { id: 'new', to: '/catalog?sort=newest', key: 'nav.newArrivals' },
] as const;

function isNavLinkActive(
  id: (typeof NAV_LINKS)[number]['id'],
  pathname: string,
  search: string,
) {
  if (pathname !== '/catalog') return false;

  const params = new URLSearchParams(search);
  const audience = params.get('audience');
  const department = params.get('department');
  const sort = params.get('sort');

  switch (id) {
    case 'men':
      return audience === 'Men';
    case 'women':
      return audience === 'Women';
    case 'accessories':
      return department === 'ACCESSORIES' && !audience;
    case 'new':
      return sort === 'newest' && !audience && department !== 'ACCESSORIES';
    case 'product':
      return !audience && department !== 'ACCESSORIES' && sort !== 'newest';
  }
}

interface SearchBarProps {
  onClose: () => void;
}

const SearchBar: React.FC<SearchBarProps> = ({ onClose }) => {
  const { t } = useLanguage();
  const navigate = useNavigate();
  const addItem = useCartStore((s) => s.addItem);
  const openCart = useCartStore((s) => s.openCart);
  const favoriteIds = useFavoritesStore((s) => s.productIds);
  const toggleFavorite = useFavoritesStore((s) => s.toggleFavorite);

  const [query, setQuery] = useState('');
  const [results, setResults] = useState<Product[]>([]);
  const [searching, setSearching] = useState(false);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const isCartOpen = useCartStore((s) => s.isOpen);
  const prevCartOpenRef = useRef(isCartOpen);

  useEffect(() => {
    const frame = window.requestAnimationFrame(() => {
      inputRef.current?.focus();
    });
    return () => window.cancelAnimationFrame(frame);
  }, []);

  // Return focus to the search input when the cart drawer closes so the search
  // bar stays open and subsequent outside clicks/blurs close it cleanly.
  useEffect(() => {
    if (prevCartOpenRef.current && !isCartOpen) {
      const frame = window.requestAnimationFrame(() => {
        inputRef.current?.focus({ preventScroll: true });
      });
      prevCartOpenRef.current = isCartOpen;
      return () => window.cancelAnimationFrame(frame);
    }
    prevCartOpenRef.current = isCartOpen;
  }, [isCartOpen]);

  // Close the search bar when the user clicks outside of it (unless the cart is open
  // or the click is on the cart drawer / its backdrop / the search toggle button).
  useEffect(() => {
    const handlePointerDown = (e: MouseEvent) => {
      if (useCartStore.getState().isOpen) return;
      const target = e.target as HTMLElement | null;
      if (!target) return;
      if (containerRef.current?.contains(target)) return;
      if (target.closest('[data-cart-drawer], [data-search-toggle]')) return;
      onClose();
    };
    document.addEventListener('mousedown', handlePointerDown);
    return () => document.removeEventListener('mousedown', handlePointerDown);
  }, [onClose]);

  useEffect(() => {
    const trimmed = query.trim();
    if (!trimmed) {
      setResults([]);
      setSearching(false);
      return;
    }

    let cancelled = false;
    setSearching(true);
    const timer = setTimeout(async () => {
      try {
        const data = await api.getProducts({ search: trimmed });
        if (!cancelled) setResults(data.slice(0, 8));
      } catch {
        if (!cancelled) setResults(getFallbackProducts({ search: trimmed }).slice(0, 8));
      } finally {
        if (!cancelled) setSearching(false);
      }
    }, 200);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [query]);

  const trimmedQuery = query.trim();
  const showDropdown = trimmedQuery.length > 0;

  const clearAndClose = () => {
    setQuery('');
    setResults([]);
    setSearching(false);
    onClose();
  };

  const handleBlur = (e: React.FocusEvent<HTMLDivElement>) => {
    if (useCartStore.getState().isOpen) return;
    const related = e.relatedTarget as HTMLElement | null;
    // Ignore button-click blurs where relatedTarget is null (handled by mousedown listener)
    if (!related) return;
    if (related.closest('[data-cart-drawer], [data-search-toggle]')) return;
    if (!e.currentTarget.contains(related)) {
      onClose();
    }
  };

  const handleAddToBag = (product: Product) => {
    const firstAvailable = product.variants?.find((v) => v.stock_quantity > 0);
    if (!firstAvailable) return;
    addItem({
      variantId: firstAvailable.id,
      productId: product.id,
      name: product.name,
      sku: firstAvailable.sku,
      size: firstAvailable.size,
      color: firstAvailable.color,
      price: Number(product.base_price),
      maxStock: firstAvailable.stock_quantity,
      image: firstAvailable.image_url,
      quantity: 1,
    });
    openCart();
  };

  return (
    <div
      ref={containerRef}
      onBlur={handleBlur}
      className="relative border-t border-stone-200 bg-white"
    >
      <div className="mx-auto flex max-w-6xl items-center gap-2 px-4 py-2.5 sm:px-6 lg:px-8">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-stone-400" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Escape') onClose();
            }}
            placeholder={t('nav.searchPlaceholder')}
            aria-label={t('nav.searchPlaceholder')}
            className="h-10 w-full rounded-full border border-stone-200 bg-stone-50 pl-10 pr-10 text-sm text-stone-800 placeholder:text-stone-400 focus:border-brand-black focus:bg-white focus:outline-none"
          />
          {query && (
            <button
              type="button"
              onClick={() => {
                setQuery('');
                setResults([]);
                inputRef.current?.focus();
              }}
              aria-label={t('nav.clearSearch')}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-stone-400 transition hover:text-brand-black"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>

        <button
          type="button"
          onClick={onClose}
          aria-label={t('nav.clearSearch')}
          className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-stone-200 text-stone-500 transition hover:border-stone-400 hover:text-brand-black"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {showDropdown && (
        <div className="absolute left-0 right-0 top-full z-50 border-b border-stone-200 bg-white shadow-xl">
          <div className="mx-auto max-h-[70vh] max-w-6xl overflow-y-auto px-4 py-4 sm:px-6 lg:px-8">
            {searching && results.length === 0 ? (
              <div className="py-6 text-center text-sm font-semibold text-stone-500">
                {t('nav.searching')}
              </div>
            ) : results.length === 0 ? (
              <div className="py-6 text-center text-sm font-semibold text-stone-500">
                {t('nav.noSearchResults')}
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 sm:gap-4">
                {results.map((product) => {
                  const variants = product.variants || [];
                  const totalStock = variants.reduce(
                    (sum, v) => sum + (v.stock_quantity || 0),
                    0
                  );
                  const firstAvailable = variants.find((v) => v.stock_quantity > 0);
                  const isFavorite = favoriteIds.includes(product.id);
                  const image =
                    variants.find((v) => v.stock_quantity > 0 && v.image_url)?.image_url ||
                    variants.find((v) => v.image_url)?.image_url ||
                    `https://placehold.co/400x400/0F1115/A3E635?text=${encodeURIComponent(
                      product.name.slice(0, 2)
                    )}`;
                  const colors = Array.from(
                    new Map(variants.map((v) => [v.color, v.color_hex])).entries()
                  );
                  const categoryLabel = getCategoryLabel(product.category, t);

                  return (
                    <article
                      key={product.id}
                      onClick={(event) => {
                        const target = event.target as HTMLElement;
                        if (target.closest('button, a')) return;
                        clearAndClose();
                        navigate(`/product/${product.id}`);
                      }}
                      className="group flex h-full cursor-pointer flex-col overflow-hidden rounded-xl border border-stone-200 bg-white transition duration-300 hover:-translate-y-0.5 hover:border-brand-black/20 hover:shadow-lg"
                    >
                      <div className="relative aspect-square overflow-hidden bg-stone-100">
                        <Link
                          to={`/product/${product.id}`}
                          onClick={clearAndClose}
                          className="block h-full w-full"
                        >
                          <img
                            src={image}
                            alt={product.name}
                            className="h-full w-full object-cover transition duration-500 group-hover:scale-105"
                          />
                        </Link>

                        {totalStock <= 0 && (
                          <span className="pointer-events-none absolute left-2 top-2 rounded-full bg-brand-black px-2 py-0.5 text-[9px] font-extrabold uppercase tracking-wide text-white shadow-sm">
                            {t('stock.out')}
                          </span>
                        )}
                      </div>

                      <div className="flex flex-1 flex-col p-2.5 sm:p-3">
                        <div className="flex items-center justify-between gap-2 text-[9px] font-extrabold uppercase tracking-wider text-stone-400">
                          <span className="min-w-0 flex-1 truncate">{categoryLabel}</span>
                          {colors.length > 0 && (
                            <div className="flex shrink-0 items-center -space-x-1">
                              {colors.slice(0, 4).map(([colorName, hex]) => (
                                <span
                                  key={colorName}
                                  title={colorName}
                                  style={{ backgroundColor: hex || '#D6D3D1' }}
                                  className="h-3 w-3 rounded-full border border-stone-300 ring-1 ring-white"
                                />
                              ))}
                              {colors.length > 4 && (
                                <span className="flex h-3 min-w-[12px] items-center justify-center rounded-full bg-stone-200 px-0.5 text-[7px] font-extrabold text-stone-600 ring-1 ring-white">
                                  +{colors.length - 4}
                                </span>
                              )}
                            </div>
                          )}
                        </div>

                        <Link
                          to={`/product/${product.id}`}
                          onClick={clearAndClose}
                          className="mt-1"
                        >
                          <h3 className="line-clamp-2 text-xs font-black leading-snug tracking-tight text-brand-black transition group-hover:text-brand-orange sm:text-[13px]">
                            {product.name}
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
                                handleAddToBag(product);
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
                                toggleFavorite(product.id);
                              }}
                              title={isFavorite ? t('favorite.remove') : t('favorite.add')}
                              aria-label={`${isFavorite ? t('favorite.remove') : t('favorite.add')}: ${product.name}`}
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
                })}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

const DISMISSED_ANNOUNCEMENT_KEY = 'glit:dismissed-announcement';

function renderAnnouncementIcon(icon: AnnouncementItem['icon'], index: number) {
  const accent = index % 2 === 1 ? 'text-brand-orange' : 'text-brand-volt';
  switch (icon) {
    case 'truck':
      return <Truck className={`h-3 w-3 shrink-0 ${accent}`} aria-hidden="true" />;
    case 'qrcode':
      return <QrCode className={`h-3 w-3 shrink-0 ${accent}`} aria-hidden="true" />;
    case 'sparkles':
      return <Sparkles className={`h-3 w-3 shrink-0 ${accent}`} aria-hidden="true" />;
    case 'tag':
      return <Tag className={`h-3 w-3 shrink-0 ${accent}`} aria-hidden="true" />;
    case 'megaphone':
      return <Megaphone className={`h-3 w-3 shrink-0 ${accent}`} aria-hidden="true" />;
    default:
      return null;
  }
}

function safeAnnouncementLink(raw?: string | null): string | null {
  const value = (raw || '').trim();
  if (!value) return null;
  if (value.startsWith('/') || /^https?:\/\//i.test(value)) return value;
  return null;
}

export const Navbar: React.FC = () => {
  const totalItems = useCartStore((s) => s.getTotalItems());
  const openCart = useCartStore((s) => s.openCart);
  const favoriteCount = useFavoritesStore((s) => s.productIds.length);
  const { language, setLanguage, t } = useLanguage();
  const { user, loading } = useAuth();
  const location = useLocation();
  const isCartPage = location.pathname === '/cart';
  const isFavoritesPage = location.pathname === '/favorites';

  const [searchOpen, setSearchOpen] = useState(false);
  // undefined = not yet migrated / fallback to default i18n bar; [] = admin hid all items
  const [announcements, setAnnouncements] = useState<AnnouncementItem[] | undefined>(undefined);
  const [dismissedSignature, setDismissedSignature] = useState<string | null>(() => {
    try {
      return sessionStorage.getItem(DISMISSED_ANNOUNCEMENT_KEY);
    } catch {
      return null;
    }
  });

  useEffect(() => {
    let active = true;
    const loadAnnouncements = () => {
      api
        .getHomeContent()
        .then((content) => {
          if (!active) return;
          if (Array.isArray(content?.announcement_items)) {
            setAnnouncements(content.announcement_items);
          }
        })
        .catch(() => {
          // Keep fallback announcements on transient network failure
        });
    };

    loadAnnouncements();

    const channel = supabase
      .channel('navbar-announcement-bar')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'announcement_items' },
        () => loadAnnouncements()
      )
      .subscribe();

    return () => {
      active = false;
      void supabase.removeChannel(channel);
    };
  }, []);

  const visibleAnnouncements: AnnouncementItem[] =
    announcements === undefined
      ? [
          {
            id: 'default-pn',
            text: t('announce.pn'),
            icon: 'truck',
            sort_order: 0,
            is_active: true,
          },
          {
            id: 'default-provinces',
            text: t('announce.provinces'),
            icon: 'truck',
            sort_order: 1,
            is_active: true,
          },
          {
            id: 'default-khqr',
            text: t('announce.khqr'),
            icon: 'qrcode',
            sort_order: 2,
            is_active: true,
          },
        ]
      : announcements.filter((item) => item.is_active);

  const announcementSignature = visibleAnnouncements
    .map((item) => `${item.id}:${item.text}:${item.text_km || ''}:${item.link_url || ''}:${item.icon}`)
    .join('|');

  const showAnnouncementBar =
    visibleAnnouncements.length > 0 && dismissedSignature !== announcementSignature;

  const handleDismissAnnouncementBar = () => {
    setDismissedSignature(announcementSignature);
    try {
      sessionStorage.setItem(DISMISSED_ANNOUNCEMENT_KEY, announcementSignature);
    } catch {
      // Ignore storage errors (e.g., private browsing)
    }
  };

  return (
    <>
      {showAnnouncementBar && (
        <div className="relative w-full bg-brand-black text-white">
          <div className="no-scrollbar flex w-full items-center gap-2 overflow-x-auto whitespace-nowrap py-2 pl-4 pr-10 text-[10px] font-semibold tracking-wide sm:justify-center sm:gap-4 sm:px-10 sm:text-[11px]">
            {visibleAnnouncements.map((item, idx) => {
              const label =
                language === 'km' && item.text_km?.trim() ? item.text_km.trim() : item.text;
              const href = safeAnnouncementLink(item.link_url);
              const content = (
                <>
                  {renderAnnouncementIcon(item.icon, idx)}
                  <span>{label}</span>
                </>
              );

              return (
                <React.Fragment key={item.id}>
                  {idx > 0 && (
                    <span aria-hidden="true" className="shrink-0 text-brand-volt">
                      •
                    </span>
                  )}
                  {href ? (
                    href.startsWith('/') ? (
                      <Link
                        to={href}
                        className="inline-flex shrink-0 items-center gap-1.5 transition hover:text-brand-volt"
                      >
                        {content}
                      </Link>
                    ) : (
                      <a
                        href={href}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex shrink-0 items-center gap-1.5 transition hover:text-brand-volt"
                      >
                        {content}
                      </a>
                    )
                  ) : (
                    <span className="inline-flex shrink-0 items-center gap-1.5">{content}</span>
                  )}
                </React.Fragment>
              );
            })}
          </div>
          <button
            type="button"
            onClick={handleDismissAnnouncementBar}
            aria-label={t('announce.close')}
            className="absolute right-2 top-1/2 -translate-y-1/2 rounded-md p-1 text-stone-400 transition hover:bg-white/10 hover:text-white"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      <header className="sticky top-0 z-30 border-b border-stone-200 bg-white/95 backdrop-blur">
        <div className="relative flex h-16 w-full items-center justify-between gap-1 px-2 sm:gap-2 sm:px-6 lg:px-8">
          <Link
            to="/"
            className="flex shrink-0 items-center"
            aria-label="glit home"
          >
            <img
              src="/glit-logo.svg"
              alt="glit"
              className="h-7 w-auto max-w-[180px] object-contain max-[350px]:h-6 sm:h-10 lg:h-11"
            />
          </Link>

          {/* Primary navigation (desktop, centered in the navbar) */}
          <nav
            aria-label={t('nav.departments')}
            className="absolute left-1/2 top-1/2 hidden shrink-0 -translate-x-1/2 -translate-y-1/2 items-center gap-0.5 lg:flex"
          >
            {NAV_LINKS.map((item) => {
              const active = isNavLinkActive(item.id, location.pathname, location.search);
              return (
                <Link
                  key={item.id}
                  to={item.to}
                  aria-current={active ? 'page' : undefined}
                  className={`shrink-0 whitespace-nowrap rounded-lg px-2.5 py-1.5 text-sm font-semibold transition xl:px-3 ${
                    active
                      ? 'bg-brand-black text-brand-volt'
                      : 'text-stone-600 hover:bg-stone-100 hover:text-brand-black'
                  }`}
                >
                  {t(item.key)}
                </Link>
              );
            })}
          </nav>

          <div className="flex items-center gap-1 sm:gap-2">
            <button
              type="button"
              data-search-toggle=""
              onClick={() => setSearchOpen((prev) => !prev)}
              title={t('nav.searchPlaceholder')}
              aria-label={t('nav.searchPlaceholder')}
              aria-expanded={searchOpen}
              className={`inline-flex h-8 w-8 items-center justify-center rounded-full border transition max-[350px]:h-7 max-[350px]:w-7 sm:h-9 sm:w-9 ${
                searchOpen
                  ? 'border-brand-black bg-brand-black text-brand-volt'
                  : 'border-stone-200 bg-white text-stone-600 hover:border-stone-400 hover:text-brand-black'
              }`}
            >
              {searchOpen ? (
                <X className="h-4 w-4 max-[350px]:h-3.5 max-[350px]:w-3.5" />
              ) : (
                <Search className="h-4 w-4 max-[350px]:h-3.5 max-[350px]:w-3.5" />
              )}
            </button>

            {!loading &&
              (user ? (
                <Link
                  to="/account"
                  title={t('nav.account')}
                  aria-label={t('nav.account')}
                  className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-stone-200 bg-white text-stone-600 transition hover:border-stone-400 hover:text-brand-black max-[350px]:h-7 max-[350px]:w-7 sm:h-9 sm:w-9"
                >
                  <UserRound className="h-4 w-4 max-[350px]:h-3.5 max-[350px]:w-3.5" />
                </Link>
              ) : (
                <Link
                  to="/login"
                  title={t('nav.login')}
                  aria-label={t('nav.login')}
                  className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-stone-200 bg-white text-stone-600 transition hover:border-stone-400 hover:text-brand-black max-[350px]:h-7 max-[350px]:w-7 sm:h-9 sm:w-9"
                >
                  <UserRound className="h-4 w-4 max-[350px]:h-3.5 max-[350px]:w-3.5" />
                </Link>
              ))}

            <Link
  to="/cart"
  title={t('nav.cart')}
  aria-label={
    totalItems > 0 ? `${t('nav.cart')} (${totalItems})` : t('nav.cart')
  }
  aria-current={isCartPage ? 'page' : undefined}
  className="relative inline-flex h-8 w-8 items-center justify-center rounded-full border border-stone-200 bg-white text-stone-600 transition hover:border-stone-400 hover:text-brand-black max-[350px]:h-7 max-[350px]:w-7 sm:h-9 sm:w-9"
>
  <ShoppingBag
    className="h-4 w-4 max-[350px]:h-3.5 max-[350px]:w-3.5"
    aria-hidden="true"
  />
  {totalItems > 0 && (
    <span
      aria-hidden="true"
      className="absolute -right-1 -top-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-red-600 px-1 text-[10px] font-extrabold leading-none text-white ring-2 ring-white"
    >
      {totalItems > 99 ? '99+' : totalItems}
    </span>
  )}
</Link>

            <Link
              to="/favorites"
              title={t('nav.favorites')}
              aria-label={
                favoriteCount > 0
                  ? `${t('nav.favorites')} (${favoriteCount})`
                  : t('nav.favorites')
              }
              aria-current={isFavoritesPage ? 'page' : undefined}
              className={`relative inline-flex h-8 w-8 items-center justify-center rounded-full border transition max-[350px]:h-7 max-[350px]:w-7 sm:h-9 sm:w-9 ${
                isFavoritesPage
                  ? 'border-red-200 bg-red-50 text-red-600'
                  : favoriteCount > 0
                    ? 'border-red-200 bg-white text-red-500 hover:border-red-300 hover:bg-red-50'
                    : 'border-stone-200 bg-white text-stone-600 hover:border-stone-400 hover:text-brand-black'
              }`}
            >
              <Heart
                className={`h-4 w-4 max-[350px]:h-3.5 max-[350px]:w-3.5 ${
                  favoriteCount > 0 || isFavoritesPage ? 'fill-current' : ''
                }`}
                aria-hidden="true"
              />
              {favoriteCount > 0 && (
                <span
                  aria-hidden="true"
                  className="absolute -right-1 -top-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-red-600 px-1 text-[10px] font-extrabold leading-none text-white ring-2 ring-white"
                >
                  {favoriteCount > 99 ? '99+' : favoriteCount}
                </span>
              )}
            </Link>

            <div
              className="flex h-8 items-center rounded-full border border-stone-200 bg-white p-0.5 max-[350px]:h-7 sm:h-9"
              role="group"
              aria-label={t('nav.languageLabel')}
            >
              <button
                type="button"
                onClick={() => setLanguage('en')}
                aria-pressed={language === 'en'}
                className={`inline-flex h-7 items-center rounded-full px-1.5 text-[11px] font-extrabold transition max-[350px]:h-6 sm:h-8 sm:px-2.5 ${
                  language === 'en'
                    ? 'bg-brand-black text-brand-volt'
                    : 'text-stone-500 hover:text-brand-black'
                }`}
              >
                EN
              </button>
              <button
                type="button"
                onClick={() => setLanguage('km')}
                aria-pressed={language === 'km'}
                className={`inline-flex h-7 items-center rounded-full px-1.5 text-[11px] font-extrabold transition max-[350px]:h-6 sm:h-8 sm:px-2.5 ${
                  language === 'km'
                    ? 'bg-brand-black text-brand-volt'
                    : 'text-stone-500 hover:text-brand-black'
                }`}
              >
                ខ្មែរ
              </button>
            </div>
          </div>
        </div>

        {/* Expandable Search Bar Row */}
        {searchOpen && <SearchBar onClose={() => setSearchOpen(false)} />}

        {/* Primary navigation (mobile/tablet) */}
        <nav aria-label={t('nav.departments')} className="border-t border-stone-100 lg:hidden">
          <div className="no-scrollbar flex h-10 w-full items-center gap-1 overflow-x-auto px-4 sm:px-6 lg:px-8">
            {NAV_LINKS.map((item) => {
              const active = isNavLinkActive(item.id, location.pathname, location.search);
              return (
                <Link
                  key={item.id}
                  to={item.to}
                  aria-current={active ? 'page' : undefined}
                  className={`shrink-0 whitespace-nowrap rounded-lg px-3 py-1.5 text-xs font-extrabold transition ${
                    active
                      ? 'bg-brand-black text-brand-volt'
                      : 'text-stone-600 hover:bg-stone-100 hover:text-brand-black'
                  }`}
                >
                  {t(item.key)}
                </Link>
              );
            })}
          </div>
        </nav>
      </header>
    </>
  );
};