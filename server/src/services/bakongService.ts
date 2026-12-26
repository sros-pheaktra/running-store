import QRCode from 'qrcode';
import { KHQR, CURRENCY, TAG } from 'ts-khqr';
import { bakongConfig } from '../config/bakong';

export interface BakongKhqrResult {
  qrString: string;
  qrImage: string; // data URL
  md5: string;
}

export interface BakongCheckResult {
  isPaid: boolean;
  notFound: boolean;
  rawResponse: any;
}

/**
 * Generates a dynamic Bakong KHQR (USD) for a specific order amount.
 * The returned md5 is stored with the order and used for server-side verification.
 */
export async function generateBakongKhqr(input: {
  tranId: string;
  amount: number;
}): Promise<BakongKhqrResult> {
  if (!bakongConfig.accountId) {
    throw new Error('Bakong account is not configured (missing BAKONG_ACCOUNT_ID).');
  }

  // Dynamic QR requires an expiration timestamp (ms). Give the customer 15 minutes.
  const expirationTimestamp = Date.now() + 15 * 60 * 1000;

  const result = KHQR.generate({
    tag: TAG.INDIVIDUAL,
    accountID: bakongConfig.accountId,
    merchantName: bakongConfig.merchantName,
    merchantCity: bakongConfig.merchantCity,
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
  const qrImage = await QRCode.toDataURL(qrString, {
    type: 'image/png',
    margin: 1,
    width: 320,
    errorCorrectionLevel: 'M',
  });

  return { qrString, qrImage, md5 };
}

function getAuthHeaders(): Record<string, string> {
  return {
    'Content-Type': 'application/json',
    ...(bakongConfig.accessToken ? { Authorization: `Bearer ${bakongConfig.accessToken}` } : {}),
  };
}

/**
 * Turns a KHQR string into a short Bakong deeplink so customers can open their
 * banking app directly. Returns undefined if the optional token is unavailable.
 * Docs: POST /v1/generate_deeplink_by_qr
 */
export async function generateBakongDeeplink(qr: string): Promise<string | undefined> {
  if (!bakongConfig.accessToken) return undefined;
  try {
    const response = await fetch(`${bakongConfig.apiBaseUrl}/v1/generate_deeplink_by_qr`, {
      method: 'POST',
      headers: getAuthHeaders(),
      body: JSON.stringify({ qr }),
    });
    if (!response.ok) return undefined;
    const data: any = await response.json();
    return data?.data?.shortLink || data?.data?.short_link || data?.shortLink || undefined;
  } catch (err) {
    console.warn('Bakong deeplink generation skipped:', err);
    return undefined;
  }
}

/**
 * Verifies a transaction via Bakong Open API using the QR MD5 hash.
 * Docs: POST /v1/check_transaction_by_md5
 * responseCode 0 + data => paid; responseCode 1 + errorCode 1 => not paid yet.
 */
export async function verifyBakongTransactionByMd5(md5: string): Promise<BakongCheckResult> {
  const response = await fetch(`${bakongConfig.apiBaseUrl}/v1/check_transaction_by_md5`, {
    method: 'POST',
    headers: getAuthHeaders(),
    body: JSON.stringify({ md5 }),
  });

  const data: any = await response.json().catch(() => ({}));

  if (!response.ok) {
    const msg = data?.errorMessage || data?.responseMessage || data?.message || `Bakong check_transaction_by_md5 HTTP ${response.status}`;
    throw new Error(msg);
  }

  const responseCode = data?.responseCode;
  const hasData = Boolean(data?.data && typeof data.data === 'object');
  const isPaid = responseCode === 0 && hasData;
  const notFound = responseCode === 1 && data?.errorCode === 1;

  return { isPaid, notFound, rawResponse: data };
}
