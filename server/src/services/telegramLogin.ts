import crypto from 'crypto';
import { issueTelegramSession, type TelegramInitUser } from './telegramAuth';
import { getTelegramBotHealth } from './telegramHealth';

const TELEGRAM_API_BASE = 'https://api.telegram.org';
const LOGIN_TTL_MS = 10 * 60 * 1000;
const CONFIRMED_TTL_MS = 2 * 60 * 1000;
const MAX_PENDING_LOGINS = 5000;

type LoginStatus = 'pending' | 'processing' | 'confirmed' | 'expired';

interface PendingLogin {
  token: string;
  status: LoginStatus;
  createdAt: number;
  expiresAt: number;
  confirmedAt?: number;
  tokenHash?: string;
  telegramId?: number;
  returnTo?: string | null;
}

const pendingLogins = new Map<string, PendingLogin>();

function getBotToken(): string {
  return (process.env.TELEGRAM_BOT_TOKEN || '').trim();
}

function prunePendingLogins(now = Date.now()) {
  for (const [token, entry] of pendingLogins) {
    const expiry =
      entry.status === 'confirmed'
        ? (entry.confirmedAt || entry.createdAt) + CONFIRMED_TTL_MS
        : entry.expiresAt;
    if (now > expiry) {
      pendingLogins.delete(token);
    }
  }
}

