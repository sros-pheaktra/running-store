import { Response } from 'express';
import { supabaseAdmin } from '../config/supabase';
import { AuthenticatedRequest } from '../middleware/authMiddleware';

const FIT_VERDICTS = new Set(['small', 'true', 'large']);

export async function listProductReviews(req: AuthenticatedRequest, res: Response) {
  try {
    const { productId } = req.params;
    if (!productId) {
      return res.status(400).json({ success: false, message: 'productId is required' });
    }

    const { data, error } = await supabaseAdmin
      .from('product_reviews')
      .select('id, product_id, user_id, author_name, rating, title, body, fit_verdict, size, color, created_at, updated_at')
      .eq('product_id', productId)
      .order('created_at', { ascending: false });

    if (error) throw new Error(error.message);

    // Never expose other users' UUIDs to the storefront.
    const reviews = (data || []).map((review: any) => ({
      id: review.id,
      product_id: review.product_id,
      author_name: review.author_name,
      rating: review.rating,
      title: review.title,
      body: review.body,
      fit_verdict: review.fit_verdict,
      size: review.size,
      color: review.color,
      created_at: review.created_at,
      updated_at: review.updated_at,
      is_mine: Boolean(req.user?.id && review.user_id === req.user.id),
    }));

    return res.json({ success: true, data: reviews });
  } catch (err: any) {
    console.error('List product reviews error:', err);
    return res.status(500).json({ success: false, message: err.message });
  }
}

export async function createProductReview(req: AuthenticatedRequest, res: Response) {
  try {
    const userId = req.user?.id;
    if (!userId) {
      return res.status(401).json({ success: false, message: 'Please sign in to continue' });
    }

    const { product_id, rating, title, body, fit_verdict = 'true', size, color } = req.body || {};
    const numericRating = Number(rating);
    const cleanTitle = String(title || '').trim();
    const cleanBody = String(body || '').trim();
    const cleanFit = String(fit_verdict || 'true').trim();

    if (!product_id || typeof product_id !== 'string') {
      return res.status(400).json({ success: false, message: 'product_id is required' });
    }
    if (!Number.isInteger(numericRating) || numericRating < 1 || numericRating > 5) {
      return res.status(400).json({ success: false, message: 'Rating must be between 1 and 5' });
    }
    if (cleanTitle.length < 2 || cleanTitle.length > 160) {
      return res.status(400).json({ success: false, message: 'Review title must be 2–160 characters' });
    }
    if (cleanBody.length < 10 || cleanBody.length > 2000) {
      return res.status(400).json({ success: false, message: 'Review must be 10–2000 characters' });
    }
    if (!FIT_VERDICTS.has(cleanFit)) {
      return res.status(400).json({ success: false, message: 'Invalid fit_verdict' });
    }

    // Only allow reviews for real, active products.
    const { data: product, error: productError } = await supabaseAdmin
      .from('products')
      .select('id')
      .eq('id', product_id)
      .eq('is_active', true)
      .single();

    if (productError || !product) {
      return res.status(404).json({ success: false, message: 'Product not found' });
    }

    const metadataName = String(req.user?.user_metadata?.full_name || '').trim();
    const emailPrefix = String(req.user?.email || '').split('@')[0] || 'Runner';
    const authorName = metadataName || emailPrefix.replace(/[._-]+/g, ' ').slice(0, 120);

    // One review per user per product; upsert lets shoppers edit their existing review.
    const { data, error } = await supabaseAdmin
      .from('product_reviews')
      .upsert(
        {
          product_id,
          user_id: userId,
          author_name: authorName,
          rating: numericRating,
          title: cleanTitle,
          body: cleanBody,
          fit_verdict: cleanFit,
          size: size ? String(size).trim().slice(0, 40) : null,
          color: color ? String(color).trim().slice(0, 80) : null,
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'product_id,user_id' }
      )
      .select('id, product_id, author_name, rating, title, body, fit_verdict, size, color, created_at, updated_at')
      .single();

    if (error) {
      if (/product_reviews/i.test(error.message || '') && /relation|does not exist/i.test(error.message || '')) {
        return res.status(503).json({
          success: false,
          message: 'Reviews are unavailable. Apply supabase/migrations/20261225000100_product_reviews.sql first.',
        });
      }
      throw new Error(error.message);
    }

    return res.status(201).json({ success: true, data: { ...data, is_mine: true } });
  } catch (err: any) {
    console.error('Create product review error:', err);
    return res.status(500).json({ success: false, message: err.message });
  }
}
