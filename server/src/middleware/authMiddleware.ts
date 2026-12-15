import { Request, Response, NextFunction } from 'express';
import { supabaseAdmin } from '../config/supabase';

export interface AuthenticatedRequest extends Request {
  user?: {
    id: string;
    email?: string;
    role?: string;
  };
}

async function resolveUser(req: AuthenticatedRequest) {
  const authHeader = req.headers.authorization;
  if (!authHeader?.startsWith('Bearer ')) return null;

  const token = authHeader.slice('Bearer '.length).trim();
  if (!token) return null;

  const { data, error } = await supabaseAdmin.auth.getUser(token);
  if (error || !data.user) return null;

  return {
    id: data.user.id,
    email: data.user.email,
    role: data.user.app_metadata?.role,
  };
}

/**
 * Optional auth middleware for guest or logged-in checkout
 */
export async function optionalAuth(
  req: AuthenticatedRequest,
  _res: Response,
  next: NextFunction
) {
  const user = await resolveUser(req);
  if (user) req.user = user;
  next();
}

/**
 * Strict authentication guard for logged-in customer endpoints
 */
export async function requireAuth(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
) {
  const authHeader = req.headers.authorization;
  if (!authHeader?.startsWith('Bearer ')) {
    return res.status(401).json({ success: false, message: 'Please sign in to continue' });
  }

  const token = authHeader.slice('Bearer '.length).trim();
  const { data, error } = await supabaseAdmin.auth.getUser(token);

  if (error || !data.user) {
    return res.status(401).json({ success: false, message: 'Invalid or expired session' });
  }

  req.user = {
    id: data.user.id,
    email: data.user.email,
    role: data.user.app_metadata?.role,
  };
  next();
}

/**
 * Strict Admin Guard requiring valid JWT + app_metadata.role === 'admin'
 */
export async function requireAdmin(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
) {
  const authHeader = req.headers.authorization;
  if (!authHeader?.startsWith('Bearer ')) {
    return res.status(401).json({ success: false, message: 'Missing authorization token' });
  }

  const token = authHeader.slice('Bearer '.length).trim();
  const { data, error } = await supabaseAdmin.auth.getUser(token);

  if (error || !data.user) {
    return res.status(401).json({ success: false, message: 'Invalid or expired token' });
  }

  if (data.user.app_metadata?.role !== 'admin') {
    return res.status(403).json({ success: false, message: 'Admin privileges required' });
  }

  req.user = {
    id: data.user.id,
    email: data.user.email,
    role: 'admin',
  };
  next();
}