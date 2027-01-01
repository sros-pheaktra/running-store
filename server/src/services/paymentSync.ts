import { supabaseAdmin } from '../config/supabase';
import {
  BakongCheckResult,
  extractBakongTransactionHash,
  verifyBakongTransactionByHash,
  verifyBakongTransactionByMd5,
  verifyBakongTransactionByShortHash,
} from './bakongService';
import { isBakongPaused } from './bakongQuota';
import { approveOrderPayment, PaymentReviewError } from './paymentReview';

function normalizeFullHash(value: unknown): string | null {
  const clean = String(value || '').trim().toLowerCase();
  return /^[a-f0-9]{64}$/.test(clean) ? clean : null;
}

function normalizeMd5(value: unknown): string | null {
  const clean = String(value || '').trim().toLowerCase();
  return /^[a-f0-9]{32}$/.test(clean) ? clean : null;
}

function normalizeShortHash(value: unknown): string | null {
  const clean = String(value || '').trim().toLowerCase();
  return /^[a-f0-9]{8}$/.test(clean) ? clean : null;
}

function normalizeBankId(value: unknown): string | null {
  const clean = String(value || '').trim();
  return clean ? clean.slice(0, 100) : null;
}

export class PaymentSyncError extends Error {
  statusCode: number;

  constructor(message: string, statusCode = 500) {
    super(message);
    this.name = 'PaymentSyncError';
    this.statusCode = statusCode;
  }
}

export interface PaymentSyncResult {
  tran_id: string;
  payment_status:
    | 'PENDING'
    | 'PENDING_VERIFICATION'
    | 'SUBMITTED_FOR_REVIEW'
    | 'PAID'
    | 'FAILED'
    | 'NEEDS_PROOF';
  is_paid: boolean;
  already_paid: boolean;
  message: string;
}

const MANUAL_REVIEW_STATUSES = new Set([
  'PENDING_VERIFICATION',
  'SUBMITTED_FOR_REVIEW',
  'NEEDS_PROOF',
]);

/**
 * Verifies a Bakong KHQR transaction server-to-server and syncs the local order record.
 * Shared by the Bakong webhook and the admin "Re-check status" action.
 */
