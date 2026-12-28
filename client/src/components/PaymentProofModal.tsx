import React, { useEffect, useRef, useState } from 'react';
import { CheckCircle2, FileImage, Loader2, Upload, X } from 'lucide-react';
import { api } from '../services/api';
import { useLanguage } from '../context/LanguageContext';
import { PaymentProofResult } from '../types';

const MAX_FILE_BYTES = 10 * 1024 * 1024;
const ALLOWED_TYPES = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
  'image/gif',
  'image/avif',
]);

function isAllowedImage(file: File): boolean {
  if (file.type) return ALLOWED_TYPES.has(file.type.toLowerCase());
  return /\.(jpe?g|png|webp|gif|avif)$/i.test(file.name);
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Could not read the selected image.'));
    reader.readAsDataURL(file);
  });
}

export interface PaymentProofModalProps {
  open: boolean;
  tranId: string;
  amount?: number;
  currency?: string;
  initialReference?: string | null;
  initialPayerName?: string | null;
  initialBankNote?: string | null;
  previousScreenshotUrl?: string | null;
  onClose: () => void;
  onSubmitted: (result: PaymentProofResult) => void | Promise<void>;
}

export const PaymentProofModal: React.FC<PaymentProofModalProps> = ({
  open,
  tranId,
  amount,
  currency = 'USD',
  initialReference,
  initialPayerName,
  initialBankNote,
  previousScreenshotUrl,
  onClose,
  onSubmitted,
}) => {
  const { t } = useLanguage();
  const inputRef = useRef<HTMLInputElement | null>(null);
  const initializedForRef = useRef<string | null>(null);

  const [reference, setReference] = useState('');
  const [payerName, setPayerName] = useState('');
  const [bankNote, setBankNote] = useState('');
  const [screenshotFile, setScreenshotFile] = useState<File | null>(null);
  const [screenshotPreview, setScreenshotPreview] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState<PaymentProofResult | null>(null);

  useEffect(() => {
    if (!open) {
      initializedForRef.current = null;
      return;
    }
    // Only seed the form when the modal opens for a given order. Parent state
    // refreshes (e.g. after proof submission) must not wipe the success state.
    if (initializedForRef.current === tranId) return;
    initializedForRef.current = tranId;
    setReference(initialReference || '');
    setPayerName(initialPayerName || '');
    setBankNote(initialBankNote || '');
    setScreenshotFile(null);
    setScreenshotPreview(null);
    setError(null);
    setSubmitting(false);
    setSubmitted(null);
    if (inputRef.current) inputRef.current.value = '';
  }, [open, tranId, initialReference, initialPayerName, initialBankNote]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !submitting) {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, submitting, onClose]);

  if (!open) return null;

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);

    if (!isAllowedImage(file)) {
      setError(t('proof.invalidFileType'));
      e.target.value = '';
      return;
    }
    if (file.size > MAX_FILE_BYTES) {
      setError(t('proof.fileTooLarge'));
      e.target.value = '';
      return;
    }

    try {
      const dataUrl = await readFileAsDataUrl(file);
      setScreenshotFile(file);
      setScreenshotPreview(dataUrl);
    } catch (err: any) {
      setError(err?.message || t('proof.fileReadError'));
    }
  };

  const handleRemoveScreenshot = () => {
    setScreenshotFile(null);
    setScreenshotPreview(null);
    if (inputRef.current) inputRef.current.value = '';
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;

    const cleanReference = reference.trim();
    if (!cleanReference && !screenshotPreview) {
      setError(t('proof.referenceOrScreenshotRequired'));
      return;
    }

    setSubmitting(true);
    setError(null);
    try {
      const result = await api.submitPaymentProof({
        tran_id: tranId,
        ...(cleanReference ? { reference_id: cleanReference, hash: cleanReference } : {}),
        ...(screenshotPreview
          ? {
              screenshot_base64: screenshotPreview,
              screenshot_file_name: screenshotFile?.name || 'payment-proof.png',
              screenshot_content_type: screenshotFile?.type || 'image/png',
            }
          : {}),
        ...(payerName.trim() ? { payer_name: payerName.trim() } : {}),
        ...(bankNote.trim() ? { bank_note: bankNote.trim() } : {}),
      });
      setSubmitted(result);
      await onSubmitted(result);
    } catch (err: any) {
      const message = String(err?.message || '');
      // A proof that was already accepted is a success, never an error state.
      if (/already (marked )?paid/i.test(message)) {
        const paidResult: PaymentProofResult = {
          tran_id: tranId,
          payment_status: 'PAID',
          message,
          already_paid: true,
        };
        setSubmitted(paidResult);
        await onSubmitted(paidResult);
      } else {
        setError(message || t('proof.submitError'));
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center bg-black/70 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="payment-proof-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget && !submitting) onClose();
      }}
    >
      <div className="relative max-h-[92vh] w-full max-w-md overflow-y-auto rounded-2xl bg-white p-6 shadow-2xl">
        <button
          type="button"
          onClick={onClose}
          disabled={submitting}
          aria-label={t('proof.close')}
          className="absolute right-3.5 top-3.5 rounded-lg p-1.5 text-stone-400 transition hover:bg-stone-100 hover:text-brand-black disabled:opacity-50"
        >
          <X className="h-4 w-4" />
        </button>

        {submitted ? (
          <div className="py-4 text-center">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-emerald-100">
              <CheckCircle2 className="h-8 w-8 text-emerald-600" />
            </div>
            <h3
              id="payment-proof-modal-title"
              className="mt-4 text-lg font-black text-brand-black"
            >
              {submitted.payment_status === 'PAID'
                ? t('order.paymentConfirmedTitle')
                : t('proof.successTitle')}
            </h3>
            <p className="mt-1.5 text-sm leading-relaxed text-stone-600">
              {submitted.payment_status === 'PAID'
                ? t('proof.alreadyPaidBody')
                : t('proof.successBody')}
            </p>
            <div className="mt-4 rounded-xl bg-stone-50 px-4 py-3 text-left text-xs">
              <div className="flex justify-between gap-3">
                <span className="text-stone-500">{t('order.txnId')}</span>
                <span className="font-mono font-bold text-stone-800">{tranId}</span>
              </div>
              {(submitted.payment_reference || reference.trim()) && (
                <div className="mt-1.5 flex justify-between gap-3">
                  <span className="shrink-0 text-stone-500">{t('proof.referenceLabel')}</span>
                  <span className="break-all text-right font-mono font-bold text-stone-800">
                    {submitted.payment_reference || reference.trim()}
                  </span>
                </div>
              )}
            </div>
            <button
              type="button"
              onClick={onClose}
              className="mt-5 w-full rounded-xl bg-brand-black py-3 text-sm font-extrabold text-brand-volt transition hover:bg-brand-slate"
            >
              {t('proof.done')}
            </button>
          </div>
        ) : (
          <>
            <h3
              id="payment-proof-modal-title"
              className="pr-6 text-lg font-black text-brand-black"
            >
              {t('proof.modalTitle')}
            </h3>

            {typeof amount === 'number' && Number.isFinite(amount) && (
              <div className="mt-3 flex items-center justify-between rounded-xl bg-stone-50 px-3.5 py-2.5 text-xs">
                <span className="text-stone-500">{t('proof.expectedAmount')}</span>
                <span className="font-black text-brand-black">
                  {currency === 'USD'
                    ? `$${amount.toFixed(2)}`
                    : `${amount.toFixed(2)} ${currency}`}
                </span>
              </div>
            )}

            <form onSubmit={handleSubmit} className="mt-4 space-y-3.5">

              <div>
                <label className="mb-1 block text-[11px] font-bold text-stone-600">
                  {t('proof.screenshotLabel')}
                </label>
                <input
                  ref={inputRef}
                  id="proof-screenshot"
                  type="file"
                  accept="image/jpeg,image/png,image/webp,image/gif,image/avif"
                  className="sr-only"
                  onChange={(e) => void handleFileChange(e)}
                />
                {screenshotPreview ? (
                  <div className="relative overflow-hidden rounded-xl border border-stone-200 bg-stone-50">
                    <img
                      src={screenshotPreview}
                      alt={t('proof.screenshotPreviewAlt')}
                      className="max-h-48 w-full object-contain"
                    />
                    <button
                      type="button"
                      onClick={handleRemoveScreenshot}
                      className="absolute right-2 top-2 inline-flex items-center gap-1 rounded-lg bg-black/70 px-2 py-1 text-[10px] font-bold text-white hover:bg-black/85"
                    >
                      <X className="h-3 w-3" />
                      {t('proof.removeFile')}
                    </button>
                  </div>
                ) : previousScreenshotUrl ? (
                  <div className="space-y-2">
                    <div className="overflow-hidden rounded-xl border border-stone-200 bg-stone-50">
                      <a href={previousScreenshotUrl} target="_blank" rel="noopener noreferrer">
                        <img
                          src={previousScreenshotUrl}
                          alt={t('proof.screenshotPreviewAlt')}
                          className="max-h-40 w-full object-contain"
                        />
                      </a>
                    </div>
                    <button
                      type="button"
                      onClick={() => inputRef.current?.click()}
                      className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl border border-dashed border-stone-300 px-3 py-2.5 text-xs font-bold text-stone-600 transition hover:border-brand-black hover:bg-stone-50"
                    >
                      <Upload className="h-3.5 w-3.5" />
                      {t('proof.replaceFile')}
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => inputRef.current?.click()}
                    className="flex w-full flex-col items-center justify-center gap-1.5 rounded-xl border border-dashed border-stone-300 bg-stone-50/60 px-3 py-5 text-center transition hover:border-brand-black hover:bg-stone-50"
                  >
                    <FileImage className="h-6 w-6 text-stone-400" />
                    <span className="text-xs font-bold text-stone-700">
                      {t('proof.chooseFile')}
                    </span>
                    <span className="text-[10px] text-stone-500">
                      {t('proof.screenshotHint')}
                    </span>
                  </button>
                )}
                {screenshotFile && (
                  <p className="mt-1 truncate text-[10px] text-stone-500">{screenshotFile.name}</p>
                )}
              </div>

              <div>
                <label
                  htmlFor="proof-reference"
                  className="mb-1 block text-[11px] font-bold text-stone-600"
                >
                  {t('proof.referenceLabel')}
                </label>
                <input
                  id="proof-reference"
                  type="text"
                  value={reference}
                  onChange={(e) => setReference(e.target.value)}
                  placeholder={t('proof.referencePlaceholder')}
                  className="w-full rounded-xl border border-stone-300 px-3 py-2.5 text-sm text-stone-800 focus:border-brand-black focus:outline-none"
                  autoCapitalize="off"
                  autoCorrect="off"
                  spellCheck={false}
                />
                <p className="mt-1 text-[10px] leading-relaxed text-stone-500">
                  {t('proof.referenceHint')}
                </p>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="proof-payer-name"
                    className="mb-1 block text-[11px] font-bold text-stone-600"
                  >
                    {t('proof.payerName')}
                  </label>
                  <input
                    id="proof-payer-name"
                    type="text"
                    value={payerName}
                    onChange={(e) => setPayerName(e.target.value)}
                    placeholder={t('proof.payerNamePlaceholder')}
                    className="w-full rounded-xl border border-stone-300 px-3 py-2.5 text-sm text-stone-800 focus:border-brand-black focus:outline-none"
                  />
                </div>
                <div>
                  <label
                    htmlFor="proof-bank-note"
                    className="mb-1 block text-[11px] font-bold text-stone-600"
                  >
                    {t('proof.bankNote')}
                  </label>
                  <input
                    id="proof-bank-note"
                    type="text"
                    value={bankNote}
                    onChange={(e) => setBankNote(e.target.value)}
                    placeholder={t('proof.bankNotePlaceholder')}
                    className="w-full rounded-xl border border-stone-300 px-3 py-2.5 text-sm text-stone-800 focus:border-brand-black focus:outline-none"
                  />
                </div>
              </div>

              {error && (
                <div
                  role="alert"
                  className="rounded-xl bg-red-50 px-3 py-2 text-xs font-semibold leading-relaxed text-red-700"
                >
                  {error}
                </div>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-brand-black py-3 text-sm font-extrabold text-brand-volt transition hover:bg-brand-slate disabled:opacity-50"
              >
                {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
                {submitting ? t('proof.submitting') : t('proof.submit')}
              </button>
            </form>
          </>
        )}
      </div>
    </div>
  );
};
