import crypto from 'crypto';
import { paywayConfig } from '../config/payway';

export interface PayWayItem {
  name: string;
  quantity: string;
  price: string;
}

export interface CreatePayWayPayloadInput {
  tranId: string;
  amount: number;
  items: PayWayItem[];
  customerName: string;
  customerPhone: string;
  paymentOption: 'abapay_khqr' | 'cards';
  returnUrl: string; // Webhook pushback URL
  continueSuccessUrl: string; // Frontend redirect after payment
}

/**
 * Formats UTC timestamp as YYYYMMDDHHmmss required by ABA PayWay
 */
export function getPayWayReqTime(): string {
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  return (
    now.getUTCFullYear().toString() +
    pad(now.getUTCMonth() + 1) +
    pad(now.getUTCDate()) +
    pad(now.getUTCHours()) +
    pad(now.getUTCMinutes()) +
    pad(now.getUTCSeconds())
  );
}

/**
 * Generates Base64-encoded HMAC-SHA512 hash required by ABA PayWay
 */
export function signPayWayString(rawString: string): string {
  return crypto
    .createHmac('sha512', paywayConfig.apiKey)
    .update(rawString)
    .digest('base64');
}

/**
 * Builds signed form fields for ABA PayWay Purchase API
 */
export function buildPayWayPurchaseFields(input: CreatePayWayPayloadInput) {
  const reqTime = getPayWayReqTime();
  const merchantId = paywayConfig.merchantId;
  const amountStr = input.amount.toFixed(2);
  const itemsBase64 = Buffer.from(JSON.stringify(input.items)).toString('base64');
  const returnUrlBase64 = Buffer.from(input.returnUrl).toString('base64');

  const nameParts = input.customerName.trim().split(/\s+/);
  const firstName = nameParts[0] || 'Runner';
  const lastName = nameParts.slice(1).join(' ') || 'Customer';
  const email = 'customer@runningstore.kh';
  const type = 'purchase';
  const currency = 'USD';

  // ABA PayWay v1 Purchase Hash Concatenation Order:
  // req_time + merchant_id + tran_id + amount + items + shipping + firstname + lastname + email + phone + type + payment_option + return_url + cancel_url + continue_success_url + return_deeplink + currency + custom_fields + return_params
  const rawHashString =
    reqTime +
    merchantId +
    input.tranId +
    amountStr +
    itemsBase64 +
    '' + // shipping (included in amount)
    firstName +
    lastName +
    email +
    input.customerPhone +
    type +
    input.paymentOption +
    returnUrlBase64 +
    '' + // cancel_url
    input.continueSuccessUrl +
    '' + // return_deeplink
    currency +
    '' + // custom_fields
    ''; // return_params

  const hash = signPayWayString(rawHashString);

  return {
    api_url: paywayConfig.purchaseUrl,
    req_time: reqTime,
    merchant_id: merchantId,
    tran_id: input.tranId,
    amount: amountStr,
    items: itemsBase64,
    firstname: firstName,
    lastname: lastName,
    email,
    phone: input.customerPhone,
    type,
    payment_option: input.paymentOption,
    return_url: returnUrlBase64,
    continue_success_url: input.continueSuccessUrl,
    currency,
    hash,
  };
}

/**
 * Server-to-Server Verification via ABA PayWay Check Transaction API
 */
export async function verifyPayWayTransaction(tranId: string): Promise<{
  isPaid: boolean;
  rawResponse: any;
}> {
  const reqTime = getPayWayReqTime();
  const merchantId = paywayConfig.merchantId;
  const hash = signPayWayString(reqTime + merchantId + tranId);

  const response = await fetch(paywayConfig.checkTransactionUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      req_time: reqTime,
      merchant_id: merchantId,
      tran_id: tranId,
      hash,
    }),
  });

  if (!response.ok) {
    throw new Error(`ABA PayWay checkTransaction HTTP error: ${response.status}`);
  }

  const data = await response.json();

  // ABA PayWay returns status === '0' or status === 0 (or payment_status === 'APPROVED') for successful transactions
  const statusCode = String(data?.status?.code ?? data?.status ?? '');
  const paymentStatus = String(data?.data?.payment_status ?? '').toUpperCase();
  const isPaid = statusCode === '0' || statusCode === '00' || paymentStatus === 'APPROVED';

  return { isPaid, rawResponse: data };
}
export interface PayWayQrResult {
  qrString: string;
  qrImage: string;
  abapay_deeplink?: string;
  app_store?: string;
  play_store?: string;
}

/**
 * Calls ABA PayWay v1 generate-qr API and returns the KHQR image & string
 */
export async function generatePayWayQr(
  input: Omit<CreatePayWayPayloadInput, 'paymentOption' | 'continueSuccessUrl'>
): Promise<PayWayQrResult> {
  const reqTime = getPayWayReqTime();
  const merchantId = paywayConfig.merchantId;
  const amountStr = input.amount.toFixed(2); // Use the exact same string in both hash and JSON body
  const itemsBase64 = Buffer.from(JSON.stringify(input.items)).toString('base64');
  const callbackUrlBase64 = Buffer.from(input.returnUrl).toString('base64');

  const nameParts = input.customerName.trim().split(/\s+/);
  const firstName = nameParts[0] || 'Runner';
  const lastName = nameParts.slice(1).join(' ') || 'Customer';
  const email = 'customer@runningstore.kh';
  const purchaseType = 'purchase';
  const paymentOption = 'abapay_khqr';
  const currency = 'USD';
  const returnDeeplink = '';
  const customFields = '';
  const returnParams = '';
  const payout = '';
  const lifetime = 6;
  const qrImageTemplate = 'template3_color';

  // Exact concatenation order for PayWay v1 generate-qr:
  const rawHashString =
    reqTime +
    merchantId +
    input.tranId +
    amountStr +
    itemsBase64 +
    firstName +
    lastName +
    email +
    input.customerPhone +
    purchaseType +
    paymentOption +
    callbackUrlBase64 +
    returnDeeplink +
    currency +
    customFields +
    returnParams +
    payout +
    String(lifetime) +
    qrImageTemplate;

  const hash = signPayWayString(rawHashString);
  const qrEndpoint = paywayConfig.purchaseUrl.replace(/\/purchase\/?$/, '/generate-qr');

  const response = await fetch(qrEndpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      req_time: reqTime,
      merchant_id: merchantId,
      tran_id: input.tranId,
      first_name: firstName,
      last_name: lastName,
      email,
      phone: input.customerPhone,
      amount: amountStr, // Must match amountStr in rawHashString byte-for-byte
      purchase_type: purchaseType,
      payment_option: paymentOption,
      items: itemsBase64,
      currency,
      callback_url: callbackUrlBase64,
      return_deeplink: returnDeeplink,
      custom_fields: customFields,
      return_params: returnParams,
      payout,
      lifetime,
      qr_image_template: qrImageTemplate,
      hash,
    }),
  });

  const data: any = await response.json();

  if (!data?.qrImage) {
    console.error('ABA PayWay generate-qr failed:', JSON.stringify(data));
    throw new Error(data?.status?.message || 'ABA PayWay did not return a KHQR image');
  }

  return {
    qrString: data.qrString,
    qrImage: data.qrImage,
    abapay_deeplink: data.abapay_deeplink,
    app_store: data.app_store,
    play_store: data.play_store,
  };
}