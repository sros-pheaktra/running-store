import { Request, Response, NextFunction } from 'express';
import { supabaseAdmin } from '../config/supabase';

export type AppRole = 'admin' | 'staff' | 'customer';

export interface AuthUser {
  id: string;
  email?: string;
  role?: AppRole;
  user_metadata?: Record<string, unknown>;
}

export interface AuthenticatedRequest extends Request {
  user?: AuthUser;
}

/** Normalizes app_metadata.role case-insensitively; anything unknown is a customer. */
export function normalizeRole(raw: unknown): AppRole {
  const value = typeof raw === 'string' ? raw.trim().toLowerCase() : '';
  if (value === 'admin') return 'admin';
  if (value === 'staff') return 'staff';
  return 'customer';
}

async function resolveUser(req: AuthenticatedRequest) {
  const authHeader = req.headers.authorization;
  if (!authHeader?.startsWith('Bearer ')) return null;

  const token = authHeader.slice('Bearer '.length).trim();
  if (!token) return null;

  const { data, error } = await supabaseAdmin.auth.getUser(token);
  if (error || !data.user) return null;
  if (data.user.banned_until && new Date(data.user.banned_until).getTime() > Date.now()) {
    return null;
  }

  return {
    id: data.user.id,
    email: data.user.email,
    role: normalizeRole(data.user.app_metadata?.role),
    user_metadata: data.user.user_metadata,
  };
}

async function authenticate(req: AuthenticatedRequest): Promise<
  | { ok: true; user: AuthUser }
  | { ok: false; status: 401; message: string }
> {
  const authHeader = req.headers.authorization;
  if (!authHeader?.startsWith('Bearer ')) {
    return { ok: false, status: 401, message: 'Missing authorization token' };
  }

  const token = authHeader.slice('Bearer '.length).trim();
  if (!token) {
    return { ok: false, status: 401, message: 'Missing authorization token' };
  }

  const { data, error } = await supabaseAdmin.auth.getUser(token);
  if (error || !data.user) {
    return { ok: false, status: 401, message: 'Invalid or expired token' };
  }
  if (data.user.banned_until && new Date(data.user.banned_until).getTime() > Date.now()) {
    return { ok: false, status: 401, message: 'Account is deactivated' };
  }

  return {
    ok: true,
    user: {
      id: data.user.id,
      email: data.user.email,
      role: normalizeRole(data.user.app_metadata?.role),
      user_metadata: data.user.user_metadata,
    },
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
  const auth = await authenticate(req);
  if (!auth.ok) {
    return res.status(auth.status).json({
      success: false,
      message:
        auth.message === 'Missing authorization token'
          ? 'Please sign in to continue'
          : 'Invalid or expired session',
    });
  }

  req.user = auth.user;
  next();
}

/**
 * Strict Admin guard requiring valid JWT + app_metadata.role === 'admin'
 */
export async function requireAdmin(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
) {
  const auth = await authenticate(req);
  if (!auth.ok) {
    return res.status(auth.status).json({ success: false, message: auth.message });
  }

  if (auth.user.role !== 'admin') {
    return res.status(403).json({ success: false, message: 'Admin privileges required' });
  }

  req.user = auth.user;
  next();
}

/**
 * Staff guard allowing ADMIN or STAFF sessions (blocks CUSTOMER accounts).
 */
export async function requireStaff(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
) {
  const auth = await authenticate(req);
  if (!auth.ok) {
    return res.status(auth.status).json({ success: false, message: auth.message });
  }

  if (auth.user.role !== 'admin' && auth.user.role !== 'staff') {
    return res.status(403).json({ success: false, message: 'Staff privileges required' });
  }

  req.user = auth.user;
  next();
}
