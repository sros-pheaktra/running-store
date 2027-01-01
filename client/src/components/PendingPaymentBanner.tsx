import React, { useState } from 'react';
import { Clock } from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import { formatCountdown } from '../lib/pendingPayment';
import { KhqrPaymentSession } from '../types';

export interface PendingPaymentBannerProps {
  session: KhqrPaymentSession | null;
  remainingSeconds: number;
  onResume: () => void;
  onCancel: () => Promise<void>;
}

export const PendingPaymentBanner: React.FC<PendingPaymentBannerProps> = ({
  session,
  remainingSeconds,
  onResume,
  onCancel,
}) => {
  const { t } = useLanguage();
  const [cancelling, setCancelling] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!session) return null;

  const handleCancel = async () => {
    if (cancelling) return;
    setCancelling(true);
    setError(null);
    try {
      await onCancel();
    } catch (err: any) {
      setError(err?.message || t('pending.cancelError'));
    } finally {
      setCancelling(false);
    }
  };

  return (
    <div
      className="mb-6 rounded-2xl border border-amber-300 bg-amber-50 p-4 shadow-sm"
      role="status"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 items-start gap-2.5">
          <span className="mt-0.5 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-amber-100 text-amber-700">
            <Clock className="h-4 w-4" />
          </span>
          <div className="min-w-0">
            <p className="text-sm font-extrabold leading-snug text-amber-950">
              {t('pending.banner', {
                tranId: session.tranId,
                time: formatCountdown(remainingSeconds),
              })}
            </p>
            {error && (
              <p className="mt-1 text-xs font-semibold text-red-700">{error}</p>
            )}
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onResume}
            className="rounded-xl bg-brand-black px-3.5 py-2 text-xs font-extrabold text-brand-volt transition hover:bg-brand-slate"
          >
            {t('pending.resume')}
          </button>
          <button
            type="button"
            onClick={() => void handleCancel()}
            disabled={cancelling}
            className="rounded-xl border border-amber-300 bg-white px-3.5 py-2 text-xs font-bold text-amber-900 transition hover:bg-amber-100 disabled:opacity-50"
          >
            {cancelling ? t('pending.cancelling') : t('pending.cancelEdit')}
          </button>
        </div>
      </div>
    </div>
  );
};
