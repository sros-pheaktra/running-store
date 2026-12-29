import React, { useEffect } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  ChevronLeft,
  Home,
  LayoutGrid,
  ShoppingBag,
  User,
} from 'lucide-react';
import { useCartStore } from '../../store/cartStore';
import { useAuth } from '../../context/AuthContext';
import { getTelegramWebApp, initTelegramUi, telegramHaptic } from '../../lib/telegram';

const TABS = [
  { to: '/', label: 'Home', Icon: Home },
  { to: '/catalog', label: 'Shop', Icon: LayoutGrid },
  { to: '/cart', label: 'Cart', Icon: ShoppingBag },
  { to: '/account', label: 'Account', Icon: User },
] as const;

export const TelegramShell: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const location = useLocation();
  const navigate = useNavigate();
  const itemCount = useCartStore((s) => s.getTotalItems());
  const { telegramError } = useAuth();

  const isRoot = location.pathname === '/';

  useEffect(() => {
    initTelegramUi();
  }, []);

  // Sync Telegram's native back button with router history.
  useEffect(() => {
    const backButton = getTelegramWebApp()?.BackButton;
    if (!backButton) return;

    const handler = () => {
      telegramHaptic('light');
      navigate(-1);
    };

    if (isRoot) {
      backButton.hide();
      return;
    }

    backButton.show();
    backButton.onClick(handler);

    return () => {
      backButton.offClick(handler);
      backButton.hide();
    };
  }, [isRoot, navigate]);

  return (
    <div className="flex min-h-screen flex-col bg-white text-brand-black">
      {telegramError && (
        <div
          role="alert"
          className="flex items-start gap-2 bg-red-50 px-4 py-2 text-xs font-semibold text-red-700"
        >
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>Sign-in failed: {telegramError}</span>
        </div>
      )}

      <header className="sticky top-0 z-40 flex items-center justify-between border-b border-stone-100 bg-white/95 px-4 py-3 backdrop-blur">
        <div className="flex items-center gap-2">
          {!isRoot && (
            <button
              type="button"
              onClick={() => {
                telegramHaptic('light');
                navigate(-1);
              }}
              aria-label="Go back"
              className="rounded-full p-1.5 text-stone-700 transition hover:bg-stone-100"
            >
              <ChevronLeft className="h-5 w-5" />
            </button>
          )}
          <Link
            to="/"
            onClick={() => telegramHaptic('light')}
            className="flex items-center gap-2"
            aria-label="GLIT home"
          >
            <img src="/glit-logo.svg" alt="GLIT" className="h-6 w-auto" />
          </Link>
        </div>

        <Link
          to="/cart"
          onClick={() => telegramHaptic('light')}
          aria-label={`Cart (${itemCount} items)`}
          className="relative rounded-full p-2 text-stone-700 transition hover:bg-stone-100"
        >
          <ShoppingBag className="h-5 w-5" />
          {itemCount > 0 && (
            <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-brand-orange px-1 text-[10px] font-black text-white">
              {itemCount > 99 ? '99+' : itemCount}
            </span>
          )}
        </Link>
      </header>

      <main className="flex-1 pb-[calc(4.5rem+env(safe-area-inset-bottom))]">{children}</main>

      <nav
        aria-label="Bottom navigation"
        className="fixed inset-x-0 bottom-0 z-40 border-t border-stone-200 bg-white/95 backdrop-blur"
        style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}
      >
        <div className="grid grid-cols-4">
          {TABS.map(({ to, label, Icon }) => {
            const active =
              to === '/'
                ? isRoot
                : location.pathname === to ||
                  location.pathname.startsWith(`${to}/`) ||
                  (to === '/cart' &&
                    (location.pathname === '/checkout' ||
                      location.pathname.startsWith('/checkout/')));

            return (
              <Link
                key={to}
                to={to}
                onClick={() => telegramHaptic('light')}
                aria-current={active ? 'page' : undefined}
                className={`flex flex-col items-center gap-0.5 py-2 text-[10px] font-bold transition ${
                  active ? 'text-brand-orange' : 'text-stone-400'
                }`}
              >
                <Icon className="h-5 w-5" />
                <span>{label}</span>
              </Link>
            );
          })}
        </div>
      </nav>
    </div>
  );
};