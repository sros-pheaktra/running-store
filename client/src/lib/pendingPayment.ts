import { CheckoutResponseData, KhqrPaymentSession } from '../types';

const GUEST_PENDING_STORAGE_KEY = 'glit.pendingPaymentTranId';

export function getStoredGuestPendingTranId(): string | null {
  if (typeof window === 'undefined') return null;
  try {
    const value = window.localStorage.getItem(GUEST_PENDING_STORAGE_KEY);
    return value && value.trim() ? value.trim() : null;
  } catch {
    return null;
  }
}

export function setStoredGuestPendingTranId(tranId: string | null): void {
  if (typeof window === 'undefined') return;
  try {
    if (tranId && tranId.trim()) {
      window.localStorage.setItem(GUEST_PENDING_STORAGE_KEY, tranId.trim());
    } else {
      window.localStorage.removeItem(GUEST_PENDING_STORAGE_KEY);
    }
  } catch {
    // Ignore storage failures (private browsing etc.)
  }
}

export function normalizeQrImageSrc(rawQrImage: string): string {
  if (!rawQrImage) return '';
  if (/^(data:image\/|https?:\/\/)/i.test(rawQrImage)) return rawQrImage;
  return `data:image/png;base64,${rawQrImage}`;
}

export function formatCountdown(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(Number.isFinite(totalSeconds) ? totalSeconds : 0));
  const minutes = String(Math.floor(safe / 60)).padStart(2, '0');
  const seconds = String(safe % 60).padStart(2, '0');
  return `${minutes}:${seconds}`;
}

export function checkoutResponseToKhqrSession(
  data: CheckoutResponseData,
  fallback?: { amount?: number; expiresAtMs?: number }
): KhqrPaymentSession | null {
  const qrImage = data.qrImage ?? data.qr_image ?? '';
  const qrString = data.qrString ?? data.qr_string ?? data.qr_payload ?? '';
  const extractedTranId = qrString.match(/(?:GLIT|RUN)\d+/)?.[0] ?? '';
  const tranId = String(data.tran_id || data.tranId || extractedTranId || '').trim();
  if (!qrImage || !tranId) return null;

  const rawExpiresAt = data.expiresAt ?? data.expires_at;
  let expiresAt =
    typeof rawExpiresAt === 'number'
      ? rawExpiresAt
      : Date.parse(String(rawExpiresAt || ''));
  if (!Number.isFinite(expiresAt) || expiresAt <= 0) {
    const remainingSeconds = Number(data.remaining_seconds ?? data.remainingSeconds);
    if (Number.isFinite(remainingSeconds) && remainingSeconds > 0) {
      expiresAt = Date.now() + remainingSeconds * 1000;
    } else if (fallback?.expiresAtMs) {
      expiresAt = fallback.expiresAtMs;
    } else {
      expiresAt = Date.now() + 15 * 60 * 1000;
    }
  }

  const numericAmount = Number(data.total_amount ?? fallback?.amount ?? 0);
  return {
    orderId: data.order_id || data.orderId,
    tranId,
    amount: Number.isFinite(numericAmount) ? numericAmount : Number(fallback?.amount || 0),
    currency: data.currency || 'USD',
    qrImage,
    qrString,
    md5: data.md5 ?? data.khqr_md5,
    bakongDeeplink: data.bakong_deeplink,
    expiresAt,
  };
}
