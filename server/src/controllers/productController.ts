import { Request, Response } from 'express';
import { supabaseAdmin } from '../config/supabase';

export async function getProducts(req: Request, res: Response) {
  try {
    const { department, category, search } = req.query;

    let query = supabaseAdmin
      .from('products')
      .select('*, variants:product_variants(*)')
      .eq('is_active', true)
      .order('created_at', { ascending: false });

    if (department && typeof department === 'string') {
      query = query.eq('department', department.toUpperCase());
    }

    if (category && typeof category === 'string') {
      query = query.eq('category', category);
    }

    if (search && typeof search === 'string') {
      query = query.ilike('name', `%${search}%`);
    }

    const { data, error } = await query;

    if (error) throw error;

    return res.json({ success: true, data });
  } catch (err: any) {
    return res.status(500).json({ success: false, message: err.message });
  }
}

export async function getProductById(req: Request, res: Response) {
  try {
    const { id } = req.params;

    const { data, error } = await supabaseAdmin
      .from('products')
      .select('*, variants:product_variants(*)')
      .eq('id', id)
      .eq('is_active', true)
      .single();

    if (error || !data) {
      return res.status(404).json({ success: false, message: 'Product not found' });
    }

    return res.json({ success: true, data });
  } catch (err: any) {
    return res.status(500).json({ success: false, message: err.message });
  }
}