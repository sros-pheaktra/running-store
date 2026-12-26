import { supabaseAdmin } from '../config/supabase';
import { verifyBakongTransactionByMd5 } from './bakongService';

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
  payment_status: 'PENDING' | 'PAID' | 'FAILED';
  is_paid: boolean;
  already_paid: boolean;
  message: string;
}

/**
 * Verifies a Bakong KHQR transaction server-to-server and syncs the local order record.
 * Shared by the Bakong webhook and the admin "Re-check status" action.
 */
export async function syncBakongPayment(tranId: string): Promise<PaymentSyncResult> {
  const { data: order, error: fetchError } = await supabaseAdmin
    .from('orders')
    .select('id, tran_id, payment_status, payment_md5, total_amount')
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

  if (!order.payment_md5) {
    throw new PaymentSyncError('Order has no Bakong KHQR MD5 to verify', 400);
  }

  let verification;
  try {
    verification = await verifyBakongTransactionByMd5(order.payment_md5);
  } catch (err: any) {
    throw new PaymentSyncError(err?.message || 'Bakong verification failed', 502);
  }

  // A pending/unpaid QR returns errorCode 1 (not found) — keep the order PENDING.
  if (verification.notFound && !verification.isPaid) {
    return {
      tran_id: order.tran_id,
      payment_status: 'PENDING',
      is_paid: false,
      already_paid: false,
      message: 'Transaction not found yet; awaiting Bakong payment',
    };
  }

  if (!verification.isPaid) {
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

  // Atomically deduct stock via PostgreSQL FOR UPDATE RPC function.
  const { error: stockError } = await supabaseAdmin.rpc('deduct_variant_stock', {
    p_order_id: order.id,
  });

  if (stockError) {
    throw new PaymentSyncError(`Stock deduction failed: ${stockError.message}`, 500);
  }

  const { error: updateError } = await supabaseAdmin
    .from('orders')
    .update({ payment_status: 'PAID' })
    .eq('id', order.id);

  if (updateError) {
    throw new PaymentSyncError(updateError.message, 500);
  }

  return {
    tran_id: order.tran_id,
    payment_status: 'PAID',
    is_paid: true,
    already_paid: false,
    message: 'Payment verified via Bakong and stock deducted',
  };
}
