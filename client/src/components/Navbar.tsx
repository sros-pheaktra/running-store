import React, { useEffect, useRef, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import {
  HelpCircle,
  Mail,
  Megaphone,
  Menu,
  QrCode,
  Search,
  ShoppingBag,
  Sparkles,
  Tag,
  Truck,
  UserRound,
  Users,
  X,
  ChevronDown,
} from "lucide-react";
import { api } from "../services/api";
import { supabase } from "../lib/supabase";
import { AnnouncementItem, Product } from "../types";
import { getCategoryLabel } from "../lib/catalog";
import { useCartStore } from "../store/cartStore";
import { useLanguage } from "../context/LanguageContext";
import { useAuth } from "../context/AuthContext";

const NAV_LINKS = [
  { id: "product", to: "/catalog", key: "nav.product" },
  { id: "men", to: "/catalog?audience=Men", key: "nav.men" },
  { id: "women", to: "/catalog?audience=Women", key: "nav.women" },
  {
    id: "accessories",
    to: "/catalog?department=ACCESSORIES",
    key: "nav.accessoriesLink",
  },
  { id: "new", to: "/catalog?sort=newest", key: "nav.newArrivals" },
] as const;

function isNavLinkActive(
  id: (typeof NAV_LINKS)[number]["id"],
  pathname: string,
  search: string,
) {
  if (pathname !== "/catalog") return false;

  const params = new URLSearchParams(search);
  const audience = params.get("audience");
  const department = params.get("department");
  const sort = params.get("sort");

  switch (id) {
    case "men":
      return audience === "Men";
    case "women":
      return audience === "Women";
    case "accessories":
      return department === "ACCESSORIES" && !audience;
    case "new":
      return sort === "newest" && !audience && department !== "ACCESSORIES";
    case "product":
      return !audience && department !== "ACCESSORIES" && sort !== "newest";
  }
}

const SearchField: React.FC = () => {
  const { t } = useLanguage();
  const navigate = useNavigate();
  const addItem = useCartStore((s) => s.addItem);
  const openCart = useCartStore((s) => s.openCart);
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<Product[]>([]);
  const [searching, setSearching] = useState(false);
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const isCartOpen = useCartStore((s) => s.isOpen);
  const prevCartOpenRef = useRef(isCartOpen);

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

  useEffect(() => {
    const handlePointerDown = (e: MouseEvent) => {
      if (useCartStore.getState().isOpen) return;
      const target = e.target as HTMLElement | null;
      if (!target) return;
      if (containerRef.current?.contains(target)) return;
      if (target.closest("[data-cart-drawer]")) return;
      setDropdownOpen(false);
    };
    document.addEventListener("mousedown", handlePointerDown);
    return () => document.removeEventListener("mousedown", handlePointerDown);
  }, []);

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
        if (!cancelled) setResults([]);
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
  const showDropdown = dropdownOpen && trimmedQuery.length > 0;

  const clearSearch = () => {
    setQuery("");
    setResults([]);
    setSearching(false);
    setDropdownOpen(false);
  };

  const handleBlur = (e: React.FocusEvent<HTMLDivElement>) => {
    if (useCartStore.getState().isOpen) return;
    const related = e.relatedTarget as HTMLElement | null;
    if (!related) return;
    if (related.closest("[data-cart-drawer]")) return;
    if (!e.currentTarget.contains(related)) {
      setDropdownOpen(false);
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
    <div ref={containerRef} onBlur={handleBlur} className="w-full">
      <div className="relative w-full">
        <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-stone-400" />
        <input
          ref={inputRef}
          type="text"
          value={query}
          onFocus={() => setDropdownOpen(true)}
          onChange={(e) => {
            setQuery(e.target.value);
            setDropdownOpen(true);
          }}
          onKeyDown={(e) => {
            if (e.key === "Escape") {
              setDropdownOpen(false);
              inputRef.current?.blur();
            }
          }}
          placeholder={t("nav.searchPlaceholder")}
          aria-label={t("nav.searchPlaceholder")}
          className="h-9 w-full rounded-full bg-stone-100 pl-10 pr-9 text-sm text-stone-800 placeholder:text-stone-400 transition focus:outline-none sm:h-10"
        />
        {query && (
          <button
            type="button"
            onClick={() => {
              setQuery("");
              setResults([]);
              inputRef.current?.focus();
            }}
            aria-label={t("nav.clearSearch")}
            className="absolute right-3 top-1/2 -translate-y-1/2 text-stone-400 transition hover:text-brand-black"
          >
            <X className="h-4 w-4" />
          </button>
        )}
      </div>

      {showDropdown && (
        <div className="absolute left-0 right-0 top-full z-50 bg-white shadow-xl">
          <div className="mx-auto max-h-[70vh] max-w-6xl overflow-y-auto px-4 py-4 sm:px-6 lg:px-8">
            {searching && results.length === 0 ? (
              <div className="py-6 text-center text-sm font-semibold text-stone-500">
                {t("nav.searching")}
              </div>
            ) : results.length === 0 ? (
              <div className="py-6 text-center text-sm font-semibold text-stone-500">
                {t("nav.noSearchResults")}
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 sm:gap-4">
                {results.map((product) => {
                  const variants = product.variants || [];
                  const totalStock = variants.reduce(
                    (sum, v) => sum + (v.stock_quantity || 0),
                    0,
                  );
                  const firstAvailable = variants.find(
                    (v) => v.stock_quantity > 0,
                  );
                  const image =
                    variants.find((v) => v.stock_quantity > 0 && v.image_url)
                      ?.image_url ||
                    variants.find((v) => v.image_url)?.image_url ||
                    `https://placehold.co/400x400/0F1115/A3E635?text=${encodeURIComponent(
                      product.name.slice(0, 2),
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
                        const target = event.target as HTMLElement;
                        if (target.closest("button, a")) return;
                        clearSearch();
                        navigate(`/product/${product.id}`);
                      }}
                      className="group flex h-full cursor-pointer flex-col overflow-hidden rounded-xl border border-stone-200 bg-white transition duration-300 hover:-translate-y-0.5 hover:border-brand-black/20 hover:shadow-lg"
                    >
                      <div className="relative aspect-square overflow-hidden bg-stone-100">
                        <Link
                          to={`/product/${product.id}`}
                          onClick={clearSearch}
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
                            {t("stock.out")}
                          </span>
                        )}
                      </div>

                      <div className="flex flex-1 flex-col p-2.5 sm:p-3">
                        <div className="flex items-center justify-between gap-2 text-[9px] font-extrabold uppercase tracking-wider text-stone-400">
                          <span className="min-w-0 flex-1 truncate">
                            {categoryLabel}
                          </span>
                          {colors.length > 0 && (
                            <div className="flex shrink-0 items-center -space-x-1">
                              {colors.slice(0, 4).map(([colorName, hex]) => (
                                <span
                                  key={colorName}
                                  title={colorName}
                                  style={{ backgroundColor: hex || "#D6D3D1" }}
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
                          onClick={clearSearch}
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
                                {firstAvailable
                                  ? t("home.addToBag")
                                  : t("stock.out")}
                              </span>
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

const DISMISSED_ANNOUNCEMENT_KEY = "glit:dismissed-announcement";

function renderAnnouncementIcon(icon: AnnouncementItem["icon"], index: number) {
  const accent = index % 2 === 1 ? "text-brand-orange" : "text-brand-volt";
  switch (icon) {
    case "truck":
      return (
        <Truck className={`h-3 w-3 shrink-0 ${accent}`} aria-hidden="true" />
      );
    case "qrcode":
      return (
        <QrCode className={`h-3 w-3 shrink-0 ${accent}`} aria-hidden="true" />
      );
    case "sparkles":
      return (
        <Sparkles className={`h-3 w-3 shrink-0 ${accent}`} aria-hidden="true" />
      );
    case "tag":
      return (
        <Tag className={`h-3 w-3 shrink-0 ${accent}`} aria-hidden="true" />
      );
    case "megaphone":
      return (
        <Megaphone
          className={`h-3 w-3 shrink-0 ${accent}`}
          aria-hidden="true"
        />
      );
    default:
      return null;
  }
}

function safeAnnouncementLink(raw?: string | null): string | null {
  const value = (raw || "").trim();
  if (!value) return null;
  if (value.startsWith("/") || /^https?:\/\//i.test(value)) return value;
  return null;
}

export const Navbar: React.FC = () => {
  const totalItems = useCartStore((s) => s.getTotalItems());
  const { language, setLanguage, t } = useLanguage();
  const { user, loading } = useAuth();
  const location = useLocation();
  const isCartPage = location.pathname === "/cart";
  const currentPath = `${location.pathname}${location.search}${location.hash}`;
  const loginHref =
    location.pathname === "/login" || location.pathname === "/register"
      ? "/login"
      : `/login?redirect=${encodeURIComponent(currentPath)}`;
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [helpMenuOpen, setHelpMenuOpen] = useState(false);
  const [languageMenuOpen, setLanguageMenuOpen] = useState(false);
  const helpMenuRef = useRef<HTMLDivElement>(null);
  const languageMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setMobileMenuOpen(false);
    setHelpMenuOpen(false);
    setLanguageMenuOpen(false);
  }, [location.pathname, location.search]);

  useEffect(() => {
    if (!helpMenuOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setHelpMenuOpen(false);
    };
    const handlePointerDown = (event: MouseEvent | TouchEvent) => {
      if (
        helpMenuRef.current &&
        !helpMenuRef.current.contains(event.target as Node)
      ) {
        setHelpMenuOpen(false);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    document.addEventListener("mousedown", handlePointerDown);
    document.addEventListener("touchstart", handlePointerDown);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      document.removeEventListener("mousedown", handlePointerDown);
      document.removeEventListener("touchstart", handlePointerDown);
    };
  }, [helpMenuOpen]);

  useEffect(() => {
    if (!languageMenuOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setLanguageMenuOpen(false);
    };
    const handlePointerDown = (event: MouseEvent | TouchEvent) => {
      if (
        languageMenuRef.current &&
        !languageMenuRef.current.contains(event.target as Node)
      ) {
        setLanguageMenuOpen(false);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    document.addEventListener("mousedown", handlePointerDown);
    document.addEventListener("touchstart", handlePointerDown);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      document.removeEventListener("mousedown", handlePointerDown);
      document.removeEventListener("touchstart", handlePointerDown);
    };
  }, [languageMenuOpen]);

  useEffect(() => {
    if (!mobileMenuOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setMobileMenuOpen(false);
    };
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [mobileMenuOpen]);

  // undefined = not yet migrated / fallback to default i18n bar; [] = admin hid all items
  const [announcements, setAnnouncements] = useState<
    AnnouncementItem[] | undefined
  >(undefined);
  const [dismissedSignature, setDismissedSignature] = useState<string | null>(
    () => {
      try {
        return sessionStorage.getItem(DISMISSED_ANNOUNCEMENT_KEY);
      } catch {
        return null;
      }
    },
  );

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
      .channel("navbar-announcement-bar")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "announcement_items" },
        () => loadAnnouncements(),
      )
      .subscribe();

    return () => {
      active = false;
      void supabase.removeChannel(channel);
    };
  }, []);

  const visibleAnnouncements: AnnouncementItem[] =
  announcements?.filter((item) => item.is_active) ?? [];

  const announcementSignature = visibleAnnouncements
    .map(
      (item) =>
        `${item.id}:${item.text}:${item.text_km || ""}:${item.link_url || ""}:${item.icon}`,
    )
    .join("|");

  const showAnnouncementBar =
    visibleAnnouncements.length > 0 &&
    dismissedSignature !== announcementSignature;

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
                language === "km" && item.text_km?.trim()
                  ? item.text_km.trim()
                  : item.text;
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
                    <span
                      aria-hidden="true"
                      className="shrink-0 text-brand-volt"
                    >
                      •
                    </span>
                  )}
                  {href ? (
                    href.startsWith("/") ? (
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
                    <span className="inline-flex shrink-0 items-center gap-1.5">
                      {content}
                    </span>
                  )}
                </React.Fragment>
              );
            })}
          </div>
          <button
            type="button"
            onClick={handleDismissAnnouncementBar}
            aria-label={t("announce.close")}
            className="absolute right-2 top-1/2 -translate-y-1/2 rounded-md p-1 text-stone-400 transition hover:bg-white/10 hover:text-white"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      <header className="sticky top-0 z-30 bg-white">
        {/* First Bar: Logo, Searchfield, Login, Cart, Help, Language */}
        <div className="relative flex w-full flex-wrap items-center justify-between gap-2 px-3 py-2.5 sm:flex-nowrap sm:gap-4 sm:px-6 lg:px-8">
          {/* Logo */}
          <Link
            to="/"
            className="flex shrink-0 items-center"
            aria-label="glit home"
          >
            <img
              src="/glit-logo.svg"
              alt="glit"
              className="h-7 w-auto max-w-[180px] object-contain max-[350px]:h-6 sm:h-9 lg:h-10"
            />
          </Link>

          {/* Search Field (full row on mobile, centered inline on tablet/desktop) */}
          <div className="order-3 w-full sm:order-none sm:mx-auto sm:max-w-xl sm:flex-1">
            <SearchField />
          </div>

          {/* Right Actions: Login, Cart, Help, Language */}
          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2.5">
            {/* Login / Account */}
            {!loading &&
              (user ? (
                <Link
                  to="/account"
                  title={t("nav.account")}
                  aria-label={t("nav.account")}
                  className="hidden items-center justify-center p-1 text-stone-700 transition hover:text-brand-black sm:inline-flex"
                >
                  <UserRound
                    className="h-[18px] w-[18px] max-[350px]:h-4 max-[350px]:w-4 sm:h-5 sm:w-5"
                    strokeWidth={1.9}
                  />
                </Link>
              ) : (
                <Link
                  to={loginHref}
                  title={t("nav.login")}
                  aria-label={t("nav.login")}
                  className="hidden items-center justify-center p-1 text-stone-700 transition hover:text-brand-black sm:inline-flex"
                >
                  <UserRound
                    className="h-[18px] w-[18px] max-[350px]:h-4 max-[350px]:w-4 sm:h-5 sm:w-5"
                    strokeWidth={1.9}
                  />
                </Link>
              ))}

            {/* Cart */}
            <Link
              to="/cart"
              title={t("nav.cart")}
              aria-label={
                totalItems > 0
                  ? `${t("nav.cart")} (${totalItems})`
                  : t("nav.cart")
              }
              aria-current={isCartPage ? "page" : undefined}
              className="relative hidden items-center justify-center p-1 text-stone-700 transition hover:text-brand-black sm:inline-flex"
            >
              <ShoppingBag
                className="h-[18px] w-[18px] max-[350px]:h-4 max-[350px]:w-4 sm:h-5 sm:w-5"
                strokeWidth={1.9}
                aria-hidden="true"
              />
              {totalItems > 0 && (
                <span
                  aria-hidden="true"
                  className="absolute -right-1.5 -top-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-red-600 px-1 text-[10px] font-extrabold leading-none text-white ring-2 ring-white"
                >
                  {totalItems > 99 ? "99+" : totalItems}
                </span>
              )}
            </Link>

            {/* Help dropdown */}
            <div
              ref={helpMenuRef}
              className="relative hidden sm:block"
              onMouseEnter={() => setHelpMenuOpen(true)}
              onMouseLeave={() => setHelpMenuOpen(false)}
            >
              <button
                type="button"
                title={t("nav.help")}
                aria-label={t("nav.help")}
                aria-haspopup="menu"
                aria-expanded={helpMenuOpen}
                aria-controls="help-dropdown-menu"
                onClick={() => setHelpMenuOpen((open) => !open)}
                className="inline-flex items-center justify-center p-1 text-stone-700 transition hover:text-brand-black"
              >
                <HelpCircle
                  className="h-[18px] w-[18px] max-[350px]:h-4 max-[350px]:w-4 sm:h-5 sm:w-5"
                  strokeWidth={1.9}
                  aria-hidden="true"
                />
              </button>

              {helpMenuOpen && (
                <div className="absolute -right-20 top-full z-50">
                  <div
                    id="help-dropdown-menu"
                    role="menu"
                    aria-label={t("nav.help")}
                    className="min-w-[180px] overflow-hidden rounded-xl border border-stone-200 bg-white py-1.5 shadow-lg shadow-black/10"
                  >
                    <Link
                      to="/how-to-order"
                      role="menuitem"
                      onClick={() => setHelpMenuOpen(false)}
                      aria-current={
                        location.pathname === "/how-to-order" ? "page" : undefined
                      }
                      className={`flex items-center gap-2.5 px-3.5 py-2.5 text-sm font-semibold transition ${
                        location.pathname === "/how-to-order"
                          ? "bg-stone-100 text-brand-black"
                          : "text-stone-700 hover:bg-stone-50 hover:text-brand-black"
                      }`}
                    >
                      <ShoppingBag
                        className="h-4 w-4 shrink-0"
                        strokeWidth={1.9}
                        aria-hidden="true"
                      />
                      {t("footer.howToOrder")}
                    </Link>
                    <Link
                      to="/about"
                      role="menuitem"
                      onClick={() => setHelpMenuOpen(false)}
                      aria-current={
                        location.pathname === "/about" ? "page" : undefined
                      }
                      className={`flex items-center gap-2.5 px-3.5 py-2.5 text-sm font-semibold transition ${
                        location.pathname === "/about"
                          ? "bg-stone-100 text-brand-black"
                          : "text-stone-700 hover:bg-stone-50 hover:text-brand-black"
                      }`}
                    >
                      <Users
                        className="h-4 w-4 shrink-0"
                        strokeWidth={1.9}
                        aria-hidden="true"
                      />
                      {t("footer.aboutus")}
                    </Link>
                    <Link
                      to="/contact"
                      role="menuitem"
                      onClick={() => setHelpMenuOpen(false)}
                      aria-current={
                        location.pathname === "/contact" ? "page" : undefined
                      }
                      className={`flex items-center gap-2.5 px-3.5 py-2.5 text-sm font-semibold transition ${
                        location.pathname === "/contact"
                          ? "bg-stone-100 text-brand-black"
                          : "text-stone-700 hover:bg-stone-50 hover:text-brand-black"
                      }`}
                    >
                      <Mail
                        className="h-4 w-4 shrink-0"
                        strokeWidth={1.9}
                        aria-hidden="true"
                      />
                      {t("footer.contactus")}
                    </Link>
                  </div>
                </div>
              )}
            </div>

            {/* Language Change */}
            <div
              ref={languageMenuRef}
              className="relative flex items-center"
              onMouseEnter={() => setLanguageMenuOpen(true)}
              onMouseLeave={() => setLanguageMenuOpen(false)}
            >
              <button
                type="button"
                aria-label={t("nav.languageLabel")}
                aria-haspopup="menu"
                aria-expanded={languageMenuOpen}
                aria-controls="language-dropdown-menu"
                onClick={() => setLanguageMenuOpen((open) => !open)}
                className="inline-flex cursor-pointer items-center justify-center gap-1 bg-transparent py-1 pl-1 pr-1 text-xs font-semibold text-stone-700 transition hover:text-brand-black focus:outline-none sm:text-sm"
              >
                {language === "en" ? "EN" : "ខ្មែរ"}
                <ChevronDown
                  className={`h-3.5 w-3.5 text-stone-500 transition-transform ${
                    languageMenuOpen ? "rotate-180" : ""
                  }`}
                  aria-hidden="true"
                />
              </button>

              {languageMenuOpen && (
                <div className="absolute min-w-[50px] right-0 top-full z-50">
                  <div
                    id="language-dropdown-menu"
                    role="menu"
                    aria-label={t("nav.languageLabel")}
                    className="min-w-[40px] overflow-hidden rounded-xl border border-stone-200 bg-white py-1.5 text-center shadow-lg shadow-black/10"
                  >
                    {(
                      [
                        { value: "en", label: "EN" },
                        { value: "km", label: "ខ្មែរ" },
                      ] as const
                    ).map((option) => {
                      const selected = language === option.value;
                      return (
                        <button
                          key={option.value}
                          type="button"
                          role="menuitemradio"
                          aria-checked={selected}
                          onClick={() => {
                            setLanguage(option.value);
                            setLanguageMenuOpen(false);
                          }}
                          className={`flex w-full items-center justify-center px-2 py-2 text-center text-sm font-semibold transition ${
                            selected
                              ? "bg-stone-200/70 text-brand-black"
                              : "text-stone-700 hover:bg-stone-50 hover:text-brand-black"
                          }`}
                        >
                          {option.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>

            {/* Mobile menu toggle */}
            <button
              type="button"
              onClick={() => setMobileMenuOpen((open) => !open)}
              aria-label={
                mobileMenuOpen ? t("nav.closeMenu") : t("nav.openMenu")
              }
              aria-expanded={mobileMenuOpen}
              aria-controls="mobile-nav-menu"
              className="inline-flex items-center justify-center p-1 text-stone-700 transition hover:text-brand-black sm:hidden"
            >
              {mobileMenuOpen ? (
                <X
                  className="h-[18px] w-[18px] max-[350px]:h-4 max-[350px]:w-4"
                  strokeWidth={1.9}
                  aria-hidden="true"
                />
              ) : (
                <Menu
                  className="h-[18px] w-[18px] max-[350px]:h-4 max-[350px]:w-4"
                  strokeWidth={1.9}
                  aria-hidden="true"
                />
              )}
            </button>
          </div>
        </div>

        {/* Second Bar: Navlinks (tablet/desktop) */}
        <nav
          aria-label={t("nav.departments")}
          className="hidden bg-white sm:block"
        >
          <div className="no-scrollbar flex h-10 w-full items-center gap-1 overflow-x-auto px-3 sm:justify-start sm:gap-2 sm:px-6 lg:h-11 lg:px-8">
            {NAV_LINKS.map((item) => {
              const active = isNavLinkActive(
                item.id,
                location.pathname,
                location.search,
              );
              return (
                <Link
                  key={item.id}
                  to={item.to}
                  aria-current={active ? "page" : undefined}
                  className={`shrink-0 whitespace-nowrap rounded-lg px-3 py-1.5 text-xs font-extrabold transition sm:text-sm sm:font-semibold ${
                    active
                      ? "bg-brand-black text-brand-volt"
                      : "text-stone-600 hover:bg-stone-100 hover:text-brand-black"
                  }`}
                >
                  {t(item.key)}
                </Link>
              );
            })}
          </div>
        </nav>
      </header>

      {/* Mobile half-screen sidebar */}
      {mobileMenuOpen && (
        <>
          <div
            className="fixed inset-0 z-40 bg-black/40 sm:hidden"
            onClick={() => setMobileMenuOpen(false)}
            aria-hidden="true"
          />
          <aside
            id="mobile-nav-menu"
            role="dialog"
            aria-modal="true"
            aria-label={t("nav.menu")}
            className="fixed inset-y-0 right-0 z-50 flex w-1/2 min-w-[200px] max-w-[320px] flex-col bg-white shadow-2xl sm:hidden"
          >
            <div className="flex shrink-0 items-center justify-between border-b border-stone-200 px-3 py-3">
              <span className="text-sm font-black tracking-tight text-brand-black">
                {t("nav.menu")}
              </span>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                aria-label={t("nav.closeMenu")}
                autoFocus
                className="inline-flex items-center justify-center rounded-md p-1 text-stone-600 transition hover:bg-stone-100 hover:text-brand-black"
              >
                <X className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto px-2 py-3">
              <nav aria-label={t("nav.departments")}>
                <div className="flex flex-col gap-1">
                  {NAV_LINKS.map((item) => {
                    const active = isNavLinkActive(
                      item.id,
                      location.pathname,
                      location.search,
                    );
                    return (
                      <Link
                        key={item.id}
                        to={item.to}
                        onClick={() => setMobileMenuOpen(false)}
                        aria-current={active ? "page" : undefined}
                        className={`rounded-lg px-2.5 py-2.5 text-sm font-extrabold transition ${
                          active
                            ? "bg-brand-black text-brand-volt"
                            : "text-stone-700 hover:bg-stone-100 hover:text-brand-black"
                        }`}
                      >
                        {t(item.key)}
                      </Link>
                    );
                  })}
                </div>
              </nav>

              <div className="my-3 border-t border-stone-200" />

              <nav aria-label={t("nav.account")}>
                <div className="flex flex-col gap-1">
                  {!loading &&
                    (user ? (
                      <Link
                        to="/account"
                        onClick={() => setMobileMenuOpen(false)}
                        aria-current={
                          location.pathname === "/account" ? "page" : undefined
                        }
                        className={`flex items-center gap-2.5 rounded-lg px-2.5 py-2.5 text-sm font-extrabold transition ${
                          location.pathname === "/account"
                            ? "bg-brand-black text-brand-volt"
                            : "text-stone-700 hover:bg-stone-100 hover:text-brand-black"
                        }`}
                      >
                        <UserRound
                          className="h-4 w-4 shrink-0"
                          strokeWidth={1.9}
                          aria-hidden="true"
                        />
                        <span className="min-w-0 truncate">
                          {t("nav.account")}
                        </span>
                      </Link>
                    ) : (
                      <Link
                        to={loginHref}
                        onClick={() => setMobileMenuOpen(false)}
                        aria-current={
                          location.pathname === "/login" ? "page" : undefined
                        }
                        className={`flex items-center gap-2.5 rounded-lg px-2.5 py-2.5 text-sm font-extrabold transition ${
                          location.pathname === "/login"
                            ? "bg-brand-black text-brand-volt"
                            : "text-stone-700 hover:bg-stone-100 hover:text-brand-black"
                        }`}
                      >
                        <UserRound
                          className="h-4 w-4 shrink-0"
                          strokeWidth={1.9}
                          aria-hidden="true"
                        />
                        <span className="min-w-0 truncate">
                          {t("nav.login")}
                        </span>
                      </Link>
                    ))}

                  <Link
                    to="/cart"
                    onClick={() => setMobileMenuOpen(false)}
                    aria-current={isCartPage ? "page" : undefined}
                    className={`flex items-center gap-2.5 rounded-lg px-2.5 py-2.5 text-sm font-extrabold transition ${
                      isCartPage
                        ? "bg-brand-black text-brand-volt"
                        : "text-stone-700 hover:bg-stone-100 hover:text-brand-black"
                    }`}
                  >
                    <ShoppingBag
                      className="h-4 w-4 shrink-0"
                      strokeWidth={1.9}
                      aria-hidden="true"
                    />
                    <span className="min-w-0 flex-1 truncate">
                      {t("nav.cart")}
                    </span>
                    {totalItems > 0 && (
                      <span className="inline-flex h-5 min-w-[20px] shrink-0 items-center justify-center rounded-full bg-red-600 px-1.5 text-[10px] font-extrabold leading-none text-white">
                        {totalItems > 99 ? "99+" : totalItems}
                      </span>
                    )}
                  </Link>

                  <Link
                    to="/how-to-order"
                    onClick={() => setMobileMenuOpen(false)}
                    aria-current={
                      location.pathname === "/how-to-order" ? "page" : undefined
                    }
                    className={`flex items-center gap-2.5 rounded-lg px-2.5 py-2.5 text-sm font-extrabold transition ${
                      location.pathname === "/how-to-order"
                        ? "bg-brand-black text-brand-volt"
                        : "text-stone-700 hover:bg-stone-100 hover:text-brand-black"
                    }`}
                  >
                    <ShoppingBag
                      className="h-4 w-4 shrink-0"
                      strokeWidth={1.9}
                      aria-hidden="true"
                    />
                    <span className="min-w-0 truncate">
                      {t("footer.howToOrder")}
                    </span>
                  </Link>

                  <Link
                    to="/about"
                    onClick={() => setMobileMenuOpen(false)}
                    aria-current={
                      location.pathname === "/about" ? "page" : undefined
                    }
                    className={`flex items-center gap-2.5 rounded-lg px-2.5 py-2.5 text-sm font-extrabold transition ${
                      location.pathname === "/about"
                        ? "bg-brand-black text-brand-volt"
                        : "text-stone-700 hover:bg-stone-100 hover:text-brand-black"
                    }`}
                  >
                    <Users
                      className="h-4 w-4 shrink-0"
                      strokeWidth={1.9}
                      aria-hidden="true"
                    />
                    <span className="min-w-0 truncate">
                      {t("footer.aboutus")}
                    </span>
                  </Link>

                  <Link
                    to="/contact"
                    onClick={() => setMobileMenuOpen(false)}
                    aria-current={
                      location.pathname === "/contact" ? "page" : undefined
                    }
                    className={`flex items-center gap-2.5 rounded-lg px-2.5 py-2.5 text-sm font-extrabold transition ${
                      location.pathname === "/contact"
                        ? "bg-brand-black text-brand-volt"
                        : "text-stone-700 hover:bg-stone-100 hover:text-brand-black"
                    }`}
                  >
                    <Mail
                      className="h-4 w-4 shrink-0"
                      strokeWidth={1.9}
                      aria-hidden="true"
                    />
                    <span className="min-w-0 truncate">
                      {t("footer.contactus")}
                    </span>
                  </Link>
                </div>
              </nav>
            </div>
          </aside>
        </>
      )}
    </>
  );
};