import { Request, Response } from 'express';
import { supabaseAdmin } from '../config/supabase';
import { AuthenticatedRequest } from '../middleware/authMiddleware';

export async function listMyOrders(req: AuthenticatedRequest, res: Response) {
  try {
    if (!req.user?.id) {
      return res.status(401).json({ success: false, message: 'Authentication required' });
    }

    const { data, error } = await supabaseAdmin
      .from('orders')
      .select(`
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
      `)
      .eq('user_id', req.user.id)
      .order('created_at', { ascending: false });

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

    const { data, error } = await supabaseAdmin
      .from('orders')
      .select(`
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
      `)
      .eq('tran_id', tranId)
      .single();

    if (error || !data) {
      return res.status(404).json({ success: false, message: 'Order not found' });
    }

    return res.json({ success: true, data });
  } catch (err: any) {
    return res.status(500).json({ success: false, message: err.message });
  }
}