import React, { useEffect } from "react";
import { Link } from "react-router-dom";
import { X, Plus, Minus, Trash2, ShoppingBag } from "lucide-react";
import { useCartStore } from "../store/cartStore";
import { useLanguage } from "../context/LanguageContext";
import { useCartLocalizedNames } from "../hooks/useCartLocalizedNames";

export const CartDrawer: React.FC = () => {
  const { items, isOpen, closeCart, updateQuantity, removeItem, getSubtotal } =
    useCartStore();
  const { t } = useLanguage();
  const { getCartItemName } = useCartLocalizedNames(items);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") closeCart();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, closeCart]);

  if (!isOpen) return null;

  const subtotal = getSubtotal();

  return (
    <div
      data-cart-drawer=""
      className="fixed inset-0 z-50 flex justify-end bg-black/50 backdrop-blur-[2px]"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) closeCart();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={t("cart.header")}
        className="flex h-full w-full max-w-md flex-col bg-white shadow-2xl"
      >
        <div className="flex items-center justify-between border-b border-stone-200 px-5 py-4">
          <div className="flex items-center gap-2">
            <ShoppingBag className="h-5 w-5 text-brand-black" />
            <h2 className="text-base font-bold text-brand-black">
              {t("cart.header")}
            </h2>
            <span className="flex h-5 min-w-[20px] items-center justify-center rounded-full bg-stone-100 px-1.5 text-[11px] font-extrabold text-stone-700">
              {items.reduce((sum, item) => sum + item.quantity, 0)}
            </span>
          </div>
          <button
            type="button"
            onClick={closeCart}
            aria-label={t("cart.closeCart")}
            className="rounded-lg p-1.5 text-stone-500 hover:bg-stone-100 hover:text-brand-black"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto px-5 py-4">
          {items.length === 0 ? (
            <div className="flex h-64 flex-col items-center justify-center px-4 text-center">
              <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-stone-100">
                <ShoppingBag className="h-6 w-6 text-stone-400" />
              </span>
              <p className="mt-4 max-w-xs text-sm font-medium leading-relaxed text-stone-500">
                {t("cart.empty")}
              </p>
              <Link
                to="/catalog"
                onClick={closeCart}
                className="mt-5 rounded-xl bg-brand-black px-4 py-2.5 text-sm font-bold text-brand-volt transition hover:bg-brand-slate"
              >
                {t("cart.explore")}
              </Link>
            </div>
          ) : (
            items.map((item) => {
              const displayName = getCartItemName(item);
              return (
              <div
                key={item.variantId}
                className="flex gap-3.5 rounded-xl border border-stone-200 p-3"
              >
                <img
                  src={item.image || "https://placehold.co/120x120?text=Gear"}
                  alt={displayName}
                  className="h-20 w-20 rounded-lg bg-stone-100 object-cover"
                />
                <div className="flex flex-1 flex-col justify-between">
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <h3 className="text-sm font-bold text-brand-black line-clamp-1">
                        {displayName}
                      </h3>
                      <button
                        type="button"
                        onClick={() => removeItem(item.variantId)}
                        className="text-stone-400 hover:text-red-600"
                        title={t("cart.remove")}
                        aria-label={t("cart.remove")}
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                    <p className="mt-0.5 text-xs text-stone-500">
                      {t("cart.size")}:{" "}
                      <span className="font-semibold text-stone-700">
                        {item.size}
                      </span>{" "}
                      · {t("cart.color")}:{" "}
                      <span className="font-semibold text-stone-700">
                        {item.color}
                      </span>
                    </p>
                  </div>

                  <div className="mt-2 flex items-center justify-between">
                    <div className="inline-flex items-center rounded-lg border border-stone-200">
                      <button
                        type="button"
                        onClick={() =>
                          updateQuantity(item.variantId, item.quantity - 1)
                        }
                        aria-label={t("cart.decrease")}
                        className="p-1.5 text-stone-600 hover:bg-stone-100"
                      >
                        <Minus className="h-3.5 w-3.5" />
                      </button>
                      <span className="px-2.5 text-xs font-bold">
                        {item.quantity}
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          updateQuantity(item.variantId, item.quantity + 1)
                        }
                        disabled={item.quantity >= item.maxStock}
                        aria-label={t("cart.increase")}
                        className="p-1.5 text-stone-600 hover:bg-stone-100 disabled:opacity-40"
                      >
                        <Plus className="h-3.5 w-3.5" />
                      </button>
                    </div>
                    <span className="text-sm font-bold text-brand-black">
                      ${(item.price * item.quantity).toFixed(2)}
                    </span>
                  </div>
                </div>
              </div>
              );
            })
          )}
        </div>

        {items.length > 0 && (
          <div className="border-t border-stone-200 bg-stone-50 p-5">
            <div className="flex items-center justify-between text-sm">
              <span className="text-stone-600">{t("cart.subtotal")}</span>
              <span className="text-base font-extrabold text-brand-black">
                ${subtotal.toFixed(2)}
              </span>
            </div>
            <Link
              to="/cart"
              onClick={closeCart}
              className="mt-4 block w-full rounded-xl bg-brand-black py-3 text-center text-sm font-bold text-white transition hover:bg-brand-slate"
            >
              {t("cart.viewCart")}
            </Link>
          </div>
        )}
      </div>
    </div>
  );
};
