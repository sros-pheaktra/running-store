import QRCode from 'qrcode';
import { KHQR, CURRENCY, TAG } from 'ts-khqr';
import { bakongConfig } from '../config/bakong';
import { bakongRequest, isBakongPaused } from './bakongQuota';
import { getStoreSettings } from './storeSettings';

export interface BakongKhqrResult {
  qrString: string;
  qrImage: string; // data URL
  md5: string;
  expiresAt: number; // epoch milliseconds
}

export interface BakongCheckResult {
  isPaid: boolean;
  notFound: boolean;
  rawResponse: any;
}

const CHECK_CACHE_TTL_MS = 12_000;
const checkCache = new Map<string, { expiresAt: number; result: BakongCheckResult }>();

function getCachedCheck(key: string): BakongCheckResult | null {
  const entry = checkCache.get(key);
  if (!entry) return null;
  if (entry.expiresAt <= Date.now()) {
    checkCache.delete(key);
    return null;
  }
  return entry.result;
}

function setCachedCheck(key: string, result: BakongCheckResult) {
  if (checkCache.size > 500) checkCache.clear();
  checkCache.set(key, { expiresAt: Date.now() + CHECK_CACHE_TTL_MS, result });
}

/** Renders a stored KHQR payload string as a PNG data URL for the payment modal. */
export async function renderBakongQrImage(qrString: string): Promise<string> {
  return QRCode.toDataURL(qrString, {
    type: 'image/png',
    margin: 1,
    width: 320,
    errorCorrectionLevel: 'M',
  });
}

/**
 * Generates a dynamic Bakong KHQR (USD) for a specific order amount.
 * The returned md5 is stored with the order and used for server-side verification.
 */
export async function generateBakongKhqr(input: {
  tranId: string;
  amount: number;
}): Promise<BakongKhqrResult> {
  const settings = await getStoreSettings();
  const accountId = settings.bakong_account_id || bakongConfig.accountId;
  const merchantName = settings.bakong_merchant_name || bakongConfig.merchantName;
  const merchantCity = settings.bakong_merchant_city || bakongConfig.merchantCity;

  if (!accountId) {
    throw new Error('Bakong account is not configured (missing BAKONG_ACCOUNT_ID).');
  }

  // Dynamic QR requires an expiration timestamp (ms). Give the customer 15 minutes.
  const expirationTimestamp = Date.now() + 15 * 60 * 1000;

  const result = KHQR.generate({
    tag: TAG.INDIVIDUAL,
    accountID: accountId,
    merchantName,
    merchantCity,
    currency: CURRENCY.USD,
    amount: Number(input.amount.toFixed(2)),
    additionalData: {
      billNumber: input.tranId.slice(0, 25),
      purposeOfTransaction: 'Running Store order',
    },
    expirationTimestamp,
  });

  if (result.status?.code !== 0 || !result.data?.qr || !result.data?.md5) {
    const message = result.status?.message || 'Failed to generate Bakong KHQR';
    throw new Error(message);
  }

  const qrString = result.data.qr;
  const md5 = result.data.md5;
  const qrImage = await renderBakongQrImage(qrString);

  return { qrString, qrImage, md5, expiresAt: expirationTimestamp };
}

/**
 * Turns a KHQR string into a short Bakong deeplink. Uses the same quota budget as
 * verification and skips gracefully when the quota is paused.
 * Docs: POST /v1/generate_deeplink_by_qr
 */
export async function generateBakongDeeplink(qr: string): Promise<string | undefined> {
  if (!bakongConfig.accessToken || isBakongPaused()) return undefined;
  try {
    const { status, data } = await bakongRequest('/v1/generate_deeplink_by_qr', { qr });
    if (status !== 200) return undefined;
    return data?.data?.shortLink || data?.data?.short_link || data?.shortLink || undefined;
  } catch {
    return undefined;
  }
}

export interface BakongBatchCheckItem {
  md5: string;
  status: string;
  isPaid: boolean;
  notFound: boolean;
  rawResponse: any;
}

