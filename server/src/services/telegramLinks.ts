import { getTelegramBotHealth } from './telegramHealth';

const TELEGRAM_USERNAME_RE = /^[A-Za-z0-9_]+$/;
const STARTAPP_PAYLOAD_RE = /^[A-Za-z0-9_-]+$/;
const MAX_STARTAPP_PAYLOAD_LENGTH = 512;

function normalizeBotUsername(value: unknown): string | null {
  const username = String(value ?? '')
    .trim()
    .replace(/^@+/, '');
  if (!username || !TELEGRAM_USERNAME_RE.test(username)) return null;
  return username;
}

export async function getTelegramBotUsername(): Promise<string | null> {
  const envUsername = normalizeBotUsername(process.env.TELEGRAM_BOT_USERNAME);
  if (envUsername) return envUsername;

  try {
    const health = await getTelegramBotHealth();
    return normalizeBotUsername(health.username);
  } catch {
    return null;
  }
}

/** Builds a t.me Mini App deep link for a validated startapp payload. */
export function buildTelegramMiniAppUrl(
  botUsername: string | null | undefined,
  startappPayload: string
): string | null {
  const username = normalizeBotUsername(botUsername);
  const payload = String(startappPayload ?? '').trim();
  if (!username || !payload) return null;
  if (payload.length > MAX_STARTAPP_PAYLOAD_LENGTH) return null;
  if (!STARTAPP_PAYLOAD_RE.test(payload)) return null;
  return `https://t.me/${username}?startapp=${payload}`;
}

/** Resolves the current bot username and builds a Mini App deep link. */
export async function resolveTelegramMiniAppUrl(
  startappPayload: string
): Promise<string | null> {
  const botUsername = await getTelegramBotUsername();
  return buildTelegramMiniAppUrl(botUsername, startappPayload);
}

/**
 * Encodes an internal app route (path + query + hash) as a startapp payload
 * understood by TelegramShell as `path_<base64url>`.
 */
export function encodeTelegramRoutePayload(route: string): string | null {
  const normalized = String(route ?? '').trim();
  if (!normalized || normalized.length > 2000) return null;
  const encoded = Buffer.from(normalized, 'utf8').toString('base64url');
  const payload = `path_${encoded}`;
  return payload.length <= MAX_STARTAPP_PAYLOAD_LENGTH ? payload : null;
}

export function buildOrderStartappPayload(tranId: string): string | null {
  const clean = String(tranId ?? '').trim();
  if (!clean) return null;
  return STARTAPP_PAYLOAD_RE.test(clean) ? `order_${clean}` : null;
}
