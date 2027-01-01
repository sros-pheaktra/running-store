export const TELEGRAM_USER_FALLBACK = 'Telegram User';

const SYNTHETIC_TELEGRAM_EMAIL_PATTERNS = [
  /^\d+@glit\.store$/i,
  /^tg\d+@telegram\.local$/i,
];

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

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

/** Returns a normalized real email or null. Synthetic Telegram addresses are never accepted. */
export function normalizeReceiptEmail(value: unknown): string | null {
  const email = String(value ?? '').trim().toLowerCase();
  if (!email || isSyntheticTelegramEmail(email) || !EMAIL_PATTERN.test(email)) {
    return null;
  }
  return email;
}

export function isTelegramUser(user: any): boolean {
  if (!user) return false;
  const metadata = user.user_metadata || {};
  return Boolean(
    metadata.telegram_id ||
      metadata.telegramId ||
      metadata.telegram_username ||
      metadata.telegramUsername ||
      isSyntheticTelegramEmail(user.email)
  );
}

export function getTelegramUsernameFromUser(user: any): string | null {
  const metadata = user?.user_metadata || {};
  return (
    formatTelegramUsername(metadata.telegram_username) ||
    formatTelegramUsername(metadata.telegramUsername)
  );
}

export function getTelegramIdentityFromUser(user: any): string | null {
  const username = getTelegramUsernameFromUser(user);
  if (username) return username;
  return isTelegramUser(user) ? TELEGRAM_USER_FALLBACK : null;
}

export function getReceiptEmailFromMetadata(metadata: any): string | null {
  if (!metadata || typeof metadata !== 'object') return null;
  return (
    normalizeReceiptEmail(metadata.receipt_email) ||
    normalizeReceiptEmail(metadata.receiptEmail)
  );
}

export function getSafeAuthEmail(user: any): string | null {
  return normalizeReceiptEmail(user?.email);
}
