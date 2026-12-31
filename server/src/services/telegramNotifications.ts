import { supabaseAdmin } from '../config/supabase';
import { getTelegramBotHealth } from './telegramHealth';

export type OrderNotificationStage = 'PENDING' | 'PAID' | 'SHIPPED' | 'DELIVERED';

const TELEGRAM_API_BASE = 'https://api.telegram.org';
const REQUEST_TIMEOUT_MS = 8000;

function getClientOrigin(): string {
  const configured = (process.env.CLIENT_URL || 'https://glit.store')
    .split(',')
    .map((origin) => origin.trim().replace(/\/+$/, ''))
    .filter(Boolean);
  return configured[0] || 'https://glit.store';
}

async function getBotUsername(): Promise<string | null> {
  const envUsername = (process.env.TELEGRAM_BOT_USERNAME || '')
    .trim()
    .replace(/^@+/, '');
  if (envUsername) return envUsername;

  try {
    const health = await getTelegramBotHealth();
    return health.username || null;
  } catch {
    return null;
  }
}

function extractTelegramId(user: any): string | null {
  const metadata = user?.user_metadata || {};
  const raw = metadata.telegram_id ?? metadata.telegramId;
  if (raw !== undefined && raw !== null) {
    const digits = String(raw).trim();
    if (/^\d+$/.test(digits)) return digits;
  }

  const email = String(user?.email || '')
    .trim()
    .toLowerCase();
  const match =
    /^(\d+)@glit\.store$/.exec(email) || /^tg(\d+)@telegram\.local$/.exec(email);
  return match ? match[1] : null;
}

function buildOrderMessage(stage: OrderNotificationStage, tranId: string): string {
  if (stage === 'PENDING') {
    return `Order #${tranId} has been placed. Complete your Bakong KHQR payment so we can prepare your Glit gear.`;
  }
  if (stage === 'PAID') {
    return `Payment verified for order #${tranId}. Your Glit gear is now being prepared for delivery.`;
  }
  if (stage === 'SHIPPED') {
    return `Order #${tranId} is on the way. Your Glit gear has been handed to our delivery partner.`;
  }
  return `Order #${tranId} has been delivered. Enjoy your run!`;
}

async function sendTelegramMessage(
  chatId: string,
  text: string,
  replyMarkup?: Record<string, unknown>
): Promise<{ ok: boolean; error?: string }> {
  const token = (process.env.TELEGRAM_BOT_TOKEN || '').trim();
  if (!token) return { ok: false, error: 'Telegram bot token is not configured' };

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  try {
    const response = await fetch(`${TELEGRAM_API_BASE}/bot${token}/sendMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        chat_id: chatId,
        text,
        disable_web_page_preview: false,
        ...(replyMarkup ? { reply_markup: replyMarkup } : {}),
      }),
      signal: controller.signal,
    });
    const payload: any = await response.json().catch(() => null);
    if (!response.ok || !payload?.ok) {
      return {
        ok: false,
        error: payload?.description || `Telegram API responded with ${response.status}`,
      };
    }
    return { ok: true };
  } catch (err: any) {
    return { ok: false, error: err?.message || 'Telegram request failed' };
  } finally {
    clearTimeout(timer);
  }
}

export async function notifyOrderStatus(input: {
  orderId?: string | null;
  tranId?: string | null;
  userId?: string | null;
  stage: OrderNotificationStage;
}): Promise<{ ok: boolean; skipped?: boolean; error?: string }> {
  try {
    let tranId = (input.tranId || '').trim();
    let userId = input.userId || null;

    if (input.orderId && (!tranId || !userId)) {
      const { data: order, error } = await supabaseAdmin
        .from('orders')
        .select('tran_id, user_id')
        .eq('id', input.orderId)
        .maybeSingle();
      if (error || !order) {
        return { ok: false, skipped: true, error: 'Order not found for notification' };
      }
      tranId = tranId || order.tran_id;
      userId = userId || order.user_id;
    }

    if (!tranId || !userId) {
      return { ok: false, skipped: true, error: 'Order is not linked to a customer account' };
    }

    const { data: authUser, error: userError } =
      await supabaseAdmin.auth.admin.getUserById(userId);
    if (userError || !authUser?.user) {
      return { ok: false, skipped: true, error: 'Customer account not found' };
    }

    const telegramId = extractTelegramId(authUser.user);
    if (!telegramId) {
      // Web-only customers have no Telegram chat to notify.
      return { ok: false, skipped: true };
    }

    const clientOrigin = getClientOrigin();
    const clientOrderUrl = `${clientOrigin}/account?order=${encodeURIComponent(tranId)}`;
    const botUsername = await getBotUsername();
    const miniAppOrderUrl = botUsername
      ? `https://t.me/${botUsername}?startapp=order_${encodeURIComponent(tranId)}`
      : null;
    const buttonUrl = miniAppOrderUrl || clientOrderUrl;

    const text = buildOrderMessage(input.stage, tranId);
    const result = await sendTelegramMessage(telegramId, text, {
      inline_keyboard: [[{ text: 'Track your order', url: buttonUrl }]],
    });

    if (!result.ok) {
      console.warn(
        `Telegram order notification (${input.stage}) failed for ${tranId}: ${result.error}`
      );
    }
    return result;
  } catch (err: any) {
    const message = err?.message || 'Telegram order notification failed';
    console.warn('Telegram order notification error:', message);
    return { ok: false, error: message };
  }
}

/** Fire-and-forget wrapper so notification failures never block order updates. */
export function queueOrderStatusNotification(input: {
  orderId?: string | null;
  tranId?: string | null;
  userId?: string | null;
  stage: OrderNotificationStage;
}): void {
  void notifyOrderStatus(input);
}
