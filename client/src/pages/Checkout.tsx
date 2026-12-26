import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ShieldCheck, Smartphone, X } from 'lucide-react';
import { api } from '../services/api';
import { useCartStore } from '../store/cartStore';
import { useLanguage } from '../context/LanguageContext';
import { useAuth } from '../context/AuthContext';
import { LocationPicker } from '../components/LocationPicker';
import { SelectedLocation } from '../types';

interface KhqrPaymentSession {
  tranId: string;
  amount: number;
  qrImage: string;
  qrString?: string;
  bakongDeeplink?: string;
}

function normalizeQrImageSrc(rawQrImage: string): string {
  if (!rawQrImage) return '';
  if (/^(data:image\/|https?:\/\/)/i.test(rawQrImage)) return rawQrImage;
  return `data:image/png;base64,${rawQrImage}`;
}

const FLAT_SHIPPING_FEE = 2.0;

export const Checkout: React.FC = () => {
  const navigate = useNavigate();
  const { items, getSubtotal, clearCart } = useCartStore();
  const { t } = useLanguage();
  const { user } = useAuth();

  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [shippingAddress, setShippingAddress] = useState('');
  const [location, setLocation] = useState<SelectedLocation>({
    address: '',
    lat: null,
    lng: null,
    mapUrl: null,
  });

  useEffect(() => {
    if (!user) return;
    const profileName = String(user.user_metadata?.full_name || '').trim();
    const profilePhone = String(user.user_metadata?.phone || '').trim();
    if (profileName) setCustomerName((prev) => prev || profileName);
    if (profilePhone) setCustomerPhone((prev) => prev || profilePhone);
  }, [user]);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [qrSession, setQrSession] = useState<KhqrPaymentSession | null>(null);

  const subtotal = getSubtotal();
  const shippingFee = FLAT_SHIPPING_FEE;
  const total = subtotal + shippingFee;

  useEffect(() => {
    if (!qrSession) return;

    let cancelled = false;
    const pollIntervalMs = 3000;
    const maxAttempts = 100; // ~5 minutes
    let attempts = 0;

    const checkOrderStatus = async () => {
      if (cancelled) return;
      attempts += 1;

      try {
        const verification = await api.verifyPayment(qrSession.tranId);
        if (cancelled) return;

        const status = String(verification.payment_status || '').toUpperCase();

        if (status === 'PAID') {
          clearCart();
          navigate(`/order-confirmation/${qrSession.tranId}`, { replace: true });
          return;
        }

        if (status === 'FAILED') {
          setError(t('checkout.paymentFailed', { status }));
          setQrSession(null);
          return;
        }
      } catch {
        // Ignore transient network errors while polling
      }

      if (attempts >= maxAttempts && !cancelled) {
        setError(t('khqr.expired'));
        setQrSession(null);
      }
    };

    checkOrderStatus();
    const timer = window.setInterval(checkOrderStatus, pollIntervalMs);

    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [qrSession, clearCart, navigate, t]);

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
      setError(t('checkout.emptyCart'));
      return;
    }
    if (!shippingAddress.trim()) {
      setError(t('checkout.locationRequired'));
      return;
    }

    setSubmitting(true);
    setError(null);

    try {
      const result = await api.createCheckout({
        customer_name: customerName.trim(),
        customer_phone: customerPhone.trim(),
        shipping_address: shippingAddress.trim(),
        shipping_lat: location.lat,
        shipping_lng: location.lng,
        map_url: location.mapUrl,
        payment_option: 'bakong_khqr',
        items: items.map((i) => ({
          variant_id: i.variantId,
          quantity: i.quantity,
        })),
      });

      const qrImage = result.qrImage ?? result.qr_image ?? '';
      const qrString = result.qrString ?? result.qr_string ?? '';

      if (!qrImage) {
        console.error('Unexpected checkout response:', result);
        throw new Error(t('checkout.qrMissing'));
      }

      const extractedRunId = qrString.match(/RUN\d+/)?.[0] ?? '';
      const tranId = result.tran_id || extractedRunId;

      setQrSession({
        tranId,
        amount: Number(result.total_amount ?? total),
        qrImage,
        qrString,
        bakongDeeplink: result.bakong_deeplink,
      });
    } catch (err: any) {
      setError(err?.message || t('checkout.initError'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="w-full px-4 py-10 sm:px-6 lg:px-8">
      <h1 className="text-3xl font-black tracking-tight text-brand-black">{t('checkout.title')}</h1>

      <form onSubmit={handleSubmit} className="mt-8 grid grid-cols-1 gap-8 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <div className="rounded-2xl border border-stone-200 bg-white p-6">
            <h2 className="text-base font-bold text-brand-black">{t('checkout.deliveryDetails')}</h2>

            <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-bold text-stone-700" htmlFor="customer-name">
                  {t('checkout.fullName')}
                </label>
                <input
                  id="customer-name"
                  type="text"
                  required
                  autoComplete="name"
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  placeholder={t('checkout.namePlaceholder')}
                  className="mt-1 w-full rounded-xl border border-stone-300 px-3.5 py-2.5 text-sm focus:border-brand-black focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-stone-700" htmlFor="customer-phone">
                  {t('checkout.phone')}
                </label>
                <input
                  id="customer-phone"
                  type="tel"
                  required
                  autoComplete="tel"
                  value={customerPhone}
                  onChange={(e) => setCustomerPhone(e.target.value)}
                  placeholder={t('checkout.phonePlaceholder')}
                  className="mt-1 w-full rounded-xl border border-stone-300 px-3.5 py-2.5 text-sm focus:border-brand-black focus:outline-none"
                />
              </div>
            </div>

            <div className="mt-5">
              <LocationPicker
                value={location}
                onChange={handleLocationChange}
                label={t('checkout.mapLocation')}
                hint={t('checkout.mapHint')}
                openMapLabel={t('checkout.openInMaps')}
                useMyLocationLabel={t('checkout.useMyLocation')}
                locatingLabel={t('checkout.locating')}
                mapUnavailableLabel={t('checkout.mapUnavailable')}
              />
            </div>

            <div className="mt-4">
              <label className="block text-xs font-bold text-stone-700" htmlFor="shipping-address">
                {t('checkout.shippingAddress')}
              </label>
              <textarea
                id="shipping-address"
                required
                rows={3}
                autoComplete="street-address"
                value={shippingAddress}
                onChange={(e) => setShippingAddress(e.target.value)}
                placeholder={t('checkout.addressPlaceholder')}
                className="mt-1 w-full rounded-xl border border-stone-300 px-3.5 py-2.5 text-sm focus:border-brand-black focus:outline-none"
              />
              <p className="mt-1.5 text-[11px] text-stone-500">{t('checkout.addressHint')}</p>
            </div>
          </div>

          <div className="rounded-2xl border border-stone-200 bg-white p-6">
            <h2 className="text-base font-bold text-brand-black">{t('checkout.paymentMethod')}</h2>
            <div className="mt-3 rounded-xl border border-brand-black bg-stone-900 p-4 text-white">
              <div className="flex items-center gap-2 text-xs font-extrabold">
                <Smartphone className="h-4 w-4 text-brand-volt" />
                <span>Bakong KHQR</span>
              </div>
              <p className="mt-1.5 text-xs font-normal leading-relaxed text-stone-300">
                {t('checkout.bakongKhqrDesc')}
              </p>
            </div>
          </div>
        </div>

        {/* Order Summary */}
        <div className="h-fit rounded-2xl border border-stone-200 bg-white p-6 lg:sticky lg:top-24">
          <h2 className="text-base font-bold text-brand-black">{t('checkout.orderSummary')}</h2>
          <div className="mt-4 space-y-2.5 text-sm">
            {items.map((item) => (
              <div key={item.variantId} className="flex justify-between gap-3 text-xs">
                <span className="text-stone-700">
                  {item.quantity}x {item.name} ({item.size})
                </span>
                <span className="shrink-0 font-bold">${(item.price * item.quantity).toFixed(2)}</span>
              </div>
            ))}
            <div className="flex justify-between border-t border-stone-200 pt-2.5">
              <span className="text-stone-600">{t('checkout.subtotal')}</span>
              <span className="font-semibold">${subtotal.toFixed(2)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-stone-600">{t('checkout.deliveryFee')}</span>
              <span className="font-semibold">${shippingFee.toFixed(2)}</span>
            </div>
            <p className="text-[11px] text-stone-500">{t('checkout.flatShippingNote')}</p>
            <div className="flex justify-between border-t border-stone-200 pt-2.5 text-base font-black">
              <span>{t('checkout.total')}</span>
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
              ? t('checkout.generatingQr')
              : t('checkout.payButton', { total: total.toFixed(2) })}
          </button>

          <div className="mt-3 flex items-center justify-center gap-1.5 text-[11px] font-medium text-stone-500">
            <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" />
            {t('footer.securePay')}
          </div>
        </div>
      </form>

      {/* Bakong KHQR Payment Modal & Live Status Polling */}
      {qrSession && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="khqr-modal-title"
        >
          <div className="relative w-full max-w-sm rounded-2xl bg-white p-6 text-center shadow-2xl">
            <button
              type="button"
              onClick={() => setQrSession(null)}
              aria-label={t('khqr.closeEdit')}
              className="absolute right-3.5 top-3.5 rounded-lg p-1.5 text-stone-400 transition hover:bg-stone-100 hover:text-brand-black"
            >
              <X className="h-4 w-4" />
            </button>

            <div className="inline-block rounded-full bg-[#005D7E] px-3 py-1 text-xs font-extrabold tracking-wider text-white">
              BAKONG ? KHQR
            </div>

            <h3 id="khqr-modal-title" className="mt-3 text-xl font-black text-brand-black">
              {t('khqr.modalTitle')}
            </h3>
            <p className="mt-1.5 text-xs leading-relaxed text-stone-500">
              {t('khqr.modalSubtitle')}
            </p>

            <div className="mt-3 text-lg font-black text-brand-black">
              ${qrSession.amount.toFixed(2)} USD
            </div>
            <div className="text-[11px] font-medium text-stone-400">
              {t('khqr.txnId')}: {qrSession.tranId}
            </div>

            <div className="my-5 flex justify-center">
              <img
                src={normalizeQrImageSrc(qrSession.qrImage)}
                alt={t('khqr.qrAlt')}
                className="h-60 w-60 rounded-xl border border-stone-200 bg-white object-contain p-2"
              />
            </div>

            {qrSession.bakongDeeplink && (
              <a
                href={qrSession.bakongDeeplink}
                className="mb-3 block w-full rounded-xl bg-[#005D7E] py-3 text-xs font-bold text-white transition hover:opacity-95"
              >
                {t('khqr.deepLink')}
              </a>
            )}

            <div className="flex items-center justify-center gap-2 text-xs font-semibold text-stone-600">
              <span className="h-2 w-2 animate-pulse rounded-full bg-brand-volt ring-4 ring-brand-volt/20" />
              <span>{t('khqr.awaiting')}</span>
            </div>

            <button
              type="button"
              onClick={() => setQrSession(null)}
              className="mt-5 w-full rounded-xl border border-stone-200 py-2.5 text-xs font-bold text-stone-600 hover:bg-stone-50"
            >
              {t('khqr.closeEdit')}
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
