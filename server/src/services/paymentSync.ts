import { supabaseAdmin } from '../config/supabase';
import { verifyPayWayTransaction } from './paywayService';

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
 * Verifies a PayWay transaction server-to-server and syncs the local order record.
 * Shared by the PayWay webhook and the admin "Re-check status" action.
 */
export async function syncPayWayPayment(tranId: string): Promise<PaymentSyncResult> {
  const { data: order, error: fetchError } = await supabaseAdmin
    .from('orders')
    .select('id, tran_id, payment_status')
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

  const { isPaid } = await verifyPayWayTransaction(tranId);

  if (!isPaid) {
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
      message: 'Transaction not approved by ABA PayWay',
    };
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
    message: 'Payment verified and stock deducted',
  };
}