export interface BakongHashBatchCheckItem {
  hash: string;
  status: string;
  isPaid: boolean;
  notFound: boolean;
  rawResponse: any;
}

/**
 * Batch check via POST /v1/check_transaction_by_md5_list.
 * Official Bakong API expects a raw JSON array of up to 50 MD5 strings.
 */
export async function checkBakongTransactionsByMd5List(
  md5List: string[]
): Promise<BakongBatchCheckItem[]> {
  const clean = md5List.map((m) => String(m || '').trim()).filter(Boolean).slice(0, 50);
  if (clean.length === 0) return [];

  const { status, data } = await bakongRequest('/v1/check_transaction_by_md5_list', clean);

  if (status !== 200) {
    throw new Error(data?.responseMessage || data?.errorMessage || `Bakong MD5-list check HTTP ${status}`);
  }
  const responseCode = Number(data?.responseCode);
  if (responseCode !== 0 && !(responseCode === 1 && Number(data?.errorCode) === 1)) {
    throw new Error(data?.responseMessage || data?.errorMessage || 'Bakong MD5 list check failed');
  }

  const rows = Array.isArray(data?.data) ? data.data : [];
  return clean.map((md5) => {
    const row = rows.find(
      (r: any) => String(r?.md5 || '').toLowerCase() === md5.toLowerCase()
    );
    const rowStatus = String(row?.status || '').toUpperCase();
    const txData = row?.data && typeof row.data === 'object' ? row.data : null;
    return {
      md5,
      status: rowStatus || 'UNKNOWN',
      isPaid: rowStatus === 'SUCCESS' && Boolean(txData),
      notFound: !row || rowStatus === 'NOT_FOUND',
      rawResponse: txData || row || null,
    };
  });
}

/** Batch check via POST /v1/check_transaction_by_hash_list (raw array, max 50). */
export async function checkBakongTransactionsByHashList(
  hashList: string[]
): Promise<BakongHashBatchCheckItem[]> {
  const clean = hashList.map((h) => String(h || '').trim()).filter(Boolean).slice(0, 50);
  if (clean.length === 0) return [];

  const { status, data } = await bakongRequest('/v1/check_transaction_by_hash_list', clean);

  if (status !== 200) {
    throw new Error(data?.responseMessage || data?.errorMessage || `Bakong hash-list check HTTP ${status}`);
  }
  const responseCode = Number(data?.responseCode);
  if (responseCode !== 0 && !(responseCode === 1 && Number(data?.errorCode) === 1)) {
    throw new Error(data?.responseMessage || data?.errorMessage || 'Bakong hash list check failed');
  }

  const rows = Array.isArray(data?.data) ? data.data : [];
  return clean.map((hash, index) => {
    const row =
      rows.find((r: any) => String(r?.hash || '').toLowerCase() === hash.toLowerCase()) ||
      rows[index];
    const rowStatus = String(row?.status || '').toUpperCase();
    const txData = row?.data && typeof row.data === 'object' ? row.data : null;
    return {
      hash,
      status: rowStatus || 'UNKNOWN',
      isPaid: rowStatus === 'SUCCESS' && Boolean(txData),
      notFound: !row || rowStatus === 'NOT_FOUND',
      rawResponse: txData || row || null,
    };
  });
}

/**
 * Verifies a transaction via POST /v1/check_transaction_by_md5.
 * responseCode 0 + data => paid; responseCode 1 + errorCode 1 => not paid yet.
 * Results are cached briefly so multiple clients polling one order share one request.
 */
