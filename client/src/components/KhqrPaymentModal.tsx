import React, { useEffect, useRef, useState } from 'react';
import { Clock, Upload, X } from 'lucide-react';
import { api } from '../services/api';
import { useLanguage } from '../context/LanguageContext';
import {
  KhqrPaymentSession,
  PaymentProofResult,
  PaymentVerificationResult,
} from '../types';
import { formatCountdown, normalizeQrImageSrc } from '../lib/pendingPayment';
import { PaymentProofModal } from './PaymentProofModal';

export interface KhqrPaymentModalProps {
  session: KhqrPaymentSession | null;
  onClose: () => void;
  onPaymentConfirmed: (tranId: string, result: PaymentVerificationResult) => void;
  onProofSubmitted: (result: PaymentProofResult, session: KhqrPaymentSession) => void;
}

const SILENT_VERIFY_THROTTLE_MS = 20_000;

export const KhqrPaymentModal: React.FC<KhqrPaymentModalProps> = ({
  session,
  onClose,
  onPaymentConfirmed,
  onProofSubmitted,
}) => {
  const { t } = useLanguage();
  const [proofOpen, setProofOpen] = useState(false);
  const [remainingSeconds, setRemainingSeconds] = useState(0);
  const lastVerifyRef = useRef<Map<string, number>>(new Map());

  useEffect(() => {
    setProofOpen(false);
    if (!session) {
      setRemainingSeconds(0);
      return;
    }
    setRemainingSeconds(
      Math.max(0, Math.ceil((session.expiresAt - Date.now()) / 1000))
    );
  }, [session]);

  useEffect(() => {
    if (!session) {
      setRemainingSeconds(0);
      return;
    }

    const updateRemaining = () => {
      setRemainingSeconds(
        Math.max(0, Math.ceil((session.expiresAt - Date.now()) / 1000))
      );
    };
    updateRemaining();
    const timer = window.setInterval(updateRemaining, 1000);
    return () => window.clearInterval(timer);
  }, [session]);

  const runSilentVerify = (current: KhqrPaymentSession) => {
    const now = Date.now();
    const lastChecked = lastVerifyRef.current.get(current.tranId) || 0;
    if (now - lastChecked < SILENT_VERIFY_THROTTLE_MS) return;
    lastVerifyRef.current.set(current.tranId, now);

    void api
      .verifyPayment(current.tranId, current.md5 ? { md5: current.md5 } : undefined)
      .then((result) => {
        if (result?.is_paid) {
          onPaymentConfirmed(current.tranId, result);
        }
      })
      .catch(() => {
        // Silent by design: a failed background check should not look like a payment failure.
      });
  };

  const handleClose = () => {
    const current = session;
    setProofOpen(false);
    onClose();
    if (current) runSilentVerify(current);
  };

  const handleProofSubmitted = (result: PaymentProofResult) => {
    const current = session;
    setProofOpen(false);
    if (current) onProofSubmitted(result, current);
  };

  if (!session) return null;

  const qrExpired = remainingSeconds <= 0;

  return (
    <>
      <div
        className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
        role="dialog"
        aria-modal="true"
        aria-labelledby="khqr-modal-title"
      >
        <div className="relative max-h-[92vh] w-full max-w-sm overflow-y-auto rounded-2xl bg-white p-6 text-center shadow-2xl">
          <button
            type="button"
            onClick={handleClose}
            aria-label={t('khqr.closeEdit')}
            className="absolute right-3.5 top-3.5 rounded-lg p-1.5 text-stone-400 transition hover:bg-stone-100 hover:text-brand-black"
          >
            <X className="h-4 w-4" />
          </button>

          <div className="inline-flex items-center justify-center rounded-full bg-[#E1232E] px-3.5 py-1.5 shadow-sm ring-1 ring-white/15">
            <img
              src="/KHQR_Logo.svg"
              alt="KHQR"
              className="h-3.5 w-auto object-contain brightness-0 invert"
            />
          </div>

          <h3
            id="khqr-modal-title"
            className="mt-3 text-xl font-black text-brand-black"
          >
            {t('khqr.modalTitle')}
          </h3>

          <div className="my-2 mt-3 text-2xl font-black text-brand-black lg:text-4xl">
            ${session.amount.toFixed(2)}
          </div>
          <div className="text-[11px] font-medium text-stone-400">
            {t('khqr.txnId')}: {session.tranId}
          </div>

          <div className="my-5 flex justify-center">
            <img
              src={normalizeQrImageSrc(session.qrImage)}
              alt={t('khqr.qrAlt')}
              className={`h-60 w-60 rounded-xl border border-stone-200 bg-white object-contain p-2 transition ${
                qrExpired ? 'opacity-35' : ''
              }`}
            />
          </div>

          {!qrExpired && session.bakongDeeplink && (
            <a
              href={session.bakongDeeplink}
              className="mb-3 block w-full rounded-xl bg-[#005D7E] py-3 text-xs font-bold text-white transition hover:opacity-95"
            >
              {t('khqr.deepLink')}
            </a>
          )}

          {qrExpired ? (
            <div
              className="mb-3 rounded-xl bg-amber-50 px-3 py-2.5 text-[11px] font-semibold leading-relaxed text-amber-900"
              role="status"
            >
              {t('khqr.expiredStillOpen')}
            </div>
          ) : (
            <div className="inline-flex items-center gap-1.5 rounded-full bg-stone-100 px-3 py-1 text-[11px] font-bold text-stone-700">
              <Clock className="h-3.5 w-3.5 text-brand-orange" />
              <span>
                {t('khqr.expiresIn')}: {formatCountdown(remainingSeconds)}
              </span>
            </div>
          )}

          <p className="mt-4 text-[11px] leading-relaxed text-stone-500">
            {t('khqr.manualHint')}
          </p>

          <button
            type="button"
            onClick={() => setProofOpen(true)}
            className="mt-4 inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-brand-black py-3 text-sm font-extrabold text-brand-volt transition hover:bg-brand-slate"
          >
            <Upload className="h-4 w-4" />
            {t('khqr.ivePaid')}
          </button>

          <button
            type="button"
            onClick={handleClose}
            className="mt-1 w-full rounded-xl border border-stone-200 py-2.5 text-xs font-bold text-stone-600 hover:bg-stone-50"
          >
            {qrExpired ? t('khqr.newQr') : t('khqr.closeEdit')}
          </button>
        </div>
      </div>

      <PaymentProofModal
        open={proofOpen}
        tranId={session.tranId}
        amount={session.amount}
        currency={session.currency}
        onClose={() => setProofOpen(false)}
        onSubmitted={handleProofSubmitted}
      />
    </>
  );
};
