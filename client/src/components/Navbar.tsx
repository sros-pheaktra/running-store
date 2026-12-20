import React, { useEffect, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import {
  Heart,
  QrCode,
  Search,
  ShoppingBag,
  Truck,
  UserRound,
  X,
} from 'lucide-react';
import { api } from '../services/api';
import { Product } from '../types';
import { getCategoryLabel, getFallbackProducts } from '../lib/catalog';
import { useCartStore } from '../store/cartStore';
import { useFavoritesStore } from '../store/favoritesStore';
import { useLanguage } from '../context/LanguageContext';
import { useAuth } from '../context/AuthContext';

const NAV_LINKS = [
  { id: 'men', to: '/catalog?audience=Men', key: 'nav.men' },
  { id: 'women', to: '/catalog?audience=Women', key: 'nav.women' },
  { id: 'accessories', to: '/catalog?department=ACCESSORIES', key: 'nav.accessoriesLink' },
  { id: 'new', to: '/catalog?sort=newest', key: 'nav.newArrivals' },
] as const;

function isNavLinkActive(id: (typeof NAV_LINKS)[number]['id'], pathname: string, search: string) {
  if (pathname !== '/catalog') return false;
  const params = new URLSearchParams(search);
  switch (id) {
    case 'men':
      return params.get('audience') === 'Men';
    case 'women':
      return params.get('audience') === 'Women';
    case 'accessories':
      return params.get('department') === 'ACCESSORIES' && !params.get('audience');
    case 'new':
      return params.get('sort') === 'newest';
  }
}
const HeaderSearch: React.FC = () => {
  const { t } = useLanguage();
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<Product[]>([]);
  const [searching, setSearching] = useState(false);
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  useEffect(() => {
    if (!open) return;
    const frame = window.requestAnimationFrame(() => {
      inputRef.current?.focus();
    });
    return () => window.cancelAnimationFrame(frame);
  }, [open]);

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
        if (!cancelled) setResults(data.slice(0, 6));
      } catch {
        if (!cancelled) setResults(getFallbackProducts({ search: trimmed }).slice(0, 6));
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
  const showDropdown = open && trimmedQuery.length > 0;
  const clearSearch = () => {
    setQuery('');
    setResults([]);
    setSearching(false);
    setOpen(false);
  };

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        title={t('nav.searchPlaceholder')}
        aria-label={t('nav.searchPlaceholder')}
        aria-expanded={open}
        className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-stone-200 bg-white text-stone-600 transition hover:border-stone-400 hover:text-brand-black max-[350px]:h-7 max-[350px]:w-7 sm:h-9 sm:w-9"
      >
        <Search className="h-4 w-4 max-[350px]:h-3.5 max-[350px]:w-3.5" />
      </button>

      {open && (
        <div className="absolute right-0 top-full z-50 mt-2 w-[min(22rem,calc(100vw-2rem))] overflow-hidden rounded-2xl border border-stone-200 bg-white shadow-xl">
          <div className="relative border-b border-stone-100 p-2">
            <Search className="pointer-events-none absolute left-5 top-1/2 h-4 w-4 -translate-y-1/2 text-stone-400" />
            <input
              ref={inputRef}
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Escape') setOpen(false);
              }}
              placeholder={t('nav.searchPlaceholder')}
              aria-label={t('nav.searchPlaceholder')}
              className="h-10 w-full rounded-xl border border-stone-200 bg-white pl-9 pr-9 text-sm text-stone-800 placeholder:text-stone-400 focus:border-brand-black focus:outline-none"
            />
            {query && (
              <button
                type="button"
                onClick={clearSearch}
                aria-label={t('nav.clearSearch')}
                className="absolute right-4 top-1/2 -translate-y-1/2 text-stone-400 transition hover:text-brand-black"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>

          {showDropdown && (
            <div className="max-h-80 overflow-y-auto">
              {searching && results.length === 0 ? (
                <div className="px-4 py-3 text-xs font-semibold text-stone-500">
                  {t('nav.searching')}
                </div>
              ) : results.length === 0 ? (
                <div className="px-4 py-3 text-xs font-semibold text-stone-500">
                  {t('nav.noSearchResults')}
                </div>
              ) : (
                <ul className="py-1">
                  {results.map((product) => {
                    const image =
                      product.variants?.find((v) => v.image_url)?.image_url ||
                      `https://placehold.co/80x80/0F1115/A3E635?text=${encodeURIComponent(
                        product.name.slice(0, 2)
                      )}`;
                    return (
                      <li key={product.id}>
                        <Link
                          to={`/product/${product.id}`}
                          onClick={clearSearch}
                          className="flex items-center gap-3 px-3 py-2.5 transition hover:bg-stone-50"
                        >
                          <img
                            src={image}
                            alt={product.name}
                            className="h-10 w-10 shrink-0 rounded-lg border border-stone-200 object-cover"
                          />
                          <div className="min-w-0 flex-1">
                            <div className="truncate text-xs font-extrabold text-brand-black">
                              {product.name}
                            </div>
                            <div className="truncate text-[10px] font-semibold text-stone-500">
                              {getCategoryLabel(product.category, t)}
                            </div>
                          </div>
                          <span className="shrink-0 text-xs font-black text-brand-black">
                            ${Number(product.base_price).toFixed(2)}
                          </span>
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
};

export const Navbar: React.FC = () => {
  const totalItems = useCartStore((s) => s.getTotalItems());
  const openCart = useCartStore((s) => s.openCart);
  const favoriteCount = useFavoritesStore((s) => s.productIds.length);
  const { language, setLanguage, t } = useLanguage();
  const { user, loading } = useAuth();
  const location = useLocation();
  const isFavoritesPage = location.pathname === '/favorites';

  return (
    <>
      <div className="w-full bg-brand-black text-white">
        <div className="no-scrollbar flex w-full items-center gap-2 overflow-x-auto whitespace-nowrap px-4 py-2 text-[10px] font-semibold tracking-wide sm:justify-center sm:gap-4 sm:px-6 sm:text-[11px] lg:px-8">
          <span className="inline-flex shrink-0 items-center gap-1.5">
            <Truck className="h-3 w-3 shrink-0 text-brand-volt" aria-hidden="true" />
            {t('announce.pn')}
          </span>
          <span aria-hidden="true" className="shrink-0 text-brand-volt">
            •
          </span>
          <span className="inline-flex shrink-0 items-center gap-1.5">
            <Truck className="h-3 w-3 shrink-0 text-brand-orange" aria-hidden="true" />
            {t('announce.provinces')}
          </span>
          <span aria-hidden="true" className="shrink-0 text-brand-volt">
            •
          </span>
          <span className="inline-flex shrink-0 items-center gap-1.5">
            <QrCode className="h-3 w-3 shrink-0 text-brand-volt" aria-hidden="true" />
            {t('announce.khqr')}
          </span>
        </div>
      </div>

      <header className="sticky top-0 z-30 border-b border-stone-200 bg-white/95 backdrop-blur">
        <div className="relative flex h-16 w-full items-center justify-between gap-1 px-2 sm:gap-2 sm:px-6 lg:px-8">
          <Link
            to="/"
            className="flex shrink-0 items-center"
            aria-label="KHMER PACE home"
          >
            <img
              src="/khmer-pace-logo.svg"
              alt="KHMER PACE"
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
                  className={`shrink-0 whitespace-nowrap rounded-lg px-2.5 py-1.5 text-xs font-extrabold transition xl:px-3 ${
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
            <HeaderSearch />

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

            <button
              type="button"
              onClick={openCart}
              title={t('nav.cart')}
              aria-label={t('nav.cart')}
              className="relative inline-flex h-8 w-8 items-center justify-center rounded-full border border-stone-200 bg-white text-stone-700 transition hover:border-stone-400 hover:text-brand-black max-[350px]:h-7 max-[350px]:w-7 sm:h-9 sm:w-9"
            >
              <ShoppingBag className="h-4 w-4 max-[350px]:h-3.5 max-[350px]:w-3.5" />
              {totalItems > 0 && (
                <span className="absolute -right-1 -top-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-brand-black px-1 text-[10px] font-extrabold leading-none text-brand-volt ring-2 ring-white">
                  {totalItems}
                </span>
              )}
            </button>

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
