import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ShieldCheck, Smartphone, CreditCard, X } from 'lucide-react';
import { api } from '../services/api';
import { useCartStore } from '../store/cartStore';
import { DeliveryZone, PaymentOption, PayWayFields } from '../types';
import { useLanguage } from '../context/LanguageContext';
import { useAuth } from '../context/AuthContext';

interface KhqrPaymentSession {
  tranId: string;
  amount: number;
  qrImage: string;
  qrString?: string;
  abapayDeeplink?: string;
  appStoreUrl?: string;
  playStoreUrl?: string;
}

function normalizeQrImageSrc(rawQrImage: string): string {
  if (!rawQrImage) return '';
  if (/^(data:image\/|https?:\/\/)/i.test(rawQrImage)) return rawQrImage;
  return `data:image/png;base64,${rawQrImage}`;
}

/** Posts the signed ABA PayWay Purchase fields to the hosted checkout page. */
function submitPayWayForm(fields: PayWayFields) {
  const { api_url, ...payload } = fields;
  const form = document.createElement('form');
  form.method = 'POST';
  form.action = api_url;
  form.style.display = 'none';

  Object.entries(payload).forEach(([name, value]) => {
    if (value === undefined || value === null) return;
    const input = document.createElement('input');
    input.type = 'hidden';
    input.name = name;
    input.value = String(value);
    form.appendChild(input);
  });

  document.body.appendChild(form);
  form.submit();
}

export const Checkout: React.FC = () => {
  const navigate = useNavigate();
  const { items, getSubtotal, clearCart } = useCartStore();
  const { t } = useLanguage();
  const { user } = useAuth();

  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [deliveryZone, setDeliveryZone] = useState<DeliveryZone>('PHNOM_PENH');
  const [shippingAddress, setShippingAddress] = useState('');
  const [paymentOption, setPaymentOption] = useState<PaymentOption>('abapay_khqr');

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
  const shippingFee = deliveryZone === 'PHNOM_PENH' ? 1.5 : 2.0;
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
        const order = await api.getOrderByTranId(qrSession.tranId);
        if (cancelled) return;

        const status = String(order?.payment_status || '').toUpperCase();

        if (status === 'PAID' || status === 'COMPLETED' || status === 'APPROVED') {
          clearCart();
          navigate(`/order-confirmation/${qrSession.tranId}`, { replace: true });
          return;
        }

        if (status === 'FAILED' || status === 'CANCELLED' || status === 'EXPIRED') {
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

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (items.length === 0) {
      setError(t('checkout.emptyCart'));
      return;
    }

    setSubmitting(true);
    setError(null);

    try {
      const result = await api.createCheckout({
        customer_name: customerName.trim(),
        customer_phone: customerPhone.trim(),
        delivery_zone: deliveryZone,
        shipping_address: shippingAddress.trim(),
        payment_option: paymentOption,
        items: items.map((i) => ({
          variant_id: i.variantId,
          quantity: i.quantity,
        })),
      });

      // Card payments hand off to ABA PayWay's hosted checkout page.
      if (result.payway_fields) {
        submitPayWayForm(result.payway_fields);
        return;
      }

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
        abapayDeeplink: result.abapay_deeplink,
        appStoreUrl: result.app_store,
        playStoreUrl: result.play_store,
      });
    } catch (err: any) {
      setError(err?.message || t('checkout.initError'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-5xl px-4 py-10 sm:px-6 lg:px-8">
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

            <div className="mt-4">
              <span className="block text-xs font-bold text-stone-700">
                {t('checkout.deliveryZone')}
              </span>
              <div className="mt-2 grid grid-cols-1 gap-3 sm:grid-cols-2" role="radiogroup">
                <button
                  type="button"
                  role="radio"
                  aria-checked={deliveryZone === 'PHNOM_PENH'}
                  onClick={() => setDeliveryZone('PHNOM_PENH')}
                  className={`rounded-xl border p-3.5 text-left text-xs font-bold leading-relaxed transition ${
                    deliveryZone === 'PHNOM_PENH'
                      ? 'border-brand-black bg-stone-900 text-white'
                      : 'border-stone-200 bg-white text-stone-700 hover:border-stone-400'
                  }`}
                >
                  {t('checkout.zonePhnomPenh')}
                </button>
                <button
                  type="button"
                  role="radio"
                  aria-checked={deliveryZone === 'PROVINCE'}
                  onClick={() => setDeliveryZone('PROVINCE')}
                  className={`rounded-xl border p-3.5 text-left text-xs font-bold leading-relaxed transition ${
                    deliveryZone === 'PROVINCE'
                      ? 'border-brand-black bg-stone-900 text-white'
                      : 'border-stone-200 bg-white text-stone-700 hover:border-stone-400'
                  }`}
                >
                  {t('checkout.zoneProvince')}
                </button>
              </div>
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
            </div>
          </div>

          <div className="rounded-2xl border border-stone-200 bg-white p-6">
            <h2 className="text-base font-bold text-brand-black">{t('checkout.paymentMethod')}</h2>
            <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
              <button
                type="button"
                onClick={() => setPaymentOption('abapay_khqr')}
                className={`rounded-xl border p-3.5 text-left text-xs font-bold transition ${
                  paymentOption === 'abapay_khqr'
                    ? 'border-brand-black bg-stone-900 text-white'
                    : 'border-stone-200 bg-white text-stone-700 hover:border-stone-400'
                }`}
              >
                <div className="flex items-center gap-2">
                  <Smartphone className="h-4 w-4 text-brand-volt" />
                  <span>ABA KHQR</span>
                </div>
                <div
                  className={`mt-1 font-normal leading-relaxed ${
                    paymentOption === 'abapay_khqr' ? 'text-stone-300' : 'text-stone-500'
                  }`}
                >
                  {t('checkout.abaKhqrDesc')}
                </div>
              </button>
              <button
                type="button"
                onClick={() => setPaymentOption('cards')}
                className={`rounded-xl border p-3.5 text-left text-xs font-bold transition ${
                  paymentOption === 'cards'
                    ? 'border-brand-black bg-stone-900 text-white'
                    : 'border-stone-200 bg-white text-stone-700 hover:border-stone-400'
                }`}
              >
                <div className="flex items-center gap-2">
                  <CreditCard className="h-4 w-4 text-brand-volt" />
                  <span>{t('checkout.cardTitle')}</span>
                </div>
                <div
                  className={`mt-1 font-normal leading-relaxed ${
                    paymentOption === 'cards' ? 'text-stone-300' : 'text-stone-500'
                  }`}
                >
                  {t('checkout.cardDesc')}
                </div>
              </button>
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
              ? t(paymentOption === 'cards' ? 'checkout.redirecting' : 'checkout.generatingQr')
              : t('checkout.payButton', { total: total.toFixed(2) })}
          </button>

          <div className="mt-3 flex items-center justify-center gap-1.5 text-[11px] font-medium text-stone-500">
            <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" />
            ABA PayWay · Bakong KHQR
          </div>
        </div>
      </form>

      {/* KHQR Payment Modal & Live Status Polling */}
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

            <div className="inline-block rounded-full bg-red-600 px-3 py-1 text-xs font-extrabold tracking-wider text-white">
              KHQR · ABA PAYWAY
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

            {qrSession.abapayDeeplink && (
              <a
                href={qrSession.abapayDeeplink}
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
