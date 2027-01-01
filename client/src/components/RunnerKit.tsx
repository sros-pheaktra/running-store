import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import type { Product, ProductVariant } from "../types";
import { useLanguage } from "../context/LanguageContext";
interface KitHotspot {
  id: string;
  label: string;
  productId?: string;
  variantId?: string;
  dot: { x: number; y: number };
  elbow: { x: number; y: number };
  card: { x: number; y: number };
  /** Exact % point where the SVG line meets the card edge */
  lineEnd: { x: number; y: number };
  align: "left" | "right";
}

const API_BASE = (import.meta.env.VITE_API_URL || "").replace(/\/+$/, "");

const HOTSPOTS: KitHotspot[] = [
  {
    id: "sun-glasses",
    label: "Sun Glasses",
    productId: "",
    variantId: "",
    dot: { x: 30.2, y: 12.8 },
    elbow: { x: 27.2, y: 8 },
    card: { x: 24.5, y: 6.5 },
    lineEnd: { x: 24.5, y: 6.5 },
    align: "left",
  },
  {
    id: "Singlet",
    label: "Singlets & Tops",
    productId: "",
    variantId: "",
    dot: { x: 30.2, y: 31.8 },
    elbow: { x: 23.2, y: 27.2 },
    card: { x: 20.5, y: 26.5 },
    lineEnd: { x: 20.5, y: 26.5 },
    align: "left",
  },
  {
    id: "2 layer short",
    label: "Short",
    productId: "e95b3be7-a1a7-4ea3-a9e8-38d212c906a5",
    variantId: "8d8342bd-e227-4448-8fd0-704b9805a158",
    dot: { x: 29.4, y: 55.5 },
    elbow: { x: 24.8, y: 60.2 },
    card: { x: 20.5, y: 62.5 },
    lineEnd: { x: 20.5, y: 62.5 },
    align: "left",
  },
  {
    id: "accessories-vest",
    label: "Hydration Vests",
    productId: "",
    variantId: "",
    dot: { x: 52.4, y: 34.1 },
    elbow: { x: 56.6, y: 23.5 },
    card: { x: 58.0, y: 23.5 },
    lineEnd: { x: 58.0, y: 23.5 },
    align: "right",
  },
  {
    id: "T-shirt",
    label: "T-Shirt",
    productId: "",
    variantId: "",
    dot: { x: 45.4, y: 30.1 },
    elbow: { x: 35.2, y: 23.5 },
    card: { x: 30.0, y: 23.5 },
    lineEnd: { x: 30.0, y: 23.5 },
    align: "right",
  },
  {
    id: "man-cap",
    label: "Ultra-Thin Cap",
    productId: "",
    variantId: "",
    dot: { x: 69.1, y: 7.0 },
    elbow: { x: 73.5, y: 13.5 },
    card: { x: 78.2, y: 13.5 },
    lineEnd: { x: 78.2, y: 13.5 },
    align: "right",
  },
  {
    id: "long-sleeve shirt",
    label: "Long-Sleeve T-Shirt",
    productId: "",
    variantId: "",
    dot: { x: 72.1, y: 30.2 },
    elbow: { x: 78.5, y: 23.5 },
    card: { x: 80.2, y: 23.5 },
    lineEnd: { x: 80.2, y: 23.5 },
    align: "right",
  },
  {
    id: "double-layer short",
    label: "Long-Sleeved T-Shirt",
    productId: "",
    variantId: "",
    dot: { x: 70.6, y: 60.7 },
    elbow: { x: 76.5, y: 68.5 },
    card: { x: 78.2, y: 68.5 },
    lineEnd: { x: 78.2, y: 68.5 },
    align: "right",
  },
];

function formatBasePrice(product: Product): string {
  const numeric = Number(product.base_price);
  if (!Number.isFinite(numeric)) return "";
  return `$${numeric.toFixed(2).replace(/\.00$/, "")}`;
}

function resolveMatchedVariant(
  product: Product,
  variantId?: string,
): ProductVariant | null {
  const variants = product.variants ?? [];
  if (variants.length === 0) return null;

  const trimmed = variantId?.trim();
  if (trimmed) {
    return variants.find((v) => v.id === trimmed) ?? null;
  }

  return variants[0] ?? null;
}

