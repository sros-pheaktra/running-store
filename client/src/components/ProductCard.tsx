import React from "react";
import { Link, useNavigate } from "react-router-dom";
import { Flame, ShoppingBag } from "lucide-react";
import { Product } from "../types";
import { useLanguage } from "../context/LanguageContext";
import {
  getCategoryLabel,
  getLocalizedProductName,
  getTotalStock,
  LOW_STOCK_THRESHOLD,
} from "../lib/catalog";
import {
  getColorways,
  getPricing,
  getProductCardImage,
  placeholderProductImage,
} from "../lib/productDetail";

interface ProductCardProps {
  product: Product;
  onAddToBag: (product: Product) => void;
  className?: string;
}

const handleImageError = (
  event: React.SyntheticEvent<HTMLImageElement>,
  fallback: string,
) => {
  const target = event.currentTarget;
  if (target.dataset.fallbackApplied === "true") return;
  target.dataset.fallbackApplied = "true";
  target.src = fallback;
};

export const ProductCard: React.FC<ProductCardProps> = ({
  product,
  onAddToBag,
  className = "",
}) => {
  const { language, t } = useLanguage();
  const navigate = useNavigate();

  const variants = product.variants || [];
  const totalStock = getTotalStock(product);
  const firstAvailable = variants.find((variant) => variant.stock_quantity > 0);
  const displayName = getLocalizedProductName(product, language);
  const fallbackImage = placeholderProductImage(product.name);
  const image = getProductCardImage(product);
  const colorways = getColorways(product);
  const categoryLabel = getCategoryLabel(product.category, t);
  const pricing = getPricing(product, null);
  const inStock = totalStock > 0;
  const lowStock = inStock && totalStock <= LOW_STOCK_THRESHOLD;

  return (
    <article
      onClick={(event) => {
        const target = event.target as HTMLElement;
        if (target.closest("button, a")) return;
        navigate(`/product/${product.id}`);
      }}
      className={`group flex h-full cursor-pointer flex-col overflow-hidden rounded-2xl border border-stone-200 bg-white transition duration-300 hover:-translate-y-0.5 hover:border-brand-black/20 hover:shadow-lg ${className}`}
    >
      <div className="relative aspect-square overflow-hidden bg-stone-100">
        <Link
          to={`/product/${product.id}`}
          aria-label={`${t("home.viewDetails")}: ${displayName}`}
          className="block h-full w-full focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand-black"
        >
          <img
            src={image}
            alt={displayName}
            loading="lazy"
            onError={(event) => handleImageError(event, fallbackImage)}
            className="h-full w-full object-cover transition duration-500 group-hover:scale-105"
          />
        </Link>

        <div className="pointer-events-none absolute left-2 top-2 flex max-w-[calc(100%-1rem)] flex-col items-start gap-1 sm:left-3 sm:top-3 sm:gap-1.5">
          {!inStock ? (
            <span className="rounded-full bg-brand-black px-2.5 py-1 text-[10px] font-extrabold uppercase tracking-wide text-white shadow-sm">
              {t("stock.out")}
            </span>
          ) : lowStock ? (
            <span className="inline-flex items-center gap-1 rounded-full bg-amber-400 px-2.5 py-1 text-[10px] font-extrabold leading-snug text-brand-black shadow-sm">
              <Flame className="h-3 w-3 shrink-0" aria-hidden="true" />
              {t("stock.lowAlert")}
            </span>
          ) : null}
          {pricing.discountPct > 0 ? (
            <span className="rounded-full bg-brand-orange px-2.5 py-1 text-[10px] font-extrabold uppercase tracking-wide text-white shadow-sm">
              -{pricing.discountPct}%
            </span>
          ) : null}
        </div>
      </div>

      <div className="flex flex-1 flex-col p-3 sm:p-3.5">
        <div className="flex min-w-0 items-center justify-between gap-2 text-[8px] font-extrabold uppercase tracking-wider text-stone-400 sm:text-[9px]">
          <span
            className="min-w-0 flex-1 truncate text-left"
            title={categoryLabel}
          >
            {categoryLabel}
          </span>
          {colorways.length > 0 ? (
            <div className="flex shrink-0 items-center -space-x-1">
              {colorways.slice(0, 4).map((colorway) => (
                <span
                  key={colorway.color}
                  title={colorway.color}
                  style={{ backgroundColor: colorway.hex || "#D6D3D1" }}
                  className="h-3 w-3 rounded-full border border-stone-300 ring-1 ring-white sm:h-3.5 sm:w-3.5"
                />
              ))}
              {colorways.length > 4 ? (
                <span className="flex h-3 min-w-[12px] items-center justify-center rounded-full bg-stone-200 px-0.5 text-[7px] font-extrabold text-stone-600 ring-1 ring-white sm:h-3.5 sm:min-w-[14px]">
                  +{colorways.length - 4}
                </span>
              ) : null}
            </div>
          ) : null}
        </div>

        <Link
          to={`/product/${product.id}`}
          className="mt-1.5 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-black"
        >
          <h3 className="line-clamp-2 text-[13px] font-black leading-snug tracking-tight text-brand-black transition group-hover:text-brand-orange sm:text-sm">
            {displayName}
          </h3>
        </Link>

        <div className="mt-auto pt-3">
          <div className="flex min-w-0 flex-wrap items-baseline gap-x-1.5">
            <span className="whitespace-nowrap text-sm font-black text-brand-black">
              ${pricing.current.toFixed(2)}
            </span>
            {pricing.compareAt !== null ? (
              <span className="whitespace-nowrap text-[11px] font-bold text-stone-400 line-through">
                ${pricing.compareAt.toFixed(2)}
              </span>
            ) : null}
          </div>

          <div className="mt-2.5 flex items-center gap-1.5">
            <button
              type="button"
              onClick={(event) => {
                event.stopPropagation();
                onAddToBag(product);
              }}
              disabled={!firstAvailable}
              className="inline-flex h-9 min-w-0 flex-1 items-center justify-center gap-1.5 rounded-xl bg-brand-black px-2.5 text-[11px] font-extrabold text-white transition hover:bg-brand-slate disabled:cursor-not-allowed disabled:bg-stone-200 disabled:text-stone-400"
            >
              <ShoppingBag
                className="h-3.5 w-3.5 shrink-0 text-brand-volt"
                aria-hidden="true"
              />
              <span className="truncate">
                {firstAvailable ? t("home.addToBag") : t("stock.out")}
              </span>
            </button>
          </div>
        </div>
      </div>
    </article>
  );
};