export async function syncBakongPayment(
  tranId: string,
  verificationOverride?: BakongCheckResult,
  providedHash?: string,
  providedMd5?: string,
  providedShortHash?: string,
  providedFromAccountId?: string
): Promise<PaymentSyncResult> {
  const { data: order, error: fetchError } = await supabaseAdmin
    .from('orders')
    .select('id, tran_id, payment_status, order_status, payment_md5, payment_hash, total_amount')
    .eq('tran_id', tranId)
    .single();

  if (fetchError || !order) {
    throw new PaymentSyncError('Order not found', 404);
  }

  // Idempotency guard: never deduct stock twice for the same order.
  if (order.payment_status === 'PAID') {
    return {
      tran_id: order.tran_id,
      payment_status: 'PAID',
      is_paid: true,
      already_paid: true,
      message: 'Order already marked PAID',
    };
  }

  if (order.order_status === 'CANCELLED' || order.payment_status === 'FAILED') {
    throw new PaymentSyncError('Cancelled or expired orders cannot be marked PAID', 409);
  }

  if (!order.payment_md5) {
    throw new PaymentSyncError('Order has no Bakong KHQR MD5 to verify', 400);
  }

  let verification: BakongCheckResult | undefined;
  const rawManual = String(providedHash || providedMd5 || providedShortHash || '').trim().toLowerCase();
  const cleanProvidedHash = normalizeFullHash(providedHash) || (normalizeFullHash(rawManual) ?? null);
  const cleanProvidedMd5 =
    normalizeMd5(providedMd5) ||
    normalizeMd5(providedHash) ||
    normalizeMd5(rawManual) ||
    null;
  const cleanProvidedShortHash =
    normalizeShortHash(providedShortHash) ||
    // allow short hash typed into the generic proof field
    ((!cleanProvidedHash && !cleanProvidedMd5 && /^[a-f0-9]{8}$/.test(rawManual)) ? rawManual : null);
  const cleanFromAccountId = normalizeBankId(providedFromAccountId);
  const storedHash = normalizeFullHash(order.payment_hash);
  const hashToCheck = cleanProvidedHash || storedHash;
  const md5ToCheck = cleanProvidedMd5 || String(order.payment_md5 || '').trim().toLowerCase() || null;

  // If a manual proof was provided, it must be a supported format.
  if (rawManual && !cleanProvidedHash && !cleanProvidedMd5 && !cleanProvidedShortHash) {
    throw new PaymentSyncError(
      'Invalid proof. Enter the 8-character Bakong Hash #, a 32-character MD5, or a 64-character transaction hash.',
      400
    );
  }

  // For manual MD5 input, only allow the MD5 that belongs to this order.
  if (cleanProvidedMd5 && String(order.payment_md5 || '').trim().toLowerCase() !== cleanProvidedMd5) {
    throw new PaymentSyncError('The provided MD5 does not match this order.', 400);
  }

  if (verificationOverride) {
    verification = verificationOverride;
  } else {
    const errors: any[] = [];

    // If the customer provided the 8-char Bakong Hash # from their receipt, verify by short hash.
    if (cleanProvidedShortHash) {
      try {
        const shortResult = await verifyBakongTransactionByShortHash({
          hash: cleanProvidedShortHash,
          amount: Number(order.total_amount),
          currency: 'USD',
        });

        // Optional safety check: if a bank/account ID was provided, make sure it matches the payer/receiver.
        if (shortResult.isPaid && cleanFromAccountId) {
          const paidData = (shortResult.rawResponse as any)?.data;
          const from = String(paidData?.fromAccountId || '').trim().toLowerCase();
          const to = String(paidData?.toAccountId || '').trim().toLowerCase();
          const given = cleanFromAccountId.trim().toLowerCase();
          if (from && to && given !== from && given !== to) {
            throw new PaymentSyncError('The provided Bank ID does not match this transaction.', 400);
          }
        }

        if (shortResult.isPaid || shortResult.notFound) {
          verification = shortResult;
        } else {
          errors.push(new Error('Bakong short-hash check did not confirm this transaction'));
        }
      } catch (err) {
        if (err instanceof PaymentSyncError) throw err;
        errors.push(err);
      }
    }

    // Prefer explicit MD5 verification (manual MD5 or the order's stored KHQR MD5).
    if (!verification && md5ToCheck) {
      try {
        const md5Result = await verifyBakongTransactionByMd5(md5ToCheck);
        if (md5Result.isPaid || md5Result.notFound) {
          verification = md5Result;
        } else {
          errors.push(new Error('Bakong MD5 check did not confirm this transaction'));
        }
      } catch (err) {
        errors.push(err);
      }
    }

    // Fall back to full hash check when MD5 is unavailable/inconclusive (or when a hash was provided).
    if ((!verification || (verification.notFound && !verification.isPaid && cleanProvidedHash)) && hashToCheck && !isBakongPaused()) {
      try {
        const hashResult = await verifyBakongTransactionByHash(hashToCheck);
        if (hashResult.isPaid || (hashResult.notFound && !cleanProvidedHash)) {
          verification = hashResult;
        } else if (!verification) {
          errors.push(new Error('Bakong hash check did not find this transaction'));
        }
      } catch (err) {
        errors.push(err);
      }
    }

    if (!verification) {
      const lastError = errors[errors.length - 1];
      throw new PaymentSyncError(lastError?.message || 'Bakong verification failed', 502);
    }
  }

  // A pending/unpaid QR returns errorCode 1 (not found) — keep the order in its current unpaid state.
  if (verification.notFound && !verification.isPaid) {
    return {
      tran_id: order.tran_id,
      payment_status: order.payment_status as PaymentSyncResult['payment_status'],
      is_paid: false,
      already_paid: false,
      message: MANUAL_REVIEW_STATUSES.has(order.payment_status)
        ? 'Transaction not found yet; awaiting manual payment review'
        : 'Transaction not found yet; awaiting Bakong payment',
    };
  }

  if (!verification.isPaid) {
    // Do not overwrite a customer-submitted proof or a resubmission request.
    if (MANUAL_REVIEW_STATUSES.has(order.payment_status)) {
      return {
        tran_id: order.tran_id,
        payment_status: order.payment_status as PaymentSyncResult['payment_status'],
        is_paid: false,
        already_paid: false,
        message: 'Order is awaiting manual payment review',
      };
    }

    const { error: updateError } = await supabaseAdmin
      .from('orders')
      .update({ payment_status: 'FAILED' })
      .eq('id', order.id);

    if (updateError) {
      throw new PaymentSyncError(updateError.message, 500);
    }

    return {
      tran_id: order.tran_id,
      payment_status: 'FAILED',
      is_paid: false,
      already_paid: false,
      message: 'Transaction not approved by Bakong',
    };
  }

  // Paid transaction found; optionally cross-check currency & amount before fulfilling.
  const paidData = verification.rawResponse?.data;
  if (paidData) {
    const paidAmount = Number(paidData.amount);
    if (Number.isFinite(paidAmount) && Math.abs(paidAmount - Number(order.total_amount)) > 0.011) {
      throw new PaymentSyncError('Paid amount does not match order total', 409);
    }
  }

  // Atomic approval: locks the order, deducts stock once, sets PAID + PROCESSING.
  let approval;
  try {
    approval = await approveOrderPayment({
      orderId: order.id,
      tranId: order.tran_id,
      confirmedBy: null,
      note: null,
    });
  } catch (err) {
    if (err instanceof PaymentReviewError) {
      throw new PaymentSyncError(err.message, err.statusCode);
    }
    throw err;
  }

  // Persist the full transaction hash so future re-checks can use check_transaction_by_hash.
  const paidHash =
    extractBakongTransactionHash(verification.rawResponse) || cleanProvidedHash || storedHash;
  if (paidHash) {
    const { error: hashError } = await supabaseAdmin
      .from('orders')
      .update({ payment_hash: paidHash })
      .eq('id', order.id);
    // Best-effort if the payment_hash migration has not been applied yet.
    if (hashError && !/payment_hash|column/i.test(hashError.message)) {
      console.warn('[payments] Could not store transaction hash:', hashError.message);
    }
  }

  return {
    tran_id: order.tran_id,
    payment_status: 'PAID',
    is_paid: true,
    already_paid: approval.already_paid,
    message: approval.already_paid
      ? 'Order already marked PAID'
      : 'Payment verified via Bakong and order approved for processing',
  };
}
