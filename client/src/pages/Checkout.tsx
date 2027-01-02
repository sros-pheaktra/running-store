import React, { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { ShieldCheck, Smartphone } from "lucide-react";
import { api } from "../services/api";
import { useCartStore } from "../store/cartStore";
import { useLanguage } from "../context/LanguageContext";
import { useAuth } from "../context/AuthContext";
import { useCartLocalizedNames } from "../hooks/useCartLocalizedNames";
import { LocationPicker } from "../components/LocationPicker";
import { KhqrPaymentModal } from "../components/KhqrPaymentModal";
import { PendingPaymentBanner } from "../components/PendingPaymentBanner";
import { usePendingPayment } from "../hooks/usePendingPayment";
import { useShippingSettings } from "../hooks/useShippingSettings";
import {
  checkoutResponseToKhqrSession,
  getStoredGuestPendingTranId,
} from "../lib/pendingPayment";
import {
  KhqrPaymentSession,
  PaymentProofResult,
  PaymentVerificationResult,
  SelectedLocation,
} from "../types";
import {
  getUserReceiptEmail,
  getUserSafeAuthEmail,
  normalizeRealEmail,
} from "../lib/identity";

const KHQR_TTL_MS = 15 * 60 * 1000; // fallback if the server omits expiresAt

function generateIdempotencyKey(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `ck-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`;
}

export const Checkout: React.FC = () => {
  const navigate = useNavigate();
  const { items, getSubtotal, clearCart } = useCartStore();
  const { t } = useLanguage();
  const { user } = useAuth();
  const pendingPayment = usePendingPayment();
  const { getCartItemName } = useCartLocalizedNames(items);

  const [customerName, setCustomerName] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [customerEmail, setCustomerEmail] = useState("");
  const [shippingAddress, setShippingAddress] = useState("");
  const [location, setLocation] = useState<SelectedLocation>({
    address: "",
    lat: null,
    lng: null,
    mapUrl: null,
  });

  useEffect(() => {
    if (!user) return;
    const metadata = user.user_metadata || {};
    const profileName = String(metadata.full_name || "").trim();
    const profilePhone = String(metadata.phone || "").trim();
    const profileEmail =
      getUserReceiptEmail(user) || getUserSafeAuthEmail(user);
    const rawAddresses = Array.isArray(metadata.addresses)
      ? metadata.addresses
      : [];
    const defaultAddress = (rawAddresses.find(
      (entry: any) => entry && entry.is_default,
    ) || rawAddresses[0]) as Record<string, unknown> | undefined;

    if (profileName) setCustomerName((prev) => prev || profileName);
    if (profilePhone) setCustomerPhone((prev) => prev || profilePhone);
    if (profileEmail) setCustomerEmail((prev) => prev || profileEmail);

    if (defaultAddress) {
      const recipient = String(defaultAddress.recipient_name || "").trim();
      const phone = String(defaultAddress.phone || "").trim();
      const line = String(defaultAddress.address || "").trim();
      const city = String(defaultAddress.city || "").trim();
      const notes = String(defaultAddress.notes || "").trim();
      const fullAddress = [line, city, notes].filter(Boolean).join(", ");
      if (recipient) setCustomerName((prev) => prev || recipient);
      if (phone) setCustomerPhone((prev) => prev || phone);
      if (fullAddress) setShippingAddress((prev) => prev || fullAddress);
    }
  }, [user]);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [qrSession, setQrSession] = useState<KhqrPaymentSession | null>(null);
  const idempotencyKeyRef = useRef<string>(generateIdempotencyKey());
  const lastCartKeyRef = useRef<string>("");

  const cartFingerprint = `${items
    .map((i) => `${i.variantId}:${i.quantity}`)
    .sort()
    .join(",")}|${shippingAddress.trim()}`;

  useEffect(() => {
    if (lastCartKeyRef.current && lastCartKeyRef.current !== cartFingerprint) {
      idempotencyKeyRef.current = generateIdempotencyKey();
    }
    lastCartKeyRef.current = cartFingerprint;
  }, [cartFingerprint]);

  const subtotal = getSubtotal();
  const { shippingFee } = useShippingSettings(subtotal);
  const total = subtotal + shippingFee;

  // Logged-in customers track orders inside their profile; guests keep the
  // lightweight public order-status page.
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
    idempotencyKeyRef.current = generateIdempotencyKey();
    setQrSession(null);
    navigate("/cart");
  };

  const handleLocationChange = (next: SelectedLocation) => {
    setLocation(next);
    // If the map gave us a readable address and the user hasn't typed one, fill it in.
    if (next.address && !shippingAddress.trim()) {
      setShippingAddress(next.address);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (items.length === 0) {
      setError(t("checkout.emptyCart"));
      return;
    }
    if (!shippingAddress.trim()) {
      setError(t("checkout.locationRequired"));
      return;
    }
    const trimmedEmail = customerEmail.trim();
    if (trimmedEmail && !normalizeRealEmail(trimmedEmail)) {
      setError(t("checkout.invalidEmail"));
      return;
    }

    setSubmitting(true);
    setError(null);

    try {
      const result = await api.createCheckout({
        customer_name: customerName.trim(),
        customer_phone: customerPhone.trim(),
        customer_email: normalizeRealEmail(trimmedEmail),
        shipping_address: shippingAddress.trim(),
        shipping_lat: location.lat,
        shipping_lng: location.lng,
        map_url: location.mapUrl,
        payment_option: "bakong_khqr",
        pending_tran_id: getStoredGuestPendingTranId(),
        idempotency_key: idempotencyKeyRef.current,
        items: items.map((i) => ({
          variant_id: i.variantId,
          quantity: i.quantity,
        })),
      });

      const session = checkoutResponseToKhqrSession(result, {
        amount: total,
        expiresAtMs: Date.now() + KHQR_TTL_MS,
      });
      if (!session) {
        console.error("Unexpected checkout response:", result);
        throw new Error(t("checkout.qrMissing"));
      }

      setQrSession(session);
      pendingPayment.setPendingSession(session);
    } catch (err: any) {
      const msg = err?.message || t("checkout.initError");
      if (/expired|cancelled/i.test(msg)) {
        idempotencyKeyRef.current = generateIdempotencyKey();
      }
      setError(msg);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="w-full px-4 py-10 sm:px-6 lg:px-8">
      <h1 className="text-3xl font-black tracking-tight text-brand-black">
        {t("checkout.title")}
      </h1>

      <PendingPaymentBanner
        session={pendingPayment.pending}
        remainingSeconds={pendingPayment.remainingSeconds}
        onResume={handleResumePending}
        onCancel={handleCancelPending}
      />

      <form
        onSubmit={handleSubmit}
        className="mt-8 grid grid-cols-1 gap-8 lg:grid-cols-3"
      >
        <div className="space-y-6 lg:col-span-2">
          <div className="rounded-2xl border border-stone-200 bg-white p-6">
            <h2 className="text-base font-bold text-brand-black">
              {t("checkout.deliveryDetails")}
            </h2>

            <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label
                  className="block text-xs font-bold text-stone-700"
                  htmlFor="customer-name"
                >
                  {t("checkout.fullName")}
                </label>
                <input
                  id="customer-name"
                  type="text"
                  required
                  autoComplete="name"
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  placeholder={t("checkout.namePlaceholder")}
                  className="mt-1 w-full rounded-xl border border-stone-300 px-3.5 py-2.5 text-sm focus:border-brand-black focus:outline-none"
                />
              </div>
              <div>
                <label
                  className="block text-xs font-bold text-stone-700"
                  htmlFor="customer-phone"
                >
                  {t("checkout.phone")}
                </label>
                <input
                  id="customer-phone"
                  type="tel"
                  required
                  autoComplete="tel"
                  value={customerPhone}
                  onChange={(e) => setCustomerPhone(e.target.value)}
                  placeholder={t("checkout.phonePlaceholder")}
                  className="mt-1 w-full rounded-xl border border-stone-300 px-3.5 py-2.5 text-sm focus:border-brand-black focus:outline-none"
                />
              </div>
            </div>

            <div className="mt-5">
              <label
                className="block text-xs font-bold text-stone-700"
                htmlFor="customer-email"
              >
                {t("checkout.emailOptional")}
              </label>
              <input
                id="customer-email"
                type="email"
                autoComplete="email"
                inputMode="email"
                value={customerEmail}
                onChange={(e) => setCustomerEmail(e.target.value)}
                placeholder={t("checkout.emailPlaceholder")}
                className="mt-1 w-full rounded-xl border border-stone-300 px-3.5 py-2.5 text-sm focus:border-brand-black focus:outline-none"
              />
              <p className="mt-1.5 text-[11px] text-stone-500">
                {t("checkout.emailHint")}
              </p>
            </div>

            <div className="mt-5">
              <label
                className="block text-xs font-bold text-stone-700"
                htmlFor="shipping-address"
              >
                {t("checkout.shippingAddress")}
              </label>
              <textarea
                id="shipping-address"
                required
                rows={3}
                autoComplete="street-address"
                value={shippingAddress}
                onChange={(e) => setShippingAddress(e.target.value)}
                placeholder={t("checkout.addressPlaceholder")}
                className="mt-1 w-full rounded-xl border border-stone-300 px-3.5 py-2.5 text-sm focus:border-brand-black focus:outline-none"
              />
              <p className="mt-1.5 text-[11px] text-stone-500">
                {t("checkout.addressHint")}
              </p>
            </div>

            <div className="mt-5">
              <LocationPicker
                value={location}
                onChange={handleLocationChange}
                label={t("checkout.mapLocation")}
                hint={t("checkout.mapHint")}
                openMapLabel={t("checkout.openInMaps")}
                useMyLocationLabel={t("checkout.useMyLocation")}
                locatingLabel={t("checkout.locating")}
                mapUnavailableLabel={t("checkout.mapUnavailable")}
              />
            </div>
          </div>

          <div className="rounded-2xl border border-stone-200 bg-white p-6">
            <h2 className="text-base font-bold text-brand-black">
              {t("checkout.paymentMethod")}
            </h2>
            <div className="mt-3 rounded-xl border border-brand-black bg-stone-900 p-4 text-white">
              <div className="flex items-center gap-2 text-xs font-extrabold">
                <Smartphone className="h-4 w-4 text-brand-volt" />
                <span>Bakong KHQR</span>
              </div>
              <p className="mt-1.5 text-xs font-normal leading-relaxed text-stone-300">
                {t("checkout.bakongKhqrDesc")}
              </p>
            </div>
          </div>
        </div>

        {/* Order Summary */}
        <div className="h-fit rounded-2xl border border-stone-200 bg-white p-6 lg:sticky lg:top-24">
          <h2 className="text-base font-bold text-brand-black">
            {t("checkout.orderSummary")}
          </h2>
          <div className="mt-4 space-y-2.5 text-sm">
            {items.map((item) => (
              <div
                key={item.variantId}
                className="flex justify-between gap-3 text-xs"
              >
                <span className="text-stone-700">
                  {item.quantity}x {getCartItemName(item)} ({item.size})
                </span>
                <span className="shrink-0 font-bold">
                  ${(item.price * item.quantity).toFixed(2)}
                </span>
              </div>
            ))}
            <div className="flex justify-between border-t border-stone-200 pt-2.5">
              <span className="text-stone-600">{t("checkout.subtotal")}</span>
              <span className="font-semibold">${subtotal.toFixed(2)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-stone-600">
                {t("checkout.deliveryFee")}
              </span>
              <span className="font-semibold">${shippingFee.toFixed(2)}</span>
            </div>
            <div className="flex justify-between border-t border-stone-200 pt-2.5 text-base font-black">
              <span>{t("checkout.total")}</span>
              <span>${total.toFixed(2)}</span>
            </div>
          </div>

          {error && (
            <div
              role="alert"
              className="mt-4 rounded-xl bg-red-50 p-3 text-xs font-medium leading-relaxed text-red-700"
            >
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={submitting || items.length === 0}
            className="mt-6 w-full rounded-xl bg-brand-black py-3.5 text-sm font-extrabold text-brand-volt transition hover:bg-brand-slate disabled:opacity-50"
          >
            {submitting
              ? t("checkout.generatingQr")
              : t("checkout.payButton", { total: total.toFixed(2) })}
          </button>

          <div className="mt-3 flex items-center justify-center gap-1.5 text-[11px] font-medium text-stone-500">
            <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" />
            {t("footer.securePay")}
          </div>
        </div>
      </form>

      {/* Bakong KHQR Payment Modal — manual proof review flow */}
      <KhqrPaymentModal
        session={qrSession}
        onClose={handleCloseQr}
        onPaymentConfirmed={handlePaymentConfirmed}
        onProofSubmitted={handleProofSubmitted}
      />
    </div>
  );
};
