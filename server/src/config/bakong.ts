import dotenv from 'dotenv';

dotenv.config();

export const bakongConfig = {
  accountId: process.env.BAKONG_ACCOUNT_ID || '',
  merchantName: process.env.BAKONG_MERCHANT_NAME || 'Glit Store',
  merchantCity: process.env.BAKONG_MERCHANT_CITY || 'Phnom Penh',
  apiBaseUrl: (process.env.BAKONG_API_BASE_URL || 'https://api-bakong.nbc.gov.kh').replace(/\/+$/, ''),
  accessToken: process.env.BAKONG_ACCESS_TOKEN || '',
  clientUrl: process.env.CLIENT_URL || 'http://localhost:5173',
  shippingFee: (() => {
    const raw = process.env.SHIPPING_FEE?.trim();
    const parsed = raw ? Number(raw) : NaN;
    return Number.isFinite(parsed) && parsed >= 0 ? parsed : 2.0;
  })(),
};

if (!bakongConfig.accountId) {
  console.warn('Warning: BAKONG_ACCOUNT_ID is missing in .env (Bakong KHQR generation will fail).');
}
if (!bakongConfig.accessToken) {
  console.warn('Warning: BAKONG_ACCESS_TOKEN is missing in .env (Bakong payment verification will fail).');
}