function buildVariantHref(
  product: Product,
  variant: ProductVariant | null,
): string {
  const base = `/product/${encodeURIComponent(product.id)}`;
  if (!variant) return base;

  const params = new URLSearchParams({ variant: variant.id });
  if (variant.color) params.set("color", variant.color);
  if (variant.size) params.set("size", variant.size);
  return `${base}?${params.toString()}`;
}

function resolveProductImage(
  product: Product,
  variant: ProductVariant | null,
): string | undefined {
  if (variant?.color) {
    const colorMatch = product.color_images?.find(
      (c) => c.color.toLowerCase() === variant.color.toLowerCase(),
    );
    if (colorMatch?.image_url) return colorMatch.image_url;
  }
  return product.image_url || product.color_images?.[0]?.image_url || undefined;
}

interface RunnerKitSectionProps {
  imageSrc?: string;
}

export function RunnerKitSection({
  imageSrc = "./home/runners-kit.png",
}: RunnerKitSectionProps) {
  const [activeId, setActiveId] = useState<string | null>(null);
  const [productsById, setProductsById] = useState<
    Record<string, Product | null>
  >({});
  const [loadingIds, setLoadingIds] = useState<Record<string, boolean>>({});

  const productIds = useMemo(
    () =>
      Array.from(
        new Set(
          HOTSPOTS.map((s) => s.productId?.trim()).filter((id): id is string =>
            Boolean(id),
          ),
        ),
      ),
    [],
  );
  const { t } = useLanguage();

  useEffect(() => {
    if (productIds.length === 0) return;

    let cancelled = false;
    const controller = new AbortController();

    async function fetchProducts() {
      const nextLoading: Record<string, boolean> = {};
      for (const id of productIds) nextLoading[id] = true;
      setLoadingIds((prev) => ({ ...prev, ...nextLoading }));

      const entries = await Promise.all(
        productIds.map(async (id) => {
          try {
            const url = `${API_BASE}/products/${encodeURIComponent(id)}`;
            const res = await fetch(url, { signal: controller.signal });
            if (!res.ok) return [id, null] as const;
            const json = await res.json();
            const product: Product | null =
              json?.data ?? json?.product ?? json ?? null;
            if (!product || typeof product !== "object")
              return [id, null] as const;
            return [id, { ...product, id: String(product.id || id) }] as const;
          } catch {
            return [id, null] as const;
          } finally {
            if (!cancelled) {
              setLoadingIds((prev) => ({ ...prev, [id]: false }));
            }
          }
        }),
      );

      if (cancelled) return;

      setProductsById((prev) => {
        const updated = { ...prev };
        for (const [id, product] of entries) {
          updated[id] = product;
        }
        return updated;
      });
    }

    void fetchProducts();

    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [productIds]);

  return (
    <section
      aria-labelledby="kit-section-heading"
      className="mx-auto w-full min-w-[20rem] max-w-[120rem] px-3 py-2 sm:py-8 lg:py-10 sm:px-6"
    >
      <div className="overflow-hidden rounded-2xl">
        {/* Header */}
        <div className="px-2 text-center sm:px-8 sm:pt-8">
          <h2
            id="kit-section-heading"
            className="text-4xl font-black tracking-tight text-brand-black sm:text-5xl lg:text-6xl uppercase"
          >
            {t("home.GearUp")}
          </h2>
        </div>

        {/* Interactive Diagram */}
        <div className="relative mx-auto mt-3 aspect-[4/3] w-full select-none sm:mt-4 sm:aspect-[16/9]">
          <img
            src={imageSrc}
            alt="Three runners wearing road racing, hydration vest, and trail training kits"
            className="h-full w-full scale-110 object-cover object-bottom sm:scale-100 sm:object-contain"
          />

          {/* Leader lines — only visible on hover */}
          <svg
            viewBox="0 0 100 100"
            preserveAspectRatio="none"
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 hidden h-full w-full md:block"
          >
            {HOTSPOTS.map((spot) => {
              const isHighlighted = activeId === spot.id;

              return (
                <polyline
                  key={spot.id}
                  points={`${spot.dot.x},${spot.dot.y} ${spot.elbow.x},${spot.elbow.y} ${spot.lineEnd.x},${spot.lineEnd.y}`}
                  fill="none"
                  stroke="#111111"
                  strokeWidth="0.35"
                  vectorEffect="non-scaling-stroke"
                  className={`transition-opacity duration-200 ${
                    isHighlighted ? "opacity-100" : "opacity-0"
                  }`}
                />
              );
            })}
          </svg>

          {/* Pins + Product Cards */}
          <div className="hidden md:block">
            {HOTSPOTS.map((spot) => {
              const isHighlighted = activeId === spot.id;
              const id = spot.productId?.trim() || "";
              const isLoading = id
                ? Boolean(loadingIds[id]) && !(id in productsById)
                : false;
              const product = id ? (productsById[id] ?? null) : null;
              const hasVariantFilter = Boolean(spot.variantId?.trim());
              const matchedVariant = product
                ? resolveMatchedVariant(product, spot.variantId)
                : null;
              const isAvailable = Boolean(
                id &&
                product &&
                product.is_active !== false &&
                (!hasVariantFilter || matchedVariant),
              );

              const href =
                isAvailable && product
                  ? buildVariantHref(product, matchedVariant)
                  : null;
              const navState =
                isAvailable && matchedVariant
                  ? { variantId: matchedVariant.id, variant: matchedVariant }
                  : undefined;

              const displayName = isLoading
                ? "Loading..."
                : isAvailable && product
                  ? product.name
                  : spot.label;
              const displayColor =
                isAvailable && matchedVariant?.color
                  ? matchedVariant.color
                  : (product?.color_images?.[0]?.color ?? "—");
              const displaySize =
                isAvailable && matchedVariant?.size ? matchedVariant.size : "—";
              const displayPrice =
                isAvailable && product ? formatBasePrice(product) : "";
              const displayImage =
                isAvailable && product
                  ? resolveProductImage(product, matchedVariant)
                  : undefined;

              const pinClassName = `group absolute z-10 flex h-5 w-5 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border-2 shadow transition ${
                isAvailable
                  ? "border-stone-800 bg-white/95"
                  : "cursor-not-allowed border-stone-400 bg-stone-200/90"
              } ${
                isHighlighted
                  ? "scale-125 border-brand-black ring-4 ring-brand-volt/60"
                  : isAvailable
                    ? "hover:scale-110"
                    : ""
              }`;

              const cardBody = (
                <div className="flex items-center gap-2.5">
                  {displayImage && (
                    <img
                      src={displayImage}
                      alt={displayName}
                      className="h-12 w-12 lg:h-20 lg:w-20 shrink-0 rounded-lg bg-stone-100 object-cover"
                    />
                  )}
                  <div className="min-w-0 flex-1">
                    <div
                      className={`truncate text-xs font-bold ${
                        isAvailable ? "text-brand-black" : "text-stone-500"
                      }`}
                    >
                      {displayName}
                    </div>
                    {isAvailable ? (
                      <>
                        <div className="mt-0.5 truncate text-[11px] text-stone-600">
                          Color:{" "}
                          <span className="font-semibold text-stone-800">
                            {displayColor}
                          </span>
                        </div>
                        <div className="truncate text-[11px] text-stone-600">
                          Size:{" "}
                          <span className="font-semibold text-stone-800">
                            {displaySize}
                          </span>
                        </div>
                        <div className="mt-0.5 text-[11px] font-bold text-brand-black">
                          {displayPrice}
                        </div>
                      </>
                    ) : (
                      <div className="mt-0.5 text-[11px] font-semibold text-stone-400">
                        Unavailable yet
                      </div>
                    )}
                  </div>
                </div>
              );

              return (
                <div
                  key={spot.id}
                  onMouseEnter={() => setActiveId(spot.id)}
                  onMouseLeave={() => setActiveId(null)}
                >
                  {/* Hotspot Pin */}
                  {href ? (
                    <Link
                      to={href}
                      state={navState}
                      onFocus={() => setActiveId(spot.id)}
                      onBlur={() => setActiveId(null)}
                      aria-label={`${spot.label} — ${displayName}`}
                      style={{ left: `${spot.dot.x}%`, top: `${spot.dot.y}%` }}
                      className={pinClassName}
                    >
                      <span className="h-2 w-2 rounded-full bg-stone-800 group-hover:bg-brand-black" />
                    </Link>
                  ) : (
                    <button
                      type="button"
                      disabled
                      onFocus={() => setActiveId(spot.id)}
                      onBlur={() => setActiveId(null)}
                      aria-label={`${spot.label} — Unavailable yet`}
                      style={{ left: `${spot.dot.x}%`, top: `${spot.dot.y}%` }}
                      className={pinClassName}
                    >
                      <span className="h-2 w-2 rounded-full bg-stone-400" />
                    </button>
                  )}

                  {/* Product Card — visible on hotspot hover */}
                  {href ? (
                    <Link
                      to={href}
                      state={navState}
                      onFocus={() => setActiveId(spot.id)}
                      onBlur={() => setActiveId(null)}
                      style={{
                        left: `${spot.card.x}%`,
                        top: `${spot.card.y}%`,
                      }}
                      className={`absolute z-20 w-60 -translate-y-1/2 overflow-hidden rounded-xl border border-stone-200 bg-white/95 p-2.5 text-left shadow-xl backdrop-blur transition-all duration-200 hover:border-brand-black ${
                        spot.align === "left" ? "-translate-x-full" : ""
                      } ${
                        isHighlighted
                          ? "pointer-events-auto scale-100 opacity-100"
                          : "pointer-events-none scale-95 opacity-0"
                      }`}
                    >
                      {cardBody}
                    </Link>
                  ) : (
                    <div
                      style={{
                        left: `${spot.card.x}%`,
                        top: `${spot.card.y}%`,
                      }}
                      className={`absolute z-20 w-60 -translate-y-1/2 overflow-hidden rounded-xl border border-stone-200 bg-white/95 p-2.5 text-left shadow-xl backdrop-blur transition-all duration-200 ${
                        spot.align === "left" ? "-translate-x-full" : ""
                      } ${
                        isHighlighted
                          ? "pointer-events-auto scale-100 opacity-100"
                          : "pointer-events-none scale-95 opacity-0"
                      }`}
                    >
                      {cardBody}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        {/* Mobile Product Cards */}
        <div className="flex snap-x snap-mandatory gap-2 overflow-x-auto border-t border-stone-200/80 bg-white/80 p-3 pb-4 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden md:hidden">
          {HOTSPOTS.map((spot) => {
            const id = spot.productId?.trim() || "";
            const product = id ? (productsById[id] ?? null) : null;
            const hasVariantFilter = Boolean(spot.variantId?.trim());
            const matchedVariant = product
              ? resolveMatchedVariant(product, spot.variantId)
              : null;
            const isAvailable = Boolean(
              id &&
              product &&
              product.is_active !== false &&
              (!hasVariantFilter || matchedVariant),
            );

            if (!isAvailable || !product) {
              return (
                <div
                  key={spot.id}
                  className="flex w-[46vw] min-w-[148px] max-w-[200px] shrink-0 snap-start items-center gap-2 rounded-xl border border-stone-200 bg-stone-100/80 p-2 text-left"
                >
                  <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-stone-200/70 text-[9px] font-bold uppercase text-stone-400">
                    N/A
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-[11px] font-bold text-stone-500">
                      {spot.label}
                    </div>
                    <div className="mt-0.5 truncate text-[10px] font-semibold text-stone-400">
                      Unavailable yet
                    </div>
                  </div>
                </div>
              );
            }

            const mobileHref = buildVariantHref(product, matchedVariant);
            const mobileState = matchedVariant
              ? { variantId: matchedVariant.id, variant: matchedVariant }
              : undefined;
            const displayImage = resolveProductImage(product, matchedVariant);
            const displayPrice = formatBasePrice(product);
            const accessoryLine = [matchedVariant?.color, matchedVariant?.size]
              .filter(Boolean)
              .join(" · ");

            return (
              <Link
                key={spot.id}
                to={mobileHref}
                state={mobileState}
                className="flex w-[46vw] min-w-[148px] max-w-[200px] shrink-0 snap-start items-center gap-2 rounded-xl border border-stone-200 bg-white p-2 text-left shadow-sm transition hover:border-brand-black"
              >
                {displayImage ? (
                  <img
                    src={displayImage}
                    alt={product.name}
                    className="h-11 w-11 shrink-0 rounded-lg bg-stone-100 object-cover"
                  />
                ) : (
                  <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-stone-100 text-[9px] font-bold uppercase text-stone-400">
                    {spot.label.slice(0, 2)}
                  </div>
                )}
                <div className="min-w-0 flex-1">
                  <div className="truncate text-[11px] font-bold text-brand-black">
                    {product.name}
                  </div>
                  {accessoryLine ? (
                    <div className="mt-0.5 truncate text-[10px] text-stone-500">
                      {accessoryLine}
                    </div>
                  ) : null}
                  {displayPrice ? (
                    <div className="mt-0.5 text-[11px] font-black text-brand-black">
                      {displayPrice}
                    </div>
                  ) : null}
                </div>
              </Link>
            );
          })}
        </div>
      </div>
    </section>
  );
}