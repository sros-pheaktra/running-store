import React from 'react';
import { Link, useLocation } from 'react-router-dom';
import {
  ShoppingBag,
  Footprints,
  ShieldCheck,
  Languages,
  LogIn,
  LogOut,
  UserRound,
} from 'lucide-react';
import { useCartStore } from '../store/cartStore';
import { useLanguage } from '../context/LanguageContext';
import { useAuth } from '../context/AuthContext';

export const Navbar: React.FC = () => {
  const totalItems = useCartStore((s) => s.getTotalItems());
  const openCart = useCartStore((s) => s.openCart);
  const { language, setLanguage, t } = useLanguage();
  const { user, loading, signOut } = useAuth();
  const location = useLocation();

  const activeDepartment = new URLSearchParams(location.search).get('department') || '';
  const isCatalog = location.pathname === '/catalog';
  const isAdmin = location.pathname.startsWith('/admin');

  const navLinkClass = (active: boolean) =>
    `transition ${active ? 'text-brand-orange' : 'text-stone-700 hover:text-brand-black'}`;

  const mobileLinkClass = (active: boolean) =>
    `shrink-0 rounded-full px-3 py-1.5 text-xs font-bold transition ${
      active ? 'bg-brand-black text-brand-volt' : 'bg-stone-100 text-stone-700'
    }`;

  return (
    <header className="sticky top-0 z-30 border-b border-stone-200 bg-white/95 backdrop-blur">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-2 px-4 sm:px-6 lg:px-8">
        <Link
          to="/"
          className="flex shrink-0 items-center gap-2 text-base font-black tracking-tight text-brand-black sm:text-lg"
        >
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-brand-black text-brand-volt">
            <Footprints className="h-4 w-4" />
          </span>
          <span>KHMER PACE</span>
        </Link>

        <nav className="hidden items-center gap-6 text-sm font-semibold md:flex">
          <Link to="/catalog" className={navLinkClass(isCatalog && !activeDepartment)}>
            {t('nav.allGear')}
          </Link>
          <Link
            to="/catalog?department=APPAREL"
            className={navLinkClass(isCatalog && activeDepartment === 'APPAREL')}
          >
            {t('nav.runningApparel')}
          </Link>
          <Link
            to="/catalog?department=ACCESSORIES"
            className={navLinkClass(isCatalog && activeDepartment === 'ACCESSORIES')}
          >
            {t('nav.accessories')}
          </Link>
          <Link
            to="/admin"
            className={`flex items-center gap-1 ${navLinkClass(isAdmin)} ${
              isAdmin ? '' : 'text-stone-500'
            }`}
          >
            <ShieldCheck className="h-4 w-4" />
            {t('nav.admin')}
          </Link>
        </nav>

        <div className="flex items-center gap-2">
          <div
            className="flex items-center rounded-full border border-stone-200 bg-stone-50 p-0.5"
            role="group"
            aria-label={t('nav.languageLabel')}
          >
            <Languages className="ml-1.5 mr-0.5 hidden h-3.5 w-3.5 text-stone-400 sm:block" />
            <button
              type="button"
              onClick={() => setLanguage('en')}
              aria-pressed={language === 'en'}
              className={`rounded-full px-2 py-1 text-[11px] font-extrabold transition ${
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
              className={`rounded-full px-2 py-1 text-[11px] font-extrabold transition ${
                language === 'km'
                  ? 'bg-brand-black text-brand-volt'
                  : 'text-stone-500 hover:text-brand-black'
              }`}
            >
              ខ្មែរ
            </button>
          </div>

          {!loading &&
            (user ? (
              <div className="flex items-center gap-1.5">
                <Link
                  to="/account"
                  title={user.email || t('nav.account')}
                  className="inline-flex items-center gap-1.5 rounded-full border border-stone-200 bg-white px-3 py-2 text-xs font-bold text-stone-700 transition hover:border-stone-400 hover:text-brand-black"
                >
                  <UserRound className="h-4 w-4" />
                  <span className="hidden lg:inline">{t('nav.account')}</span>
                </Link>
                <button
                  type="button"
                  onClick={() => void signOut()}
                  title={t('nav.logout')}
                  aria-label={t('nav.logout')}
                  className="hidden rounded-full border border-stone-200 bg-white p-2 text-stone-600 transition hover:border-stone-400 hover:text-brand-black sm:inline-flex"
                >
                  <LogOut className="h-4 w-4" />
                </button>
              </div>
            ) : (
              <div className="hidden items-center gap-1.5 sm:flex">
                <Link
                  to="/login"
                  className="inline-flex items-center gap-1 rounded-full border border-stone-200 bg-white px-3 py-2 text-xs font-bold text-stone-700 transition hover:border-stone-400 hover:text-brand-black"
                >
                  <LogIn className="h-3.5 w-3.5" />
                  {t('nav.login')}
                </Link>
                <Link
                  to="/register"
                  className="hidden rounded-full bg-stone-100 px-3 py-2 text-xs font-bold text-stone-700 transition hover:bg-stone-200 lg:inline-flex"
                >
                  {t('nav.register')}
                </Link>
              </div>
            ))}

          <button
            type="button"
            onClick={openCart}
            className="relative inline-flex items-center gap-1.5 rounded-full bg-brand-black px-3 py-2 text-xs font-semibold text-white transition hover:bg-brand-slate sm:gap-2 sm:px-4 sm:text-sm"
          >
            <ShoppingBag className="h-4 w-4 text-brand-volt" />
            <span className="hidden sm:inline">{t('nav.cart')}</span>
            {totalItems > 0 && (
              <span className="flex h-5 min-w-[20px] items-center justify-center rounded-full bg-brand-volt px-1.5 text-[11px] font-extrabold text-brand-black">
                {totalItems}
              </span>
            )}
          </button>
        </div>
      </div>

      {/* Compact mobile navigation */}
      <nav className="flex gap-1.5 overflow-x-auto border-t border-stone-100 px-4 py-2 md:hidden">
        <Link
          to="/catalog"
          className={mobileLinkClass(isCatalog && !activeDepartment)}
        >
          {t('nav.allGear')}
        </Link>
        <Link
          to="/catalog?department=APPAREL"
          className={mobileLinkClass(isCatalog && activeDepartment === 'APPAREL')}
        >
          {t('nav.runningApparel')}
        </Link>
        <Link
          to="/catalog?department=ACCESSORIES"
          className={mobileLinkClass(isCatalog && activeDepartment === 'ACCESSORIES')}
        >
          {t('nav.accessories')}
        </Link>
        <Link to="/admin" className={mobileLinkClass(isAdmin)}>
          {t('nav.admin')}
        </Link>
        {!loading &&
          (user ? (
            <>
              <Link to="/account" className={mobileLinkClass(location.pathname === '/account')}>
                {t('nav.account')}
              </Link>
              <button
                type="button"
                onClick={() => void signOut()}
                className={mobileLinkClass(false)}
              >
                {t('nav.logout')}
              </button>
            </>
          ) : (
            <>
              <Link to="/login" className={mobileLinkClass(location.pathname === '/login')}>
                {t('nav.login')}
              </Link>
              <Link
                to="/register"
                className={mobileLinkClass(location.pathname === '/register')}
              >
                {t('nav.register')}
              </Link>
            </>
          ))}
      </nav>
    </header>
  );
};
