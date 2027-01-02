import { supabaseAdmin } from '../config/supabase';
import { queueOrderStatusNotification } from './telegramNotifications';

export type PaymentStatus =
  | 'PENDING'
  | 'PENDING_VERIFICATION'
  | 'SUBMITTED_FOR_REVIEW'
  | 'PAID'
  | 'FAILED'
  | 'NEEDS_PROOF';

export type OrderStatus =
  | 'PENDING_VERIFICATION'
  | 'PROCESSING'
  | 'PACKED'
  | 'SHIPPED'
  | 'DELIVERED'
  | 'CANCELLED';

export const PAYMENT_REVIEW_MIGRATION =
  'supabase/migrations/20261228000000_manual_payment_review_flow.sql';

const REVIEW_SCHEMA_PATTERN =
  /payment_proof_url|payment_proof_path|payment_reference|payment_payer_name|payment_bank_name|payment_account_number|payment_bank_note|payment_submitted_at|payment_rejection_reason|payment_reviewed_at|payment_reviewed_by|stock_deducted_at|currency|PENDING_VERIFICATION|SUBMITTED_FOR_REVIEW|NEEDS_PROOF|orders_payment_status_check|orders_order_status_check/i;

export class PaymentReviewError extends Error {
  statusCode: number;

  constructor(message: string, statusCode = 400) {
    super(message);
    this.name = 'PaymentReviewError';
    this.statusCode = statusCode;
  }
}

export function isMissingPaymentReviewFunctionError(error: unknown): boolean {
  const anyErr = error as { message?: string; code?: string } | null;
  const code = String(anyErr?.code || '');
  const message = String(anyErr?.message || '');
  return (
    code === 'PGRST202' ||
    code === '42883' ||
    /could not find the function|function .* does not exist|schema cache/i.test(message)
  );
}

export function isMissingPaymentReviewSchemaError(error: unknown): boolean {
  const anyErr = error as { message?: string; code?: string } | null;
  const code = String(anyErr?.code || '');
  const message = String(anyErr?.message || '');
  if (code === 'PGRST202' || code === '42883') return true;
  if (/could not find the function|function .* does not exist/i.test(message)) return true;
  if (/column .* does not exist/i.test(message) && REVIEW_SCHEMA_PATTERN.test(message)) {
    return true;
  }
  if (/violates check constraint/i.test(message) && REVIEW_SCHEMA_PATTERN.test(message)) {
    return true;
  }
  return false;
}

export function paymentReviewSchemaMessage(detail?: string): string {
  const suffix = detail ? ` (${detail})` : '';
  return `Manual payment review schema is not applied. Apply ${PAYMENT_REVIEW_MIGRATION} first.${suffix}`;
}

export interface ApproveOrderPaymentResult {
  tran_id: string;
  payment_status: 'PAID';
  order_status: string;
  is_paid: true;
  already_paid: boolean;
  message: string;
}

function statusCodeForRpcError(message: string): number {
  if (/not found/i.test(message)) return 404;
  if (/insufficient stock|cannot be approved|cancelled/i.test(message)) return 409;
  return 500;
}

/**
 * Marks an order paid exactly once, deducts stock atomically (RPC locks the
 * order + variant rows), and moves fulfillment to PROCESSING.
 *
 * Preferred path uses public.approve_order_payment (see migration
 * 20261228000000_manual_payment_review_flow.sql). A best-effort TypeScript
 * fallback keeps older databases functional if only the RPC is missing.
 */