export async function verifyBakongTransactionByMd5(md5: string): Promise<BakongCheckResult> {
  const clean = String(md5 || '').trim();
  if (!clean) throw new Error('Bakong QR MD5 is required');

  const cacheKey = `md5:${clean.toLowerCase()}`;
  const cached = getCachedCheck(cacheKey);
  if (cached) return cached;

  const { status, data } = await bakongRequest('/v1/check_transaction_by_md5', { md5: clean });
  if (status !== 200) {
    throw new Error(
      data?.responseMessage || data?.errorMessage || `Bakong check_transaction_by_md5 HTTP ${status}`
    );
  }

  const responseCode = Number(data?.responseCode);
  const errorCode = Number(data?.errorCode);
  const result: BakongCheckResult = {
    isPaid: responseCode === 0 && Boolean(data?.data && typeof data.data === 'object'),
    notFound: responseCode === 1 && errorCode === 1,
    rawResponse: data,
  };

  if (result.isPaid || result.notFound) setCachedCheck(cacheKey, result);
  return result;
}

/**
 * Verifies a transaction by its 64-character full transaction hash.
 * Docs: POST /v1/check_transaction_by_hash with body {"hash": "..."}.
 */
export async function verifyBakongTransactionByHash(hash: string): Promise<BakongCheckResult> {
  const clean = String(hash || '').trim();
  if (!clean) throw new Error('Bakong transaction hash is required');

  const cacheKey = `hash:${clean.toLowerCase()}`;
  const cached = getCachedCheck(cacheKey);
  if (cached) return cached;

  const { status, data } = await bakongRequest('/v1/check_transaction_by_hash', { hash: clean });
  if (status !== 200) {
    throw new Error(
      data?.responseMessage || data?.errorMessage || `Bakong check_transaction_by_hash HTTP ${status}`
    );
  }

  const responseCode = Number(data?.responseCode);
  const errorCode = Number(data?.errorCode);
  const result: BakongCheckResult = {
    isPaid: responseCode === 0 && Boolean(data?.data && typeof data.data === 'object'),
    notFound: responseCode === 1 && errorCode === 1,
    rawResponse: data,
  };

  if (result.isPaid || result.notFound) setCachedCheck(cacheKey, result);
  return result;
}

/**
 * Verifies a transaction by the 8-char short hash shown on Bakong receipts.
 * Docs: POST /v1/check_transaction_by_short_hash with {hash, amount, currency}.
 */
export async function verifyBakongTransactionByShortHash(input: {
  hash: string;
  amount: number;
  currency?: string;
}): Promise<BakongCheckResult> {
  const clean = String(input.hash || '').trim().toLowerCase();
  if (!/^[a-f0-9]{8}$/.test(clean)) throw new Error('Bakong short hash must be 8 characters');
  const amount = Number(input.amount);
  if (!Number.isFinite(amount) || amount <= 0) throw new Error('Amount is required for short hash verification');
  const currency = String(input.currency || 'USD').trim().toUpperCase() || 'USD';

  const cacheKey = `short:${clean}:${currency}:${amount.toFixed(2)}`;
  const cached = getCachedCheck(cacheKey);
  if (cached) return cached;

  const { status, data } = await bakongRequest('/v1/check_transaction_by_short_hash', {
    hash: clean,
    amount,
    currency,
  });
  if (status !== 200) {
    throw new Error(
      data?.responseMessage || data?.errorMessage || `Bakong check_transaction_by_short_hash HTTP ${status}`
    );
  }

  const responseCode = Number(data?.responseCode);
  const errorCode = Number(data?.errorCode);
  const result: BakongCheckResult = {
    isPaid: responseCode === 0 && Boolean(data?.data && typeof data.data === 'object'),
    notFound: responseCode === 1 && errorCode === 1,
    rawResponse: data,
  };

  if (result.isPaid || result.notFound) setCachedCheck(cacheKey, result);
  return result;
}

/** Extracts the 64-char transaction hash from any Bakong check response. */
export function extractBakongTransactionHash(rawResponse: any): string | null {
  const candidates = [
    rawResponse?.data?.hash,
    rawResponse?.hash,
    rawResponse?.data?.[0]?.hash,
    rawResponse?.[0]?.hash,
    rawResponse?.data?.transactionHash,
  ];
  for (const value of candidates) {
    if (typeof value === 'string' && /^[a-f0-9]{64}$/i.test(value.trim())) {
      return value.trim().toLowerCase();
    }
  }
  return null;
}
