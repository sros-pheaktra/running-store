import { Request, Response } from 'express';
import { randomUUID } from 'crypto';
import { supabaseAdmin } from '../config/supabase';
import {
  authenticateTelegramInitData,
  authenticateTelegramWebLogin,
} from '../services/telegramAuth';
import { getTelegramBotHealth } from '../services/telegramHealth';
import {
  createTelegramBotLogin,
  getTelegramBotLoginStatus,
  handleTelegramUpdate,
} from '../services/telegramLogin';
import { AuthenticatedRequest } from '../middleware/authMiddleware';
import {
  getReceiptEmailFromMetadata,
  getTelegramUsernameFromUser,
  isSyntheticTelegramEmail,
  isValidEmail,
  normalizeReceiptEmail,
} from '../services/userIdentity';

const PHONE_PATTERN = /^\+?[0-9\s().-]{7,20}$/;
const MAX_ADDRESSES = 10;

function normalizePhone(raw: string): string {
  return raw.trim().replace(/\s+/g, ' ');
}

function sanitizeAddresses(raw: unknown) {
  if (!Array.isArray(raw)) return null;
  const sanitized = raw
    .slice(0, MAX_ADDRESSES)
    .map((entry) => {
      if (!entry || typeof entry !== 'object') return null;
      const item = entry as Record<string, unknown>;
      const address = String(item.address ?? '').trim().slice(0, 500);
      if (!address) return null;
      const phone = normalizePhone(String(item.phone ?? '')).slice(0, 40);
      const rawId = String(item.id ?? '').trim().slice(0, 80);
      return {
        id: rawId || randomUUID(),
        label: String(item.label ?? '').trim().slice(0, 60) || 'Home',
        recipient_name: String(item.recipient_name ?? '').trim().slice(0, 120),
        phone,
        address,
        city: String(item.city ?? '').trim().slice(0, 120),
        notes: String(item.notes ?? '').trim().slice(0, 500),
        is_default: Boolean(item.is_default),
      };
    })
    .filter((entry): entry is NonNullable<typeof entry> => Boolean(entry));

  const defaultIndex = Math.max(
    0,
    sanitized.findIndex((entry) => entry.is_default)
  );
  return sanitized.map((entry, index) => ({
    ...entry,
    is_default: index === defaultIndex,
  }));
}

function serializeProfile(user: any) {
  const metadata = user?.user_metadata || {};
  const addresses = Array.isArray(metadata.addresses)
    ? sanitizeAddresses(metadata.addresses) || []
    : [];
  return {
    full_name: String(metadata.full_name || metadata.name || '').trim(),
    phone: String(metadata.phone || '').trim(),
    receipt_email: getReceiptEmailFromMetadata(metadata) || '',
    telegram_username: getTelegramUsernameFromUser(user),
    addresses,
  };
}

