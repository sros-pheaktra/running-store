import crypto from 'crypto';
import { supabaseAdmin } from '../config/supabase';

export interface TelegramInitUser {
  id: number;
  first_name: string;
  last_name?: string;
  username?: string;
  photo_url?: string;
  language_code?: string;
}

/**
 * Validates Telegram Mini App `initData` per official docs.
 * Supports both the classic HMAC-SHA256 `hash` (bot-launched mini apps) and the
 * newer Ed25519 `signature` (third-party validation).
 * Docs: https://core.telegram.org/bots/webapps#validating-data-received-via-the-mini-app
 */
export function verifyTelegramInitData(
  initData: string,
  botToken: string,
  maxAgeSeconds = 24 * 60 * 60
): TelegramInitUser | null {
  if (!initData || !botToken) return null;

  const params = new URLSearchParams(initData);
  const hash = params.get('hash');
  const signature = params.get('signature');
  if (!hash && !signature) return null;

  const authDate = Number(params.get('auth_date'));
  const nowSeconds = Math.floor(Date.now() / 1000);
  if (!Number.isFinite(authDate) || authDate <= 0) return null;
  if (nowSeconds - authDate > maxAgeSeconds || authDate > nowSeconds + 60) return null;

  let telegramUser: TelegramInitUser;
  try {
    telegramUser = JSON.parse(params.get('user') || '');
    if (!telegramUser || !Number.isFinite(Number(telegramUser.id)) || !telegramUser.first_name) {
      return null;
    }
    telegramUser.id = Number(telegramUser.id);
  } catch {
    return null;
  }

  const dataCheckString = [...params.entries()]
    .filter(([key]) => key !== 'hash' && key !== 'signature')
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
    .map(([key, value]) => `${key}=${value}`)
    .join('\n');

  let valid = false;

  if (hash) {
    const expected = crypto
      .createHmac('sha256', botToken)
      .update(dataCheckString)
      .digest('hex');
    const provided = Buffer.from(hash, 'hex');
    const expectedBuf = Buffer.from(expected, 'hex');
    if (provided.length === expectedBuf.length && crypto.timingSafeEqual(provided, expectedBuf)) {
      valid = true;
    }
  }

  if (!valid && signature) {
    try {
      // secret_key = HMAC_SHA256("WebAppData", bot_token); Ed25519 public key derived from it.
      const secretKey = crypto
        .createHmac('sha256', Buffer.from('WebAppData'))
        .update(botToken)
        .digest();
      const pkcs8Prefix = Buffer.from('302e020100300506032b657004220420', 'hex');
      const privateKey = crypto.createPrivateKey({
        key: Buffer.concat([pkcs8Prefix, secretKey]),
        format: 'der',
        type: 'pkcs8',
      });
      const publicKey = crypto.createPublicKey(privateKey);
      valid = crypto.verify(
        null,
        Buffer.from(dataCheckString),
        publicKey,
        Buffer.from(signature, 'hex')
      );
    } catch {
      valid = false;
    }
  }

  return valid ? telegramUser : null;
}

/**
 * Maps a verified Telegram user to a Supabase Auth user and returns a one-time
 * magic-link token hash that the Mini App exchanges for a real Supabase session.
 */
export async function authenticateTelegramInitData(initData: string) {
  const botToken = process.env.TELEGRAM_BOT_TOKEN || '';
  if (!botToken) {
    throw new Error('TELEGRAM_BOT_TOKEN is not configured on the server');
  }

  const maxAgeSeconds = Number(process.env.TELEGRAM_AUTH_MAX_AGE_SECONDS) || 24 * 60 * 60;
  const tgUser = verifyTelegramInitData(initData, botToken, maxAgeSeconds);
  if (!tgUser) {
    throw new Error('Invalid or expired Telegram Mini App data');
  }

  const email = `tg${tgUser.id}@telegram.local`;
  const fullName = [tgUser.first_name, tgUser.last_name].filter(Boolean).join(' ').trim();
  const metadata = {
    full_name: fullName || tgUser.first_name,
    telegram_id: tgUser.id,
    telegram_username: tgUser.username || null,
    telegram_photo_url: tgUser.photo_url || null,
  };

  // Generate a magic link for the linked email. If GoTrue requires the user to
  // exist first, create it and retry.
  let linkResult = await supabaseAdmin.auth.admin.generateLink({
    type: 'magiclink',
    email,
    options: { data: metadata },
  });

  if (linkResult.error && /not found|does not exist|404/i.test(linkResult.error.message || '')) {
    const { error: createError } = await supabaseAdmin.auth.admin.createUser({
      email,
      password: crypto.randomBytes(32).toString('hex'),
      email_confirm: true,
      user_metadata: metadata,
      app_metadata: { role: 'customer' },
    });
    if (createError) throw new Error(createError.message);
    linkResult = await supabaseAdmin.auth.admin.generateLink({
      type: 'magiclink',
      email,
      options: { data: metadata },
    });
  }

  const linkData = linkResult.data;
  if (linkResult.error || !linkData?.properties?.hashed_token || !linkData.user) {
    throw new Error(linkResult.error?.message || 'Could not create Telegram session');
  }

  // Refresh Telegram metadata on every login while never elevating roles.
  const existingUser = linkData.user;
  const currentRole = String(existingUser.app_metadata?.role || 'customer').toLowerCase();
  const safeRole = currentRole === 'admin' || currentRole === 'staff' ? currentRole : 'customer';
  const { data: updated, error: updateError } = await supabaseAdmin.auth.admin.updateUserById(
    existingUser.id,
    {
      user_metadata: { ...(existingUser.user_metadata || {}), ...metadata },
      app_metadata: { ...(existingUser.app_metadata || {}), role: safeRole },
    }
  );
  if (updateError || !updated.user) {
    throw new Error(updateError?.message || 'Could not update Telegram user');
  }
  const user = updated.user;

  return {
    token_hash: linkData.properties.hashed_token,
    user: {
      id: user.id,
      email: user.email,
      full_name: fullName,
      telegram_id: tgUser.id,
      username: tgUser.username || null,
    },
  };
}
