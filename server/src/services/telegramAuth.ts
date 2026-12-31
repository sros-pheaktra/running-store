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

  const buildDataCheckString = (entries: Array<[string, string]>) =>
    entries
      .slice()
      .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
      .map(([key, value]) => `${key}=${value}`)
      .join('\n');

  const allEntries = [...params.entries()];
  // Classic hash validation excludes `hash`. Older/newer Telegram clients differ
  // on whether `signature` is included in the hash input, so accept both forms.
  const hashCandidates = [
    buildDataCheckString(allEntries.filter(([key]) => key !== 'hash')),
    buildDataCheckString(
      allEntries.filter(([key]) => key !== 'hash' && key !== 'signature')
    ),
  ];
  // Third-party signature validation excludes both `hash` and `signature`.
  const signatureDataCheckString = buildDataCheckString(
    allEntries.filter(([key]) => key !== 'hash' && key !== 'signature')
  );

  let valid = false;

  if (hash) {
    // Official algorithm:
    // secret_key = HMAC_SHA256(key="WebAppData", message=bot_token)
    // hash = hex(HMAC_SHA256(key=secret_key, message=data_check_string))
    const secretKey = crypto
      .createHmac('sha256', Buffer.from('WebAppData'))
      .update(botToken)
      .digest();
    const provided = Buffer.from(hash, 'hex');
    if (provided.length === 32) {
      for (const dataCheckString of hashCandidates) {
        const expected = crypto
          .createHmac('sha256', secretKey)
          .update(dataCheckString)
          .digest();
        if (expected.length === provided.length && crypto.timingSafeEqual(expected, provided)) {
          valid = true;
          break;
        }
      }
    }
  }

  if (!valid && signature) {
    try {
      // Official third-party validation:
      // data_check_string = "{bot_id}:WebAppData\n" + sorted fields except hash/signature
      // signature = base64url(Ed25519 sign by Telegram's fixed production public key)
      const botId = botToken.split(':')[0];
      if (!/^\d+$/.test(botId)) return null;
      const telegramPublicKeyHex =
        'e7bf03a2fa4602af4580703d88dda5bb59f32ed8b02a56c187fe7d34caed242d';
      const spkiPrefix = Buffer.from('302a300506032b6570032100', 'hex');
      const publicKey = crypto.createPublicKey({
        key: Buffer.concat([spkiPrefix, Buffer.from(telegramPublicKeyHex, 'hex')]),
        format: 'der',
        type: 'spki',
      });
      const signatureData = `${botId}:WebAppData\n${signatureDataCheckString}`;
      valid = crypto.verify(
        null,
        Buffer.from(signatureData),
        publicKey,
        Buffer.from(signature, 'base64url')
      );
    } catch {
      valid = false;
    }
  }

  return valid ? telegramUser : null;
}

/**
 * Validates a Telegram Login Widget payload per official docs.
 * Unlike Mini App initData, the secret key is SHA256(bot_token) and the
 * payload fields are flat (`id`, `first_name`, `username`, `auth_date`, ...).
 * Docs: https://core.telegram.org/widgets/login#checking-authorization
 */
export function verifyTelegramWebLogin(
  payload: unknown,
  botToken: string,
  maxAgeSeconds = 24 * 60 * 60
): TelegramInitUser | null {
  if (!payload || typeof payload !== 'object' || !botToken) return null;

  const entries = Object.entries(payload as Record<string, unknown>).filter(
    (entry): entry is [string, string | number] =>
      typeof entry[1] === 'string' || typeof entry[1] === 'number'
  );
  const fields = new Map(entries.map(([key, value]) => [key, String(value)]));
  const hash = fields.get('hash') || '';
  if (!hash) return null;

  const authDate = Number(fields.get('auth_date'));
  const nowSeconds = Math.floor(Date.now() / 1000);
  if (!Number.isFinite(authDate) || authDate <= 0) return null;
  if (nowSeconds - authDate > maxAgeSeconds || authDate > nowSeconds + 60) return null;

  const id = Number(fields.get('id'));
  const firstName = (fields.get('first_name') || '').trim();
  if (!Number.isFinite(id) || id <= 0 || !firstName) return null;

  const dataCheckString = Array.from(fields.keys())
    .filter((key) => key !== 'hash')
    .sort()
    .map((key) => `${key}=${fields.get(key)}`)
    .join('\n');

  // Official algorithm:
  // secret_key = SHA256(bot_token)
  // hash = hex(HMAC_SHA256(secret_key, data_check_string))
  const secretKey = crypto.createHash('sha256').update(botToken).digest();
  const expected = crypto.createHmac('sha256', secretKey).update(dataCheckString).digest();
  const provided = Buffer.from(hash, 'hex');
  if (provided.length !== expected.length || !crypto.timingSafeEqual(expected, provided)) {
    return null;
  }

  return {
    id,
    first_name: firstName,
    last_name: (fields.get('last_name') || '').trim() || undefined,
    username: (fields.get('username') || '').trim() || undefined,
    photo_url: (fields.get('photo_url') || '').trim() || undefined,
  };
}

