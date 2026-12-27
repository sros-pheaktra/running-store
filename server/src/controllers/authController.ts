import { Request, Response } from 'express';
import { supabaseAdmin } from '../config/supabase';
import { authenticateTelegramInitData } from '../services/telegramAuth';

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE_PATTERN = /^\+?[0-9\s().-]{7,20}$/;

function normalizePhone(raw: string): string {
  return raw.trim().replace(/\s+/g, ' ');
}

/**
 * Registers a customer account via Supabase Auth.
 * Email confirmation is auto-approved because this storefront does not depend on
 * an external SMTP provider; customers can sign in immediately after registering.
 */
export async function registerCustomer(req: Request, res: Response) {
  try {
    const email = String(req.body?.email || '').trim().toLowerCase();
    const password = String(req.body?.password || '');
    const fullName = String(req.body?.full_name || '').trim();
    const phone = normalizePhone(String(req.body?.phone || ''));

    if (!EMAIL_PATTERN.test(email)) {
      return res.status(400).json({ success: false, message: 'Please enter a valid email address.' });
    }
    const phoneDigits = phone.replace(/\D/g, '');
    if (!phone || !PHONE_PATTERN.test(phone) || phoneDigits.length < 7) {
      return res.status(400).json({
        success: false,
        message: 'Please enter a valid phone number (for example 012 345 678 or +855 12 345 678).',
      });
    }
    if (password.length < 8) {
      return res.status(400).json({
        success: false,
        message: 'Password must be at least 8 characters long.',
      });
    }

    const { data, error } = await supabaseAdmin.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: {
        ...(fullName ? { full_name: fullName } : {}),
        phone,
      },
      app_metadata: { role: 'customer' },
    });

    if (error || !data.user) {
      const message = /already|registered|exists/i.test(error?.message || '')
        ? 'An account with this email already exists. Please sign in instead.'
        : error?.message || 'Could not create your account.';
      return res.status(400).json({ success: false, message });
    }

    return res.status(201).json({
      success: true,
      data: {
        id: data.user.id,
        email: data.user.email,
      },
    });
  } catch (err: any) {
    console.error('Customer registration error:', err);
    return res.status(500).json({ success: false, message: err.message || 'Registration failed' });
  }
}

/**
 * Verifies Telegram Mini App initData and returns a one-time Supabase token_hash
 * that the client exchanges via supabase.auth.verifyOtp({ type: 'magiclink' }).
 */
export async function telegramAuthenticate(req: Request, res: Response) {
  try {
    const initData = String(req.body?.initData || '');
    if (!initData) {
      return res.status(400).json({ success: false, message: 'initData is required' });
    }
    if (!process.env.TELEGRAM_BOT_TOKEN) {
      return res.status(503).json({
        success: false,
        message: 'Telegram Mini App is not configured (missing TELEGRAM_BOT_TOKEN)',
      });
    }

    const result = await authenticateTelegramInitData(initData);
    return res.json({ success: true, data: result });
  } catch (err: any) {
    const message = String(err?.message || 'Telegram authentication failed');
    const status = /invalid or expired/i.test(message) ? 401 : 500;
    return res.status(status).json({ success: false, message });
  }
}
