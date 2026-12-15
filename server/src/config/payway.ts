import dotenv from 'dotenv';

dotenv.config();

export const paywayConfig = {
  merchantId: process.env.PAYWAY_MERCHANT_ID || '',
  apiKey: process.env.PAYWAY_API_KEY || '',
  purchaseUrl:
    process.env.PAYWAY_API_URL ||
    'https://checkout-sandbox.payway.com.kh/api/payment-gateway/v1/payments/purchase',
  checkTransactionUrl:
    process.env.PAYWAY_CHECK_TRAN_URL ||
    'https://checkout-sandbox.payway.com.kh/api/payment-gateway/v1/payments/check-transaction',
  clientUrl: process.env.CLIENT_URL || 'http://localhost:5173',
  shippingFees: {
    PHNOM_PENH: Number(process.env.SHIPPING_FEE_PHNOM_PENH || 1.5),
    PROVINCE: Number(process.env.SHIPPING_FEE_PROVINCE || 2.0),
  },
};

if (!paywayConfig.merchantId || !paywayConfig.apiKey) {
  console.warn('⚠️ Warning: PAYWAY_MERCHANT_ID or PAYWAY_API_KEY is missing in .env');
}