/**
 * Maps a verified Telegram user to a Supabase Auth user and returns a one-time
 * magic-link token hash that the client exchanges for a real Supabase session.
 */
async function findUserByEmail(email: string) {
  const normalized = email.trim().toLowerCase();
  const perPage = 1000;
  for (let page = 1; page <= 100; page += 1) {
    const { data, error } = await supabaseAdmin.auth.admin.listUsers({ page, perPage });
    if (error) throw new Error(error.message);
    const users = data?.users || [];
    const match = users.find((user) => String(user.email || '').toLowerCase() === normalized);
    if (match) return match;
    if (users.length < perPage) return null;
  }
  return null;
}

export async function issueTelegramSession(tgUser: TelegramInitUser) {
  const email = `${tgUser.id}@glit.store`;
  const legacyEmail = `tg${tgUser.id}@telegram.local`;
  const fullName = [tgUser.first_name, tgUser.last_name].filter(Boolean).join(' ').trim();
  const metadata = {
    full_name: fullName || tgUser.first_name,
    telegram_id: tgUser.id,
    telegram_username: tgUser.username || null,
    telegram_photo_url: tgUser.photo_url || null,
  };

  // Find the Telegram-linked account. Existing `@telegram.local` accounts are
  // migrated to the new `<telegram_id>@glit.store` address on their next login.
  let existingUser = await findUserByEmail(email);
  if (!existingUser) {
    const legacyUser = await findUserByEmail(legacyEmail);
    if (legacyUser) {
      const { data: migrated, error: migrateError } =
        await supabaseAdmin.auth.admin.updateUserById(legacyUser.id, {
          email,
          email_confirm: true,
        });
      if (migrateError || !migrated.user) {
        throw new Error(migrateError?.message || 'Could not migrate Telegram user');
      }
      existingUser = migrated.user;
    }
  }

  if (!existingUser) {
    const { data: created, error: createError } = await supabaseAdmin.auth.admin.createUser({
      email,
      password: crypto.randomBytes(32).toString('hex'),
      email_confirm: true,
      user_metadata: metadata,
      app_metadata: { role: 'customer' },
    });
    if (createError || !created.user) {
      // A concurrent login may have created the account first.
      const racedUser = await findUserByEmail(email);
      if (!racedUser) {
        throw new Error(createError?.message || 'Could not create Telegram user');
      }
      existingUser = racedUser;
    } else {
      existingUser = created.user;
    }
  }

  // Refresh Telegram metadata on every login while never elevating roles.
  const currentRole = String(existingUser.app_metadata?.role || 'customer').toLowerCase();
  const safeRole = currentRole === 'admin' || currentRole === 'staff' ? currentRole : 'customer';
  const { data: updated, error: updateError } = await supabaseAdmin.auth.admin.updateUserById(
    existingUser.id,
    {
      email_confirm: true,
      user_metadata: { ...(existingUser.user_metadata || {}), ...metadata },
      app_metadata: { ...(existingUser.app_metadata || {}), role: safeRole },
    }
  );
  if (updateError || !updated.user) {
    throw new Error(updateError?.message || 'Could not update Telegram user');
  }
  const user = updated.user;

  // Generate the magic-link token only after the user exists and is confirmed;
  // Supabase's implicit user creation via generateLink leaves email unconfirmed
  // and the resulting token fails verifyOtp on first login.
  const linkResult = await supabaseAdmin.auth.admin.generateLink({
    type: 'magiclink',
    email,
  });
  const linkData = linkResult.data;
  if (linkResult.error || !linkData?.properties?.hashed_token) {
    throw new Error(linkResult.error?.message || 'Could not create Telegram session');
  }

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

  return issueTelegramSession(tgUser);
}

export async function authenticateTelegramWebLogin(payload: unknown) {
  const botToken = process.env.TELEGRAM_BOT_TOKEN || '';
  if (!botToken) {
    throw new Error('TELEGRAM_BOT_TOKEN is not configured on the server');
  }

  const maxAgeSeconds =
    Number(process.env.TELEGRAM_WEB_AUTH_MAX_AGE_SECONDS) ||
    Number(process.env.TELEGRAM_AUTH_MAX_AGE_SECONDS) ||
    24 * 60 * 60;
  const tgUser = verifyTelegramWebLogin(payload, botToken, maxAgeSeconds);
  if (!tgUser) {
    throw new Error('Invalid or expired Telegram login data');
  }

  return issueTelegramSession(tgUser);
}