export async function updateProfile(req: AuthenticatedRequest, res: Response) {
  try {
    const userId = req.user?.id;
    if (!userId) {
      return res.status(401).json({ success: false, message: 'Authentication required' });
    }

    const body = req.body || {};
    const updates: Record<string, unknown> = {};

    if (body.full_name !== undefined) {
      updates.full_name = String(body.full_name ?? '').trim().slice(0, 120);
    }

    if (body.phone !== undefined) {
      const phone = normalizePhone(String(body.phone ?? ''));
      const phoneDigits = phone.replace(/\D/g, '');
      if (phone && (!PHONE_PATTERN.test(phone) || phoneDigits.length < 7)) {
        return res.status(400).json({
          success: false,
          message: 'Please enter a valid phone number (for example 012 345 678 or +855 12 345 678).',
        });
      }
      updates.phone = phone;
    }

    if (body.receipt_email !== undefined || body.receiptEmail !== undefined) {
      const rawEmail = String(body.receipt_email ?? body.receiptEmail ?? '').trim();
      if (!rawEmail) {
        updates.receipt_email = '';
      } else if (
        !isValidEmail(rawEmail) ||
        isSyntheticTelegramEmail(rawEmail) ||
        !normalizeReceiptEmail(rawEmail)
      ) {
        return res.status(400).json({
          success: false,
          message: 'Please enter a valid real email address for receipts, or leave it blank.',
        });
      } else {
        updates.receipt_email = normalizeReceiptEmail(rawEmail);
      }
    }

    if (body.addresses !== undefined) {
      const addresses = sanitizeAddresses(body.addresses);
      if (!addresses) {
        return res.status(400).json({ success: false, message: 'Addresses must be a list.' });
      }
      updates.addresses = addresses;
    }

    if (Object.keys(updates).length === 0) {
      return res.status(400).json({ success: false, message: 'No profile changes provided.' });
    }

    const { data: existing, error: fetchError } = await supabaseAdmin.auth.admin.getUserById(userId);
    if (fetchError || !existing?.user) {
      return res.status(404).json({ success: false, message: 'Account not found.' });
    }

    const nextMetadata = {
      ...(existing.user.user_metadata || {}),
      ...updates,
    };

    const { data: updated, error: updateError } = await supabaseAdmin.auth.admin.updateUserById(
      userId,
      { user_metadata: nextMetadata }
    );
    if (updateError || !updated?.user) {
      return res.status(400).json({
        success: false,
        message: updateError?.message || 'Could not update profile.',
      });
    }

    return res.json({ success: true, data: serializeProfile(updated.user) });
  } catch (err: any) {
    console.error('Update profile error:', err);
    return res.status(500).json({ success: false, message: err.message || 'Could not update profile.' });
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

/**
 * Public Telegram Login Widget configuration for the web Login/Register pages.
 * Returns the bot username only when the bot token is configured.
 */
export async function telegramAuthConfig(_req: Request, res: Response) {
  try {
    const token = (process.env.TELEGRAM_BOT_TOKEN || '').trim();
    if (!token) {
      return res.json({ success: true, data: { enabled: false, bot_username: null } });
    }

    const envUsername = (process.env.TELEGRAM_BOT_USERNAME || '')
      .trim()
      .replace(/^@+/, '');
    const health = await getTelegramBotHealth();
    const botUsername = envUsername || health.username || '';
    return res.json({
      success: true,
      data: {
        enabled: Boolean(botUsername),
        bot_username: botUsername || null,
      },
    });
  } catch (err: any) {
    return res.status(500).json({
      success: false,
      message: err?.message || 'Could not load Telegram configuration',
    });
  }
}

/**
 * Starts a Telegram bot deep-link login so the user can choose any Telegram
 * account, bypassing the legacy Login Widget's sticky browser session.
 */
export async function telegramBotLoginStart(req: Request, res: Response) {
  try {
    const returnTo =
      req.body?.returnTo ?? req.body?.redirect ?? req.query?.returnTo ?? null;
    const result = await createTelegramBotLogin(
      typeof returnTo === 'string' ? returnTo : null
    );
    res.setHeader('Cache-Control', 'no-store');
    return res.json({ success: true, data: result });
  } catch (err: any) {
    return res.status(503).json({
      success: false,
      message: err?.message || 'Could not start Telegram login',
    });
  }
}

/**
 * Polled by the login page. Returns a one-time Supabase token_hash after the
 * user confirms the deep-link login with the Telegram bot.
 */
export async function telegramBotLoginStatus(req: Request, res: Response) {
  const token = String(req.query.token || '').trim();
  res.setHeader('Cache-Control', 'no-store');
  if (!token) {
    return res.status(400).json({ success: false, message: 'Login token is required' });
  }
  const result = getTelegramBotLoginStatus(token);
  return res.json({ success: true, data: result });
}

/**
 * Optional Telegram webhook endpoint (POST /api/webhooks/telegram). Useful in
 * production when a webhook is configured instead of long polling.
 */
export async function telegramWebhook(req: Request, res: Response) {
  const secret = (process.env.TELEGRAM_WEBHOOK_SECRET || '').trim();
  if (secret && req.get('x-telegram-bot-api-secret-token') !== secret) {
    return res.status(401).json({ ok: false });
  }
  try {
    await handleTelegramUpdate(req.body);
  } catch (err: any) {
    console.error('Telegram webhook error:', err?.message || err);
  }
  return res.json({ ok: true });
}

/**
 * Verifies a Telegram Login Widget payload and returns a one-time Supabase
 * token_hash for the same linked Telegram account used by the Mini App.
 */
export async function telegramWebAuthenticate(req: Request, res: Response) {
  try {
    const payload = req.body;
    if (!payload || typeof payload !== 'object' || !payload.id || !payload.hash) {
      return res.status(400).json({
        success: false,
        message: 'Telegram login payload is incomplete',
      });
    }
    if (!process.env.TELEGRAM_BOT_TOKEN) {
      return res.status(503).json({
        success: false,
        message: 'Telegram login is not configured (missing TELEGRAM_BOT_TOKEN)',
      });
    }

    const result = await authenticateTelegramWebLogin(payload);
    return res.json({ success: true, data: result });
  } catch (err: any) {
    const message = String(err?.message || 'Telegram authentication failed');
    const status = /invalid or expired/i.test(message) ? 401 : 500;
    return res.status(status).json({ success: false, message });
  }
}