export async function approveOrderPayment(input: {
  orderId: string;
  tranId?: string;
  confirmedBy?: string | null;
  note?: string | null;
}): Promise<ApproveOrderPaymentResult> {
  const confirmedBy = input.confirmedBy || null;
  const note = String(input.note || '').trim().slice(0, 500) || null;

  const { data: rpcData, error: rpcError } = await supabaseAdmin.rpc('approve_order_payment', {
    p_order_id: input.orderId,
    p_confirmed_by: confirmedBy,
    p_note: note,
  });

  if (!rpcError) {
    const row = (Array.isArray(rpcData) ? rpcData[0] : rpcData) as
      | {
          tran_id?: string;
          payment_status?: string;
          order_status?: string;
          already_paid?: boolean;
        }
      | null;
    const alreadyPaid = Boolean(row?.already_paid);
    if (!alreadyPaid) {
      queueOrderStatusNotification({
        orderId: input.orderId,
        tranId: row?.tran_id || input.tranId || null,
        stage: 'PAID',
      });
    }
    return {
      tran_id: row?.tran_id || input.tranId || '',
      payment_status: 'PAID',
      order_status: row?.order_status || 'PROCESSING',
      is_paid: true,
      already_paid: alreadyPaid,
      message: alreadyPaid
        ? 'Order already marked PAID'
        : 'Payment approved. Order moved to PROCESSING and stock deducted.',
    };
  }

  if (!isMissingPaymentReviewFunctionError(rpcError)) {
    const message = rpcError.message || 'Failed to approve payment';
    throw new PaymentReviewError(message, statusCodeForRpcError(message));
  }

  // Fallback: no approve_order_payment RPC available.
  const { data: order, error: fetchError } = await supabaseAdmin
    .from('orders')
    .select('id, tran_id, payment_status, order_status, stock_deducted_at')
    .eq('id', input.orderId)
    .maybeSingle();

  if (fetchError) {
    if (isMissingPaymentReviewSchemaError(fetchError)) {
      throw new PaymentReviewError(paymentReviewSchemaMessage(fetchError.message), 500);
    }
    throw new PaymentReviewError(fetchError.message, 500);
  }
  if (!order) {
    throw new PaymentReviewError('Order not found', 404);
  }
  if (order.payment_status === 'PAID') {
    return {
      tran_id: order.tran_id,
      payment_status: 'PAID',
      order_status: order.order_status || 'PROCESSING',
      is_paid: true,
      already_paid: true,
      message: 'Order already marked PAID',
    };
  }
  if (order.order_status === 'CANCELLED') {
    throw new PaymentReviewError('Cancelled orders cannot be approved', 409);
  }

  // Stock may already be reserved by the pending-order KHQR flow; only deduct
  // when this order has not been reserved yet.
  if (!order.stock_deducted_at) {
    const { error: stockError } = await supabaseAdmin.rpc('deduct_variant_stock', {
      p_order_id: order.id,
    });
    if (stockError) {
      throw new PaymentReviewError(`Stock deduction failed: ${stockError.message}`, 409);
    }
  }

  const now = new Date().toISOString();
  const baseUpdate: Record<string, unknown> = {
    payment_status: 'PAID',
    order_status: 'PROCESSING',
  };
  const reviewUpdate: Record<string, unknown> = {
    ...baseUpdate,
    payment_confirmed_at: now,
    payment_confirmed_by: confirmedBy,
    payment_note: note || 'Manually approved (funds confirmed)',
    payment_reviewed_at: now,
    payment_reviewed_by: confirmedBy,
    payment_rejection_reason: null,
    stock_deducted_at: now,
  };

  let updateResult = await supabaseAdmin
    .from('orders')
    .update(reviewUpdate)
    .eq('id', order.id)
    .select('id, tran_id, payment_status, order_status')
    .single();

  if (updateResult.error && isMissingPaymentReviewSchemaError(updateResult.error)) {
    updateResult = await supabaseAdmin
      .from('orders')
      .update(baseUpdate)
      .eq('id', order.id)
      .select('id, tran_id, payment_status, order_status')
      .single();
  }

  if (updateResult.error) {
    // Avoid losing stock if the order update failed after deduction.
    await supabaseAdmin
      .rpc('restore_variant_stock', { p_order_id: order.id })
      .then(() => undefined, () => undefined);
    if (isMissingPaymentReviewSchemaError(updateResult.error)) {
      throw new PaymentReviewError(
        paymentReviewSchemaMessage(updateResult.error.message),
        500
      );
    }
    throw new PaymentReviewError(updateResult.error.message, 500);
  }

  const approvedTranId = updateResult.data?.tran_id || order.tran_id;
  queueOrderStatusNotification({
    orderId: order.id,
    tranId: approvedTranId,
    stage: 'PAID',
  });

  return {
    tran_id: approvedTranId,
    payment_status: 'PAID',
    order_status: updateResult.data?.order_status || 'PROCESSING',
    is_paid: true,
    already_paid: false,
    message: 'Payment approved. Order moved to PROCESSING and stock deducted.',
  };
}
