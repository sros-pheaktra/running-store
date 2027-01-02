import React, { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  ArrowLeft,
  Minus,
  Pencil,
  Plus,
  ShieldCheck,
  ShoppingBag,
  Trash2,
  X,
} from "lucide-react";
import { useCartStore } from "../store/cartStore";
import { useLanguage } from "../context/LanguageContext";
import { useAuth } from "../context/AuthContext";
import { useCartLocalizedNames } from "../hooks/useCartLocalizedNames";
import { useShippingSettings } from "../hooks/useShippingSettings";
import { usePendingPayment } from "../hooks/usePendingPayment";
import { PendingPaymentBanner } from "../components/PendingPaymentBanner";
import { KhqrPaymentModal } from "../components/KhqrPaymentModal";
import {
  KhqrPaymentSession,
  PaymentProofResult,
  PaymentVerificationResult,
} from "../types";

export const Cart: React.FC = () => {
  const navigate = useNavigate();
  const { user } = useAuth();
  const {
    items,
    updateQuantity,
    removeItem,
    clearCart,
    getSubtotal,
    getTotalItems,
  } = useCartStore();
  const { t } = useLanguage();
  const { getCartItemName } = useCartLocalizedNames(items);
  const pendingPayment = usePendingPayment();
  const [showClearModal, setShowClearModal] = useState(false);
  const [qrSession, setQrSession] = useState<KhqrPaymentSession | null>(null);

  const subtotal = getSubtotal();
  const totalItems = getTotalItems();
  const { shippingFee, isFreeShipping, amountToFreeShipping } =
    useShippingSettings(subtotal);
  const estimatedTotal = subtotal + shippingFee;

  const orderStatusPath = (tranId: string) =>
    user
      ? `/account?order=${encodeURIComponent(tranId)}`
      : `/order-confirmation/${encodeURIComponent(tranId)}`;

  const handlePaymentConfirmed = (
    tranId: string,
    _result: PaymentVerificationResult,
  ) => {
    clearCart();
    pendingPayment.clearPendingLocal();
    setQrSession(null);
    navigate(orderStatusPath(tranId), { replace: true });
  };

  const handleProofSubmitted = (
    result: PaymentProofResult,
    session: KhqrPaymentSession,
  ) => {
    const targetTranId = result.tran_id || session.tranId;
    clearCart();
    pendingPayment.clearPendingLocal();
    setQrSession(null);
    navigate(orderStatusPath(targetTranId), { replace: true });
  };

  const handleCloseQr = () => {
    setQrSession(null);
  };

  const handleResumePending = () => {
    if (pendingPayment.pending) {
      setQrSession(pendingPayment.pending);
    }
  };

  const handleCancelPending = async () => {
    await pendingPayment.cancelPending();
    setQrSession(null);
  };

  const handleConfirmClearCart = () => {
    clearCart();
    setShowClearModal(false);
  };

  const banner = (
    <PendingPaymentBanner
      session={pendingPayment.pending}
      remainingSeconds={pendingPayment.remainingSeconds}
      onResume={handleResumePending}
      onCancel={handleCancelPending}
    />
  );

  const paymentModal = (
    <KhqrPaymentModal
      session={qrSession}
      onClose={handleCloseQr}
      onPaymentConfirmed={handlePaymentConfirmed}
      onProofSubmitted={handleProofSubmitted}
    />
  );

  if (items.length === 0) {
    return (
      <div className="w-full px-4 py-16 sm:px-6 lg:px-8">
        <div className="mx-auto max-w-lg">
          {banner}
          <div className="rounded-2xl border border-dashed border-stone-300 bg-white p-10 text-center">
            <span className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-stone-100">
              <ShoppingBag className="h-7 w-7 text-stone-400" />
            </span>
            <h1 className="mt-5 text-2xl font-black tracking-tight text-brand-black">
              {t("cart.header")}
            </h1>
            <p className="mt-2 text-sm leading-relaxed text-stone-500">
              {t("cart.empty")}
            </p>
            <Link
              to="/catalog"
              className="mt-6 inline-block rounded-xl bg-brand-black px-5 py-3 text-sm font-extrabold text-brand-volt transition hover:bg-brand-slate"
            >
              {t("cart.explore")}
            </Link>
          </div>
        </div>
        {paymentModal}
      </div>
    );
  }

  return (
    <div className="w-full px-4 py-10 sm:px-6 lg:px-8">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-black tracking-tight text-brand-black">
            {t("cart.header")} ({t("cart.itemCount", { count: totalItems })})
          </h1>
        </div>
        <button
          type="button"
          onClick={() => setShowClearModal(true)}
          className="inline-flex items-center gap-1.5 rounded-xl border border-stone-200 bg-white px-3.5 py-2 text-xs font-bold text-stone-600 transition hover:border-red-200 hover:bg-red-50 hover:text-red-600"
        >
          <Trash2 className="h-3.5 w-3.5" />
          {t("cart.clearCart")}
        </button>
      </div>

      <div className="mt-6">{banner}</div>

      <div className="mt-8 grid grid-cols-1 gap-8 lg:grid-cols-3">
        <div className="lg:col-span-2">
          <div className="overflow-x-auto rounded-2xl border border-stone-200 bg-white">
            <table className="min-w-full border-collapse text-left">
              <thead>
                <tr className="border-b border-stone-200 bg-stone-50 text-[11px] font-extrabold uppercase tracking-[0.14em] text-stone-500">
                  <th scope="col" className="px-5 py-3.5 sm:px-6">
                    {t("cart.product")}
                  </th>
                  <th scope="col" className="px-4 py-3.5 whitespace-nowrap">
                    {t("cart.price")}
                  </th>
                  <th scope="col" className="px-4 py-3.5">
                    {t("cart.quantity")}
                  </th>
                  <th
                    scope="col"
                    className="px-5 py-3.5 text-right whitespace-nowrap"
                  >
                    {t("cart.total")}
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-200">
                {items.map((item) => {
                  const atMaxStock = item.quantity >= item.maxStock;
                  const displayName = getCartItemName(item);
                  return (
                    <tr key={item.variantId} className="align-top">
                      <td className="px-5 py-6 sm:px-6 sm:py-7">
                        <div className="flex min-w-[260px] items-start gap-5">
                          <Link
                            to={`/product/${item.productId}`}
                            className="h-28 w-28 shrink-0 overflow-hidden rounded-2xl bg-stone-100 sm:h-36 sm:w-36"
                          >
                            <img
                              src={
                                item.image ||
                                "https://placehold.co/240x240?text=Gear"
                              }
                              alt={displayName}
                              className="h-full w-full object-cover transition duration-300 hover:scale-105"
                            />
                          </Link>
                          <div className="min-w-0">
                            <Link
                              to={`/product/${item.productId}`}
                              className="line-clamp-2 text-base font-black text-brand-black transition hover:text-brand-orange sm:text-lg"
                            >
                              {displayName}
                            </Link>
                            <div className="mt-2 flex flex-col gap-0.5 text-xs text-stone-500 sm:text-sm">
                              <span>
                                {t("cart.size")}:{" "}
                                <span className="font-semibold text-stone-800">
                                  {item.size}
                                </span>
                              </span>
                              <span>
                                {t("cart.color")}:{" "}
                                <span className="font-semibold text-stone-800">
                                  {item.color}
                                </span>
                              </span>
                              {item.sku && (
                                <span className="font-mono text-xs text-stone-400">
                                  {item.sku}
                                </span>
                              )}
                            </div>
                          </div>
                        </div>
                      </td>

                      <td className="px-4 py-6 text-sm font-semibold text-stone-700 whitespace-nowrap sm:py-7 sm:text-base">
                        ${item.price.toFixed(2)}
                      </td>

                      <td className="px-4 py-6 sm:py-7">
                        <div className="flex flex-col items-start gap-1.5">
                          <div className="inline-flex items-center rounded-xl border border-stone-200 bg-stone-50">
                            <button
                              type="button"
                              onClick={() =>
                                updateQuantity(
                                  item.variantId,
                                  item.quantity - 1
                                )
                              }
                              aria-label={t("cart.decrease")}
                              className="p-2 text-stone-600 transition hover:bg-stone-200/70"
                            >
                              <Minus className="h-3.5 w-3.5" />
                            </button>
                            <span className="min-w-[2.25rem] text-center text-xs font-black text-brand-black">
                              {item.quantity}
                            </span>
                            <button
                              type="button"
                              onClick={() =>
                                updateQuantity(
                                  item.variantId,
                                  item.quantity + 1
                                )
                              }
                              disabled={atMaxStock}
                              aria-label={t("cart.increase")}
                              className="p-2 text-stone-600 transition hover:bg-stone-200/70 disabled:opacity-40"
                            >
                              <Plus className="h-3.5 w-3.5" />
                            </button>
                          </div>
                          {atMaxStock && (
                            <span className="text-[11px] font-semibold text-amber-700">
                              {t("cart.maxStockReached", {
                                count: item.maxStock,
                              })}
                            </span>
                          )}
                        </div>
                      </td>

                      <td className="relative px-5 py-6 text-right whitespace-nowrap sm:px-6 sm:py-7">
                        <span className="text-sm font-black text-brand-black sm:text-base">
                          ${(item.price * item.quantity).toFixed(2)}
                        </span>

                        <div className="absolute bottom-6 right-5 flex items-center gap-4 text-xs font-bold sm:bottom-7 sm:right-6">
                          <Link
                            to={`/product/${item.productId}`}
                            className="inline-flex items-center gap-1 text-stone-600 transition hover:text-brand-black"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                            {t("cart.edit")}
                          </Link>
                          <button
                            type="button"
                            onClick={() => removeItem(item.variantId)}
                            className="inline-flex items-center gap-1 text-stone-500 transition hover:text-red-600"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                            {t("cart.remove")}
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div className="pt-4">
            <Link
              to="/catalog"
              className="inline-flex items-center gap-1.5 text-xs font-bold text-stone-600 transition hover:text-brand-black"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              {t("cart.continueShopping")}
            </Link>
          </div>
        </div>

        {/* Sticky Order Summary */}
        <div className="h-fit rounded-2xl border border-stone-200 bg-white p-6 lg:sticky lg:top-24">
          <h2 className="text-base font-bold text-brand-black">
            {t("cart.orderSummary")}
          </h2>
          <div className="mt-4 space-y-3 text-sm">
            <div className="flex justify-between gap-3">
              <span className="text-stone-600">{t("cart.subtotal")}</span>
              <span className="font-semibold">${subtotal.toFixed(2)}</span>
            </div>
            <div className="flex justify-between gap-3">
              <span className="text-stone-600">{t("cart.shipping")}</span>
              <span className="shrink-0 font-semibold">
                {isFreeShipping ? t("cart.free") : `$${shippingFee.toFixed(2)}`}
              </span>
            </div>
            {amountToFreeShipping !== null && (
              <p className="rounded-lg bg-stone-50 px-2.5 py-1.5 text-[11px] font-medium text-stone-600">
                {t("cart.freeShippingPrompt", {
                  amount: amountToFreeShipping.toFixed(2),
                })}
              </p>
            )}
            <div className="flex justify-between border-t border-stone-200 pt-3 text-base font-black">
              <span>{t("cart.estimatedTotal")}</span>
              <span>${estimatedTotal.toFixed(2)}</span>
            </div>
          </div>

          <Link
            to="/checkout"
            className="mt-6 block w-full rounded-xl bg-brand-black py-3.5 text-center text-sm font-extrabold text-brand-volt transition hover:bg-brand-slate"
          >
            {t("cart.checkout")}
          </Link>

          <div className="mt-3 flex items-center justify-center gap-1.5 text-[11px] font-medium text-stone-500">
            <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" />
            {t("footer.securePay")}
          </div>
        </div>
      </div>

      {/* Clear Bag Confirmation Modal */}
      {showClearModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-labelledby="clear-cart-title"
          onClick={() => setShowClearModal(false)}
        >
          <div
            className="relative w-full max-w-sm rounded-2xl bg-white p-6 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setShowClearModal(false)}
              aria-label={t("cart.close")}
              className="absolute right-4 top-4 rounded-lg p-1 text-stone-400 transition hover:bg-stone-100 hover:text-stone-600"
            >
              <X className="h-4 w-4" />
            </button>

            <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-red-50 text-red-600">
              <Trash2 className="h-5 w-5" />
            </div>

            <h2
              id="clear-cart-title"
              className="mt-4 text-lg font-black tracking-tight text-brand-black"
            >
              {t("cart.clearCart")}
            </h2>
            <p className="mt-1.5 text-sm leading-relaxed text-stone-600">
              {t("cart.clearConfirm")}
            </p>

            <div className="mt-6 flex items-center gap-3">
              <button
                type="button"
                onClick={() => setShowClearModal(false)}
                className="flex-1 rounded-xl border border-stone-200 bg-white px-4 py-2.5 text-sm font-bold text-stone-700 transition hover:bg-stone-50"
              >
                {t("cart.cancel")}
              </button>
              <button
                type="button"
                onClick={handleConfirmClearCart}
                className="flex-1 rounded-xl bg-red-600 px-4 py-2.5 text-sm font-bold text-white transition hover:bg-red-700"
              >
                {t("cart.clearCart")}
              </button>
            </div>
          </div>
        </div>
      )}

      {paymentModal}
    </div>
  );
};
