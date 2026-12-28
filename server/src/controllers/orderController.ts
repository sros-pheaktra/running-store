import { Request, Response } from 'express';
import { supabaseAdmin } from '../config/supabase';
import { AuthenticatedRequest } from '../middleware/authMiddleware';
import { isMissingPaymentReviewSchemaError } from '../services/paymentReview';

const CUSTOMER_ORDER_SELECT_BASE = `
  id,
  tran_id,
  customer_name,
  customer_phone,
  shipping_address,
  shipping_lat,
  shipping_lng,
  map_url,
  shipping_fee,
  total_amount,
  payment_status,
  order_status,
  created_at,
  items:order_items(
    id,
    product_name_snapshot,
    variant_snapshot,
    quantity,
    unit_price
  )
`;

const CUSTOMER_ORDER_SELECT = `
  id,
  tran_id,
  customer_name,
  customer_phone,
  shipping_address,
  shipping_lat,
  shipping_lng,
  map_url,
  shipping_fee,
  total_amount,
  currency,
  payment_status,
  payment_provider,
  payment_reference,
  payment_proof_url,
  payment_payer_name,
  payment_bank_name,
  payment_bank_note,
  payment_submitted_at,
  payment_rejection_reason,
  payment_reviewed_at,
  payment_confirmed_at,
  order_status,
  created_at,
  items:order_items(
    id,
    product_name_snapshot,
    variant_snapshot,
    quantity,
    unit_price
  )
`;

export async function listMyOrders(req: AuthenticatedRequest, res: Response) {
  try {
    if (!req.user?.id) {
      return res.status(401).json({ success: false, message: 'Authentication required' });
    }

    const first = await supabaseAdmin
      .from('orders')
      .select(CUSTOMER_ORDER_SELECT)
      .eq('user_id', req.user.id)
      .order('created_at', { ascending: false });

    let data: any = first.data;
    let error: any = first.error;

    if (error && isMissingPaymentReviewSchemaError(error)) {
      const retry = await supabaseAdmin
        .from('orders')
        .select(CUSTOMER_ORDER_SELECT_BASE)
        .eq('user_id', req.user.id)
        .order('created_at', { ascending: false });
      data = retry.data;
      error = retry.error;
    }

    if (error) throw new Error(error.message);

    return res.json({ success: true, data: data || [] });
  } catch (err: any) {
    console.error('List customer orders error:', err);
    return res.status(500).json({ success: false, message: err.message });
  }
}

export async function getOrderByTranId(req: Request, res: Response) {
  try {
    const { tranId } = req.params;

    const first = await supabaseAdmin
      .from('orders')
      .select(CUSTOMER_ORDER_SELECT)
      .eq('tran_id', tranId)
      .maybeSingle();

    let data: any = first.data;
    let error: any = first.error;

    if (error && isMissingPaymentReviewSchemaError(error)) {
      const retry = await supabaseAdmin
        .from('orders')
        .select(CUSTOMER_ORDER_SELECT_BASE)
        .eq('tran_id', tranId)
        .maybeSingle();
      data = retry.data;
      error = retry.error;
    }

    if (error || !data) {
      return res.status(404).json({ success: false, message: 'Order not found' });
    }

    return res.json({ success: true, data });
  } catch (err: any) {
    return res.status(500).json({ success: false, message: err.message });
  }
}
