export interface TelegramBotHealth {
  configured: boolean;
  status: 'operational' | 'degraded' | 'not_configured';
  username: string | null;
}

const CACHE_TTL_MS = 5 * 60_000;
const REQUEST_TIMEOUT_MS = 2500;

let cached: { value: TelegramBotHealth; expiresAt: number } | null = null;
let inflight: Promise<TelegramBotHealth> | null = null;

async function checkTelegramBot(): Promise<TelegramBotHealth> {
  const token = (process.env.TELEGRAM_BOT_TOKEN || '').trim();
  if (!token) {
    return { configured: false, status: 'not_configured', username: null };
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  try {
    const response = await fetch(`https://api.telegram.org/bot${token}/getMe`, {
      signal: controller.signal,
    });
    const payload: any = await response.json().catch(() => null);
    if (response.ok && payload?.ok && payload?.result) {
      return {
        configured: true,
        status: 'operational',
        username: payload.result.username || null,
      };
    }
    return { configured: true, status: 'degraded', username: null };
  } catch {
    return { configured: true, status: 'degraded', username: null };
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Cached Telegram Bot API check so the admin overview stays lightweight and
 * does not hit Telegram on every realtime refresh.
 */
export async function getTelegramBotHealth(): Promise<TelegramBotHealth> {
  if (cached && cached.expiresAt > Date.now()) return cached.value;

  if (!inflight) {
    inflight = checkTelegramBot()
      .then((value) => {
        cached = { value, expiresAt: Date.now() + CACHE_TTL_MS };
        return value;
      })
      .finally(() => {
        inflight = null;
      });
  }

  return inflight;
}
