import React, { useEffect, useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import { CheckCircle2, Clock, ExternalLink, MapPin, X, XCircle, Check } from 'lucide-react';
import { api } from '../services/api';
import { useCartStore } from '../store/cartStore';
import { OrderRecord } from '../types';
import { useLanguage } from '../context/LanguageContext';
import {
  ORDER_STATUS_COPY,
  ORDER_TIMELINE,
} from '../i18n/orderStatus';

export const OrderConfirmation: React.FC = () => {
  const { tranId } = useParams<{ tranId: string }>();
  const clearCart = useCartStore((s) => s.clearCart);
  const { t } = useLanguage();

  const [order, setOrder] = useState<OrderRecord | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [verifyWarning, setVerifyWarning] = useState<string | null>(null);
  const [proofOpen, setProofOpen] = useState(false);
  const [proofBankName, setProofBankName] = useState('');
  const [proofAccountNumber, setProofAccountNumber] = useState('');
  const [proofHash, setProofHash] = useState('');
  const [proofSubmitting, setProofSubmitting] = useState(false);
  const [proofMessage, setProofMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  useEffect(() => {
    if (!tranId) return;
    let active = true;
    let timer: number | undefined;

    const poll = async () => {
      try {
        let verificationStatus: string | null = null;
        try {
          // Ask the server to verify this order's dynamic Bakong KHQR before reading it.
          const verification = await api.verifyPayment(tranId);
          if (!active) return;
          verificationStatus = verification.payment_status || null;
          setVerifyWarning(null);
        } catch (verifyErr: any) {
          if (!active) return;
          // Bakong verify can be temporarily unavailable (503/502). Keep polling.
          const msg = String(verifyErr?.message || '');
          setVerifyWarning(/limit|quota|paused/i.test(msg) ? msg : t('checkout.verifyUnavailable'));
        }

        const data = await api.getOrderByTranId(tranId);
        if (!active) return;
        setOrder(data);
        setError(null);

        if (verificationStatus === 'PAID' || data.payment_status === 'PAID') {
          clearCart();
          return;
        }

        if (data.payment_status === 'PENDING') {
          timer = window.setTimeout(poll, 10000); // conservative: Bakong public API allows 100 requests/day
        }
      } catch (err: any) {
        if (active) setError(err?.message || 'Failed to load order');
      }
    };

    poll();

    return () => {
      active = false;
      if (timer) window.clearTimeout(timer);
    };
  }, [tranId, clearCart, t]);

  const handleSubmitProof = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tranId) return;
    const bankName = proofBankName.trim();
    const accountNumber = proofAccountNumber.trim();
    const hash = proofHash.trim().toLowerCase();

    if (!bankName || !accountNumber || !hash) {
      setProofMessage({ type: 'error', text: 'Please fill bank name, account number, and hash.' });
      return;
    }
    if (!/^[a-f0-9]{8}$|^[a-f0-9]{32}$|^[a-f0-9]{64}$/.test(hash)) {
      setProofMessage({ type: 'error', text: 'Hash must be 8, 32, or 64 characters (e.g. 3beb5ea2).' });
      return;
    }

    setProofSubmitting(true);
    setProofMessage(null);
    try {
      await api.submitPaymentProof({
        tran_id: tranId,
        bank_name: bankName,
        account_number: accountNumber,
        hash,
      });
      setProofOpen(false);
      setProofMessage(null);
    } catch (err: any) {
      setProofMessage({ type: 'error', text: err?.message || 'Failed to submit payment proof.' });
    } finally {
      setProofSubmitting(false);
    }
  };

  if (error && !order) {
    return (
      <div className="w-full px-4 py-16 text-center">
        <p className="text-sm font-semibold text-red-600">{t('order.loadError')}</p>
        <p className="mt-1 text-xs text-stone-500">{error}</p>
      </div>
    );
  }

  if (!order) {
    return (
      <div className="w-full px-4 py-16 text-center text-sm text-stone-500">
        {t('order.checking')}
      </div>
    );
  }

  const paid = order.payment_status === 'PAID';
  const failed = order.payment_status === 'FAILED';
  const statusCopy = ORDER_STATUS_COPY[order.order_status] || ORDER_STATUS_COPY.PROCESSING;
  const isCancelled = order.order_status === 'CANCELLED';
  const currentStepIndex = ORDER_TIMELINE.indexOf(order.order_status);

  const headline = paid
    ? t('order.paymentConfirmedTitle')
    : failed
      ? t('order.paymentFailedTitle')
      : t('order.pendingTitle');

  const body = paid
    ? t('order.paymentConfirmedBody', { tranId: order.tran_id })
    : failed
      ? t('order.paymentFailedBody')
      : t('order.pendingBody');

  const localizeVariantSnapshot = (snapshot: string) =>
    snapshot
      .replace(/Size:\s*/i, `${t('cart.size')}: `)
      .replace(/\s*\|\s*Color:\s*/i, ` · ${t('cart.color')}: `);

  const rawMapUrl =
    order.map_url ||
    (typeof order.shipping_lat === 'number' && typeof order.shipping_lng === 'number'
      ? `https://www.google.com/maps?q=${order.shipping_lat},${order.shipping_lng}`
      : null);
  const safeMapUrl = rawMapUrl && /^https?:\/\//i.test(rawMapUrl) ? rawMapUrl : null;

  return (
    <div className="w-full px-4 py-10 sm:px-6 sm:py-12 lg:px-8">
      <div className="overflow-hidden rounded-2xl border border-stone-200 bg-white shadow-sm">
        {/* Payment confirmation header */}
        <div
          className={`border-b p-6 ${
            paid
              ? 'border-emerald-100 bg-emerald-50/60'
              : failed
                ? 'border-red-100 bg-red-50/60'
                : 'border-amber-100 bg-amber-50/60'
          }`}
        >
          <div className="flex items-start gap-3.5">
            {paid ? (
              <CheckCircle2 className="mt-0.5 h-8 w-8 shrink-0 text-emerald-600" />
            ) : failed ? (
              <XCircle className="mt-0.5 h-8 w-8 shrink-0 text-red-600" />
            ) : (
              <Clock className="mt-0.5 h-8 w-8 shrink-0 text-amber-500" />
            )}
            <div>
              <h1 className="text-xl font-black leading-snug text-brand-black sm:text-2xl">
                {headline}
              </h1>
              <p className="mt-1.5 text-sm leading-relaxed text-stone-600">{body}</p>
              {verifyWarning && !paid && !failed && (
                <div className="mt-2 rounded-lg bg-amber-100/80 px-3 py-2 text-xs font-semibold leading-relaxed text-amber-900" role="status">
                  {verifyWarning}
                </div>
              )}
              <p className="mt-2 text-xs font-medium text-stone-500">
                {t('order.txnId')}: <span className="font-bold text-stone-700">{order.tran_id}</span>
              </p>

              {!paid && !failed && (
                <div className="mt-4">
                  <button
                    type="button"
                    onClick={() => { setProofOpen(true); setProofMessage(null); }}
                    className="inline-flex items-center justify-center rounded-xl bg-brand-black px-4 py-2.5 text-xs font-extrabold text-brand-volt transition hover:bg-brand-slate"
                  >
                    I&apos;ve paid - Verify my payment
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>

        <div className="space-y-6 p-6">
          {/* Customer & delivery details */}
          <div className="space-y-3 rounded-xl bg-stone-50 p-4 text-sm">
            <div className="flex justify-between gap-4">
              <span className="shrink-0 text-stone-500">{t('order.customer')}</span>
              <span className="text-right font-semibold">{order.customer_name}</span>
            </div>
            <div className="flex justify-between gap-4">
              <span className="shrink-0 text-stone-500">{t('order.delivery')}</span>
              <div className="text-right">
                <span className="block font-semibold">{order.shipping_address}</span>
                {safeMapUrl && (
                  <a
                    href={safeMapUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="mt-1 inline-flex items-center gap-1 text-xs font-bold text-[#005D7E] hover:underline"
                  >
                    <MapPin className="h-3.5 w-3.5" />
                    {t('order.openInGoogleMaps')}
                    <ExternalLink className="h-3 w-3" />
                  </a>
                )}
              </div>
            </div>
            <div className="flex justify-between gap-4">
              <span className="shrink-0 text-stone-500">{t('order.fulfillmentStatus')}</span>
              <span className="text-right font-bold text-brand-orange">
                {t(statusCopy.titleKey)}
              </span>
            </div>
          </div>

          {/* Customer-facing fulfillment status & timeline (shown once paid) */}
          {paid && (
            <div
              className={`rounded-2xl border p-5 ${
                isCancelled
                  ? 'border-red-200 bg-red-50/60'
                  : 'border-stone-200 bg-white'
              }`}
            >
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <div className="text-[11px] font-extrabold uppercase tracking-wider text-stone-400">
                    {t('order.statusHeading')}
                  </div>
                  <h2
                    className={`mt-1 text-lg font-black ${
                      isCancelled ? 'text-red-700' : 'text-brand-black'
                    }`}
                  >
                    {t(statusCopy.titleKey)}
                  </h2>
                </div>
                {!isCancelled && (
                  <span className="rounded-full bg-brand-volt/20 px-2.5 py-1 text-[11px] font-extrabold text-brand-black">
                    {currentStepIndex + 1} / {ORDER_TIMELINE.length}
                  </span>
                )}
              </div>
              <p className="mt-1.5 text-sm leading-relaxed text-stone-600">
                {t(statusCopy.messageKey)}
              </p>

              {!isCancelled && (
                <ol
                  className="mt-5 grid grid-cols-4 gap-2"
                  aria-label={t('order.timelineLabel')}
                >
                  {ORDER_TIMELINE.map((status, index) => {
                    const stepCopy = ORDER_STATUS_COPY[status];
                    const reached = currentStepIndex >= index;
                    const isCurrent = currentStepIndex === index;
                    return (
                      <li key={status} className="min-w-0">
                        <div className="flex items-center">
                          <span
                            className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[10px] font-black ${
                              reached
                                ? 'bg-brand-black text-brand-volt'
                                : 'bg-stone-100 text-stone-400'
                            } ${isCurrent ? 'ring-4 ring-brand-volt/30' : ''}`}
                          >
                            {reached ? <Check className="h-3.5 w-3.5" /> : index + 1}
                          </span>
                          {index < ORDER_TIMELINE.length - 1 && (
                            <span
                              className={`ml-1 h-0.5 flex-1 rounded ${
                                currentStepIndex > index ? 'bg-brand-black' : 'bg-stone-200'
                              }`}
                            />
                          )}
                        </div>
                        <p
                          className={`mt-2 text-[11px] font-bold leading-snug ${
                            isCurrent
                              ? 'text-brand-orange'
                              : reached
                                ? 'text-brand-black'
                                : 'text-stone-400'
                          }`}
                        >
                          {t(stepCopy.titleKey)}
                        </p>
                      </li>
                    );
                  })}
                </ol>
              )}
            </div>
          )}

          {/* Order summary */}
          <div>
            <h2 className="text-sm font-black text-brand-black">{t('order.orderSummary')}</h2>
            <div className="mt-3 space-y-2.5">
              {order.items.map((item) => (
                <div key={item.id} className="flex justify-between gap-3 text-xs">
                  <span className="text-stone-700">
                    {item.quantity}x {item.product_name_snapshot} (
                    {localizeVariantSnapshot(item.variant_snapshot)})
                  </span>
                  <span className="shrink-0 font-bold">
                    ${(Number(item.unit_price) * item.quantity).toFixed(2)}
                  </span>
                </div>
              ))}
              <div className="flex justify-between border-t border-stone-200 pt-3 text-sm font-black">
                <span>{paid ? t('order.totalPaid') : t('order.total')}</span>
                <span>${Number(order.total_amount).toFixed(2)}</span>
              </div>
            </div>
          </div>

          <div>
            <Link
              to="/catalog"
              className="inline-block rounded-xl bg-brand-black px-5 py-2.5 text-xs font-bold text-brand-volt transition hover:bg-brand-slate"
            >
              {t('order.continueShopping')}
            </Link>
          </div>
        </div>
      </div>

      {order && !paid && !failed && proofOpen && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center bg-black/70 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="proof-modal-title"
        >
          <div className="relative w-full max-w-sm rounded-2xl bg-white p-6 shadow-2xl">
            <button
              type="button"
              onClick={() => setProofOpen(false)}
              aria-label="Close"
              className="absolute right-3.5 top-3.5 rounded-lg p-1.5 text-stone-400 transition hover:bg-stone-100 hover:text-brand-black"
            >
              <X className="h-4 w-4" />
            </button>

            <h3 id="proof-modal-title" className="text-lg font-black text-brand-black">
              Submit payment details
            </h3>
            <p className="mt-1 text-xs leading-relaxed text-stone-500">
              Fill in your payment info. Admin will verify your payment manually.
            </p>

            <form onSubmit={handleSubmitProof} className="mt-4 space-y-3">
              <div>
                <label htmlFor="proof-bank-name" className="mb-1 block text-[11px] font-bold text-stone-600">
                  Bank name <span className="text-red-600">*</span>
                </label>
                <select
                  id="proof-bank-name"
                  required
                  value={proofBankName}
                  onChange={(e) => setProofBankName(e.target.value)}
                  className="w-full rounded-xl border border-stone-300 bg-white px-3 py-2.5 text-sm text-stone-800 focus:border-brand-black focus:outline-none"
                >
                  <option value="" disabled>Select bank</option>
                  <option value="ABA">ABA</option>
                  <option value="ACLEDA">ACLEDA</option>
                  <option value="Wing Bank">Wing Bank</option>
                  <option value="Canadia Bank">Canadia Bank</option>
                  <option value="KB PRASAC">KB PRASAC</option>
                  <option value="Sathapana Bank">Sathapana Bank</option>
                  <option value="Chip Mong Bank">Chip Mong Bank</option>
                  <option value="Bakong">Bakong</option>
                  <option value="Other">Other</option>
                </select>
              </div>
              <div>
                <label htmlFor="proof-account-number" className="mb-1 block text-[11px] font-bold text-stone-600">
                  Account number <span className="text-red-600">*</span>
                </label>
                <input
                  id="proof-account-number"
                  type="text"
                  required
                  value={proofAccountNumber}
                  onChange={(e) => setProofAccountNumber(e.target.value)}
                  placeholder="Your bank account number"
                  className="w-full rounded-xl border border-stone-300 px-3 py-2.5 text-sm text-stone-800 focus:border-brand-black focus:outline-none"
                  autoCapitalize="off"
                  autoCorrect="off"
                  spellCheck={false}
                />
              </div>
              <div>
                <label htmlFor="proof-hash" className="mb-1 block text-[11px] font-bold text-stone-600">
                  Bakong Hash # <span className="text-red-600">*</span>
                </label>
                <input
                  id="proof-hash"
                  type="text"
                  required
                  value={proofHash}
                  onChange={(e) => setProofHash(e.target.value)}
                  placeholder="e.g. 3beb5ea2"
                  className="w-full rounded-xl border border-stone-300 px-3 py-2.5 text-sm text-stone-800 focus:border-brand-black focus:outline-none"
                  autoCapitalize="off"
                  autoCorrect="off"
                  spellCheck={false}
                />
                <p className="mt-1 text-[10px] text-stone-500">Shown on your Bakong receipt (8 characters).</p>
              </div>

              {proofMessage && (
                <div
                  className={`rounded-xl px-3 py-2 text-xs font-semibold ${
                    proofMessage.type === 'success'
                      ? 'bg-emerald-50 text-emerald-800'
                      : 'bg-red-50 text-red-700'
                  }`}
                >
                  {proofMessage.text}
                </div>
              )}

              <button
                type="submit"
                disabled={proofSubmitting}
                className="w-full rounded-xl bg-brand-black py-3 text-sm font-extrabold text-brand-volt transition hover:bg-brand-slate disabled:opacity-50"
              >
                {proofSubmitting ? 'Submitting...' : 'Submit for manual verification'}
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