async function sendTelegramMessage(
  chatId: number,
  text: string,
  replyMarkup?: { inline_keyboard: Array<Array<{ text: string; url: string }>> }
) {
  const token = getBotToken();
  if (!token) return;
  try {
    await fetch(`${TELEGRAM_API_BASE}/bot${token}/sendMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        chat_id: chatId,
        text,
        parse_mode: 'HTML',
        disable_web_page_preview: true,
        ...(replyMarkup ? { reply_markup: replyMarkup } : {}),
      }),
    });
  } catch {
    // Best-effort confirmation; log in was already processed server-side.
  }
}

function getClientOrigin(): string {
  const configured = (process.env.CLIENT_URL || 'https://glit.store')
    .split(',')
    .map((origin) => origin.trim().replace(/\/+$/, ''))
    .filter(Boolean);
  return configured[0] || 'https://glit.store';
}

function normalizeReturnTo(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 500) return null;
  if (!trimmed.startsWith('/') || trimmed.startsWith('//')) return null;
  if (/[\u0000-\u001f\u007f\\]/.test(trimmed)) return null;

  try {
    const base = 'https://glit.invalid';
    const parsed = new URL(trimmed, base);
    if (parsed.origin !== base) return null;
    return `${parsed.pathname}${parsed.search}${parsed.hash}`;
  } catch {
    return null;
  }
}

function resolveReturnUrl(returnTo?: string | null): string {
  const origin = getClientOrigin();
  const safePath = normalizeReturnTo(returnTo);
  return safePath ? `${origin}${safePath}` : origin;
}

async function resolveBotUsername(): Promise<string | null> {
  const envUsername = (process.env.TELEGRAM_BOT_USERNAME || '')
    .trim()
    .replace(/^@+/, '');
  if (envUsername) return envUsername;
  const health = await getTelegramBotHealth();
  return health.username || null;
}

/**
 * Starts a bot deep-link login. The user opens the returned `t.me` link in
 * Telegram, which lets them pick/switch to whichever Telegram account they
 * want instead of being stuck with the legacy Login Widget's browser session.
 */
export async function createTelegramBotLogin(returnTo?: string | null) {
  const token = getBotToken();
  if (!token) {
    throw new Error('Telegram login is not configured (missing TELEGRAM_BOT_TOKEN)');
  }
  const botUsername = await resolveBotUsername();
  if (!botUsername) {
    throw new Error('Telegram bot username is not configured');
  }

  prunePendingLogins();
  while (pendingLogins.size >= MAX_PENDING_LOGINS) {
    const oldestKey = pendingLogins.keys().next().value as string | undefined;
    if (!oldestKey) break;
    pendingLogins.delete(oldestKey);
  }

  const loginToken = crypto.randomBytes(18).toString('base64url');
  pendingLogins.set(loginToken, {
    token: loginToken,
    status: 'pending',
    createdAt: Date.now(),
    expiresAt: Date.now() + LOGIN_TTL_MS,
    returnTo: normalizeReturnTo(returnTo),
  });

  return {
    token: loginToken,
    deep_link: `https://t.me/${botUsername}?start=${encodeURIComponent(
      `login_${loginToken}`
    )}`,
    bot_username: botUsername,
    expires_in: Math.floor(LOGIN_TTL_MS / 1000),
  };
}

export function getTelegramBotLoginStatus(token: string) {
  const entry = pendingLogins.get(token);
  if (!entry) return { status: 'expired' as const };

  const now = Date.now();
  if (entry.status === 'pending' || entry.status === 'processing') {
    if (now > entry.expiresAt) {
      pendingLogins.delete(token);
      return { status: 'expired' as const };
    }
    return { status: 'pending' as const };
  }

  const confirmedAt = entry.confirmedAt || entry.createdAt;
  if (!entry.tokenHash || now - confirmedAt > CONFIRMED_TTL_MS) {
    pendingLogins.delete(token);
    return { status: 'expired' as const };
  }

  const tokenHash = entry.tokenHash;
  // One-time delivery: a status poll can consume the Supabase token only once.
  pendingLogins.delete(token);
  return { status: 'confirmed' as const, token_hash: tokenHash };
}

/**
 * Processes a Telegram bot update. Only `/start login_<token>` deep links are
 * handled for web login; other bot updates are ignored.
 */
export async function handleTelegramUpdate(update: any) {
  const message = update?.message;
  if (!message || message.chat?.type !== 'private') return;

  const text = String(message.text || '').trim();
  const match = /^\/start(?:@\w+)?(?:\s+(\S+))?/i.exec(text);
  const payload = match?.[1] || '';
  if (!payload.startsWith('login_')) return;

  const chatId = Number(message.chat?.id);
  if (!Number.isFinite(chatId)) return;

  const from = message.from;
  const loginToken = payload.slice('login_'.length);
  const entry = pendingLogins.get(loginToken);
  const now = Date.now();

  if (
    !entry ||
    entry.status !== 'pending' ||
    now > entry.expiresAt ||
    !from ||
    !Number.isFinite(Number(from.id))
  ) {
    await sendTelegramMessage(
      chatId,
      'This Glit sign-in link is invalid or has expired. Please request a new link on the website.'
    );
    return;
  }

  entry.status = 'processing';

  const tgUser: TelegramInitUser = {
    id: Number(from.id),
    first_name: String(from.first_name || 'Telegram user'),
    last_name: from.last_name ? String(from.last_name) : undefined,
    username: from.username ? String(from.username) : undefined,
  };

  try {
    const result = await issueTelegramSession(tgUser);
    entry.status = 'confirmed';
    entry.tokenHash = result.token_hash;
    entry.confirmedAt = Date.now();
    entry.telegramId = tgUser.id;
    await sendTelegramMessage(
      chatId,
      [
        '✅ <b>Signed in to Glit Store</b>',
        '',
        'Your Telegram login is confirmed. Tap below to return to the website where you left off.',
      ].join('\n'),
      {
        inline_keyboard: [
          [
            {
              text: '↩️ Open Glit Store',
              url: resolveReturnUrl(entry.returnTo),
            },
          ],
        ],
      }
    );
  } catch (err: any) {
    entry.status = 'pending';
    entry.expiresAt = Date.now() + 60 * 1000;
    console.error('Telegram bot login failed:', err?.message || err);
    await sendTelegramMessage(
      chatId,
      'Could not sign in to Glit. Please try again from the website.'
    );
  }
}

let pollingStarted = false;

/**
 * Long-polls Telegram getUpdates so the deep-link login works without
 * requiring a public webhook. If a webhook is already configured for the bot,
 * updates are expected at POST /api/webhooks/telegram instead and polling is
 * skipped to avoid Telegram's 409 conflict.
 */
export async function startTelegramBotLoginPolling() {
  if (pollingStarted) return;
  const token = getBotToken();
  if (!token) return;
  pollingStarted = true;

  try {
    const infoRes = await fetch(`${TELEGRAM_API_BASE}/bot${token}/getWebhookInfo`);
    const info = await infoRes.json().catch(() => null);
    if (info?.ok && info?.result?.url) {
      console.warn(
        'Telegram bot webhook is configured; bot-login polling is skipped. Point the webhook at /api/webhooks/telegram.'
      );
      return;
    }
  } catch {
    // Network hiccup: still attempt polling below.
  }

  const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
  let offset = 0;

  void (async () => {
    while (true) {
      try {
        const response = await fetch(`${TELEGRAM_API_BASE}/bot${token}/getUpdates`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            offset,
            timeout: 25,
            allowed_updates: ['message'],
          }),
        });
        const body = await response.json().catch(() => null);

        if (!response.ok || !body?.ok) {
          if (response.status === 409) {
            console.warn(
              'Telegram getUpdates conflict: another poller or webhook is using this bot.'
            );
          }
          await sleep(5000);
          continue;
        }

        for (const update of body.result || []) {
          if (typeof update?.update_id === 'number' && update.update_id >= offset) {
            offset = update.update_id + 1;
          }
          try {
            await handleTelegramUpdate(update);
          } catch (err: any) {
            console.warn('Telegram update handler error:', err?.message || err);
          }
        }
      } catch (err: any) {
        console.warn('Telegram bot polling error:', err?.message || err);
        await sleep(5000);
      }
    }
  })();
}
