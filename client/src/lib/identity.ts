export const TELEGRAM_USER_FALLBACK = 'Telegram User';

const SYNTHETIC_TELEGRAM_EMAIL_PATTERNS = [
  /^\d+@glit\.store$/i,
  /^tg\d+@telegram\.local$/i,
];

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export interface IdentityUserLike {
  email?: string | null;
  user_metadata?: Record<string, unknown> | null;
}

export function isSyntheticTelegramEmail(value: unknown): boolean {
  const email = String(value ?? '').trim();
  if (!email) return false;
  return SYNTHETIC_TELEGRAM_EMAIL_PATTERNS.some((pattern) => pattern.test(email));
}

export function formatTelegramUsername(value: unknown): string | null {
  const raw = String(value ?? '')
    .trim()
    .replace(/^@+/, '')
    .replace(/\s+/g, '');
  if (!raw) return null;
  return `@${raw}`;
}

export function isValidEmail(value: unknown): boolean {
  const email = String(value ?? '').trim();
  return Boolean(email) && EMAIL_PATTERN.test(email);
}

export function normalizeRealEmail(value: unknown): string | null {
  const email = String(value ?? '').trim().toLowerCase();
  if (!email || isSyntheticTelegramEmail(email) || !EMAIL_PATTERN.test(email)) {
    return null;
  }
  return email;
}

export function isTelegramUser(user?: IdentityUserLike | null): boolean {
  if (!user) return false;
  const metadata = user.user_metadata || {};
  return Boolean(
    metadata.telegram_id ||
      metadata.telegramId ||
      metadata.telegram_username ||
      isSyntheticTelegramEmail(user.email)
  );
}

export function getUserTelegramUsername(user?: IdentityUserLike | null): string | null {
  const metadata = user?.user_metadata || {};
  return (
    formatTelegramUsername(metadata.telegram_username) ||
    formatTelegramUsername(metadata.telegramUsername)
  );
}

export function getUserTelegramIdentity(user?: IdentityUserLike | null): string | null {
  const username = getUserTelegramUsername(user);
  if (username) return username;
  return isTelegramUser(user) ? TELEGRAM_USER_FALLBACK : null;
}

export function getUserReceiptEmail(user?: IdentityUserLike | null): string {
  const metadata = user?.user_metadata || {};
  return (
    normalizeRealEmail(metadata.receipt_email) ||
    normalizeRealEmail(metadata.receiptEmail) ||
    ''
  );
}

export function getUserSafeAuthEmail(user?: IdentityUserLike | null): string {
  return normalizeRealEmail(user?.email) || '';
}

export function getUserDisplayName(user?: IdentityUserLike | null): string {
  const metadata = user?.user_metadata || {};
  const fullName = String(metadata.full_name || metadata.name || '').trim();
  if (fullName) return fullName;
  return (
    getUserTelegramIdentity(user) ||
    getUserSafeAuthEmail(user) ||
    TELEGRAM_USER_FALLBACK
  );
}
