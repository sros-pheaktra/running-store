import { supabaseAdmin } from '../config/supabase';
import { bakongConfig } from '../config/bakong';

export interface StoreSettings {
  shipping_fee: number;
  free_shipping_threshold: number | null;
  bakong_account_id: string;
  bakong_merchant_name: string;
  bakong_merchant_city: string;
  telegram_admin_chat_id: string;
  notify_buyer_pending: boolean;
  notify_admin_proof_submitted: boolean;
  notify_buyer_paid: boolean;
  notify_buyer_shipped: boolean;
  notify_buyer_delivered: boolean;
  updated_at: string | null;
}

export interface PublicStoreSettings {
  shipping_fee: number;
  free_shipping_threshold: number | null;
}

const CACHE_TTL_MS = 15_000;
let cachedSettings: { expiresAt: number; value: StoreSettings } | null = null;

function envFallbackSettings(): StoreSettings {
  return {
    shipping_fee: bakongConfig.shippingFee,
    free_shipping_threshold: null,
    bakong_account_id: bakongConfig.accountId,
    bakong_merchant_name: bakongConfig.merchantName,
    bakong_merchant_city: bakongConfig.merchantCity,
    telegram_admin_chat_id: [
      process.env.TELEGRAM_ADMIN_CHAT_ID || '',
      process.env.TELEGRAM_OPS_CHAT_ID || '',
    ]
      .filter(Boolean)
      .join(','),
    notify_buyer_pending: true,
    notify_admin_proof_submitted: true,
    notify_buyer_paid: true,
    notify_buyer_shipped: true,
    notify_buyer_delivered: true,
    updated_at: null,
  };
}

export function invalidateStoreSettingsCache(): void {
  cachedSettings = null;
}

export function isMissingStoreSettingsTableError(error: unknown): boolean {
  const msg = String((error as { message?: string } | null)?.message || '');
  return /store_settings/i.test(msg) && /relation|does not exist|schema cache/i.test(msg);
}

export async function getStoreSettings(options?: { bypassCache?: boolean }): Promise<StoreSettings> {
  if (!options?.bypassCache && cachedSettings && cachedSettings.expiresAt > Date.now()) {
    return cachedSettings.value;
  }

  const fallback = envFallbackSettings();

  try {
    const { data, error } = await supabaseAdmin
      .from('store_settings')
      .select('*')
      .eq('id', 'default')
      .maybeSingle();

    if (error) {
      if (!isMissingStoreSettingsTableError(error)) {
        console.warn('[store-settings] Load failed, using env fallback:', error.message);
      }
      return fallback;
    }

    if (!data) {
      return fallback;
    }

    const row = data as Record<string, any>;
    const parsedFee = Number(row.shipping_fee);
    const parsedThreshold =
      row.free_shipping_threshold === null || row.free_shipping_threshold === undefined
        ? null
        : Number(row.free_shipping_threshold);

    const merged: StoreSettings = {
      shipping_fee:
        Number.isFinite(parsedFee) && parsedFee >= 0 ? parsedFee : fallback.shipping_fee,
      free_shipping_threshold:
        parsedThreshold !== null && Number.isFinite(parsedThreshold) && parsedThreshold > 0
          ? parsedThreshold
          : null,
      bakong_account_id:
        String(row.bakong_account_id || '').trim() || fallback.bakong_account_id,
      bakong_merchant_name:
        String(row.bakong_merchant_name || '').trim() || fallback.bakong_merchant_name,
      bakong_merchant_city:
        String(row.bakong_merchant_city || '').trim() || fallback.bakong_merchant_city,
      telegram_admin_chat_id:
        row.telegram_admin_chat_id !== null && row.telegram_admin_chat_id !== undefined
          ? String(row.telegram_admin_chat_id).trim()
          : fallback.telegram_admin_chat_id,
      notify_buyer_pending:
        typeof row.notify_buyer_pending === 'boolean'
          ? row.notify_buyer_pending
          : fallback.notify_buyer_pending,
      notify_admin_proof_submitted:
        typeof row.notify_admin_proof_submitted === 'boolean'
          ? row.notify_admin_proof_submitted
          : fallback.notify_admin_proof_submitted,
      notify_buyer_paid:
        typeof row.notify_buyer_paid === 'boolean'
          ? row.notify_buyer_paid
          : fallback.notify_buyer_paid,
      notify_buyer_shipped:
        typeof row.notify_buyer_shipped === 'boolean'
          ? row.notify_buyer_shipped
          : fallback.notify_buyer_shipped,
      notify_buyer_delivered:
        typeof row.notify_buyer_delivered === 'boolean'
          ? row.notify_buyer_delivered
          : fallback.notify_buyer_delivered,
      updated_at: row.updated_at ? String(row.updated_at) : null,
    };

    cachedSettings = { expiresAt: Date.now() + CACHE_TTL_MS, value: merged };
    return merged;
  } catch (err: any) {
    console.warn('[store-settings] Unexpected load error:', err?.message || err);
    return fallback;
  }
}

export async function getPublicStoreSettings(): Promise<PublicStoreSettings> {
  const settings = await getStoreSettings();
  return {
    shipping_fee: settings.shipping_fee,
    free_shipping_threshold: settings.free_shipping_threshold,
  };
}

export function calculateShippingFee(
  subtotal: number,
  settings: Pick<StoreSettings, 'shipping_fee' | 'free_shipping_threshold'>
): number {
  const threshold = settings.free_shipping_threshold;
  if (threshold !== null && threshold > 0 && subtotal >= threshold) {
    return 0;
  }
  return Number(settings.shipping_fee.toFixed(2));
}
