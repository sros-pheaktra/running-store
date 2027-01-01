import {
  CheckoutResponseData,
  HomeContent,
  OrderRecord,
  PaymentOption,
  PaymentProofInput,
  PaymentProofResult,
  PaymentVerificationResult,
  PendingPaymentCancelResult,
  Product,
  ProductReview,
  ProductReviewInput,
  UserAddress,
} from '../types';
import { supabase } from '../lib/supabase';

const env = (
  import.meta as ImportMeta & {
    env: { VITE_API_URL?: string; VITE_API_BASE_URL?: string };
  }
).env;

const rawApiBase = (
  env.VITE_API_URL ||
  env.VITE_API_BASE_URL ||
  'http://localhost:5000'
)
  .trim()
  .replace(/\/+$/, '');

// Normalize by stripping any trailing /api so callers always hit /api/<path> exactly once,
// even when VITE_API_URL is set as `http://localhost:5000/api`.
export const API_ORIGIN = rawApiBase.replace(/\/api$/i, '');
export const API_BASE = `${API_ORIGIN}/api`;

export async function getAuthHeaders(forceRefresh = false): Promise<Record<string, string>> {
  try {
    let { data } = forceRefresh
      ? await supabase.auth.refreshSession()
      : await supabase.auth.getSession();

    // If no usable session is cached, try refreshing once before giving up.
    if (!data.session?.access_token && !forceRefresh) {
      ({ data } = await supabase.auth.refreshSession());
    }

    const token = data.session?.access_token;
    return token ? { Authorization: `Bearer ${token}` } : {};
  } catch {
    return {};
  }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const authHeaders = await getAuthHeaders();
  let res: Response;
  try {
    res = await fetch(`${API_BASE}${path}`, {
      ...init,
      headers: {
        'Content-Type': 'application/json',
        ...(init?.headers || {}),
        ...authHeaders,
      },
    });
  } catch {
    throw new Error(`Cannot reach the API server at ${API_BASE}.`);
  }

  const rawBody = await res.text();
  let json: any = null;
  try {
    json = rawBody ? JSON.parse(rawBody) : null;
  } catch {
    // Non-JSON response (for example an HTML 404 page from a wrong API base URL)
  }

  if (!res.ok || !json?.success) {
    throw new Error(json?.message || `API request failed (${res.status})`);
  }
  return json.data as T;
}

export const api = {
  getProducts: (params?: {
    department?: string;
    category?: string;
    categories?: string[];
    audience?: string;
    sort?: string;
    search?: string;
  }): Promise<Product[]> => {
    const qs = new URLSearchParams();
    if (params?.department) qs.set('department', params.department);
    if (params?.category) qs.set('category', params.category);
    if (params?.categories?.length) qs.set('categories', params.categories.join(','));
    if (params?.audience) qs.set('audience', params.audience);
    if (params?.sort) qs.set('sort', params.sort);
    if (params?.search) qs.set('search', params.search);
    const queryString = qs.toString() ? `?${qs.toString()}` : '';
    return request<Product[]>(`/products${queryString}`);
  },

  getProductById: (id: string): Promise<Product> => request<Product>(`/products/${id}`),

  getHomeContent: (): Promise<HomeContent> => request<HomeContent>('/home/content'),

  getProductReviews: (productId: string): Promise<ProductReview[]> =>
    request<ProductReview[]>(`/reviews/${encodeURIComponent(productId)}`),

  submitProductReview: (payload: ProductReviewInput): Promise<ProductReview> =>
    request<ProductReview>('/reviews', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  createCheckout: (payload: {
    customer_name: string;
    customer_phone: string;
    customer_email?: string | null;
    shipping_address: string;
    shipping_lat?: number | null;
    shipping_lng?: number | null;
    map_url?: string | null;
    payment_option?: PaymentOption;
    promo_code?: string | null;
    pending_tran_id?: string | null;
    idempotency_key?: string | null;
    items: Array<{ variant_id: string; quantity: number }>;
  }): Promise<CheckoutResponseData> =>
    request<CheckoutResponseData>('/checkout/create', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  getPendingPayment: (tranId?: string | null): Promise<CheckoutResponseData | null> => {
    const qs = tranId ? `?tran_id=${encodeURIComponent(tranId)}` : '';
    return request<CheckoutResponseData | null>(`/checkout/pending${qs}`);
  },

  cancelPendingPayment: (
    tranId?: string | null
  ): Promise<PendingPaymentCancelResult> =>
    request<PendingPaymentCancelResult>('/checkout/cancel-pending', {
      method: 'POST',
      body: JSON.stringify(tranId ? { tran_id: tranId } : {}),
    }),

  getOrderByTranId: (tranId: string): Promise<OrderRecord> =>
    request<OrderRecord>(`/orders/${encodeURIComponent(tranId)}`),

  verifyPayment: (
    tranId: string,
    proof?: { md5?: string; hash?: string; short_hash?: string; from_account_id?: string }
  ): Promise<PaymentVerificationResult> =>
    request<PaymentVerificationResult>('/checkout/verify', {
      method: 'POST',
      body: JSON.stringify({
        tran_id: tranId,
        ...(proof?.md5 ? { md5: proof.md5 } : {}),
        ...(proof?.hash ? { hash: proof.hash } : {}),
        ...(proof?.short_hash ? { short_hash: proof.short_hash } : {}),
        ...(proof?.from_account_id ? { from_account_id: proof.from_account_id } : {}),
      }),
    }),

  submitPaymentProof: (input: PaymentProofInput): Promise<PaymentProofResult> =>
    request<PaymentProofResult>('/checkout/submit-proof', {
      method: 'POST',
      body: JSON.stringify(input),
    }),

  getMyOrders: (): Promise<OrderRecord[]> => request<OrderRecord[]>('/orders/mine'),

  updateProfile: (payload: {
    full_name?: string;
    phone?: string;
    receipt_email?: string;
    addresses?: UserAddress[];
  }): Promise<{
    full_name: string;
    phone: string;
    receipt_email?: string;
    telegram_username?: string | null;
    addresses: UserAddress[];
  }> =>
    request<{
      full_name: string;
      phone: string;
      receipt_email?: string;
      telegram_username?: string | null;
      addresses: UserAddress[];
    }>('/auth/profile', {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  telegramAuthenticate: (initData: string): Promise<{ token_hash: string }> =>
    request<{ token_hash: string }>('/auth/telegram', {
      method: 'POST',
      body: JSON.stringify({ initData }),
    }),

  getTelegramAuthConfig: (): Promise<{ enabled: boolean; bot_username: string | null }> =>
    request<{ enabled: boolean; bot_username: string | null }>('/auth/telegram/config'),

  telegramWebAuthenticate: (payload: Record<string, unknown>): Promise<{ token_hash: string }> =>
    request<{ token_hash: string }>('/auth/telegram/web', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  startTelegramBotLogin: (returnTo?: string | null): Promise<{
    token: string;
    deep_link: string;
    bot_username: string;
    expires_in: number;
  }> =>
    request<{
      token: string;
      deep_link: string;
      bot_username: string;
      expires_in: number;
    }>('/auth/telegram/bot/start', {
      method: 'POST',
      body: JSON.stringify(returnTo ? { returnTo } : {}),
    }),

  getTelegramBotLoginStatus: (
    token: string
  ): Promise<{ status: 'pending' | 'confirmed' | 'expired'; token_hash?: string }> =>
    request<{ status: 'pending' | 'confirmed' | 'expired'; token_hash?: string }>(
      `/auth/telegram/bot/status?token=${encodeURIComponent(token)}`
    ),
};