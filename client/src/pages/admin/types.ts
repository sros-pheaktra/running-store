import type { PaymentStatus } from '../../types';

export type AdminSection =
  | 'overview'
  | 'stock'
  | 'catalog'
  | 'orders'
  | 'customers'
  | 'staff'
  | 'content'
  | 'settings';

export interface AdminVariant {
  id: string;
  product_id: string;
  size: string;
  color: string;
  color_hex: string;
  sku: string;
  stock_quantity: number;
  image_url: string;
  price_override?: number | string | null;
}

export interface AdminProduct {
  id: string;
  name: string;
  name_km?: string | null;
  slug?: string | null;
  description: string | null;
  description_km?: string | null;
  department: 'APPAREL' | 'FOOTWEAR' | 'ACCESSORIES' | 'SUPPORT';
  audience?: string;
  category: string;
  base_price: number;
  compare_at_price?: number | string | null;
  image_url?: string | null;
  color_images?: Array<{ color: string; hex: string; image_url: string }>;
  detail_images?: string[];
  material_tech?: string | null;
  fit_note?: string | null;
  capacity_weight?: string | null;
  fabric_details?: string | null;
  size_guide_json?: Record<string, unknown>;
  is_active: boolean;
  is_featured?: boolean;
  is_best_seller?: boolean;
  created_at: string;
  variants: AdminVariant[];
}

export interface AdminOrderItemVariant {
  id: string;
  sku: string;
  image_url: string;
  size: string;
  color: string;
  stock_quantity: number;
}

export interface AdminOrderItem {
  id: string;
  variant_id?: string | null;
  product_name_snapshot: string;
  variant_snapshot: string;
  quantity: number;
  unit_price: number;
  variant?: AdminOrderItemVariant | AdminOrderItemVariant[] | null;
}

export interface AdminOrder {
  id: string;
  tran_id: string;
  customer_name: string;
  customer_phone: string;
  shipping_address?: string;
  shipping_lat?: number | null;
  shipping_lng?: number | null;
  map_url?: string | null;
  courier_name?: string | null;
  tracking_number?: string | null;
  shipping_fee: number;
  total_amount: number;
  currency?: string | null;
  payment_status: PaymentStatus;
  order_status: string;
  payment_provider?: string | null;
  payment_md5?: string | null;
  payment_note?: string | null;
  payment_reference?: string | null;
  payment_proof_url?: string | null;
  payment_proof_path?: string | null;
  payment_payer_name?: string | null;
  payment_bank_name?: string | null;
  payment_account_number?: string | null;
  payment_bank_note?: string | null;
  payment_submitted_at?: string | null;
  payment_rejection_reason?: string | null;
  payment_reviewed_at?: string | null;
  payment_reviewed_by?: string | null;
  payment_confirmed_at?: string | null;
  payment_confirmed_by?: string | null;
  stock_deducted_at?: string | null;
  created_at: string;
  customer_email?: string | null;
  telegram_username?: string | null;
  telegram_identity?: string | null;
  is_telegram_user?: boolean;
  order_items?: AdminOrderItem[];
  customer_history?: AdminCustomerOrderSummary[];
}

export interface AdminCustomerOrderSummary {
  id: string;
  tran_id: string;
  total_amount: number;
  payment_status: PaymentStatus;
  order_status: string;
  created_at: string;
}

export interface AdminCustomer {
  customer_key: string;
  user_id: string | null;
  customer_name: string;
  customer_phone: string;
  customer_email: string | null;
  telegram_username: string | null;
  telegram_identity: string | null;
  is_telegram_user: boolean;
  shipping_address: string | null;
  orders_count: number;
  paid_orders_count: number;
  total_spent: number;
  first_order_at: string;
  last_order_at: string;
  recent_orders: AdminCustomerOrderSummary[];
}

export interface AdminStoreSettings {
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

export interface LowStockVariant {
  id: string;
  product_id: string;
  product_name: string;
  size: string;
  color: string;
  sku: string;
  stock_quantity: number;
}

export interface OverviewPeriodStats {
  revenue: number;
  paid_orders: number;
  orders: number;
  aov: number;
}

export interface OverviewDailyRevenue {
  date: string;
  revenue: number;
  paid_orders: number;
  orders: number;
}

export interface OverviewTopProduct {
  name: string;
  units_sold: number;
  revenue: number;
}

export interface OverviewCustomers {
  active_customers: number;
  new_customers_7d: number;
  new_customers_30d: number;
  returning_buyers: number;
  telegram_users: number;
}

export interface OverviewActionQueue {
  paid_unfulfilled_count: number;
  paid_unfulfilled: AdminOrder[];
  stuck_payments_count: number;
  stuck_payments: AdminOrder[];
}

export interface OverviewSystemHealth {
  api: { status: string; host: string };
  payment: {
    status: 'operational' | 'degraded' | 'disabled';
    webhook_path: string;
    reconciliation_enabled: boolean;
    reconciliation_running: boolean;
    paused: boolean;
    cooldown_until: string | null;
    quota_used: number;
    quota_limit: number;
    last_run_at: string | null;
    last_error: string | null;
  };
  telegram: {
    status: 'operational' | 'degraded' | 'not_configured';
    configured: boolean;
    username: string | null;
  };
  overall: 'operational' | 'degraded';
}

export interface OverviewData {
  total_revenue: number;
  paid_orders: number;
  low_stock_count: number;
  total_orders: number;
  orders_today: number;
  active_users: number;
  low_stock_variants: LowStockVariant[];
  recent_orders: AdminOrder[];
  periods: {
    today: OverviewPeriodStats;
    last_7_days: OverviewPeriodStats;
    last_30_days: OverviewPeriodStats;
    all_time: OverviewPeriodStats;
  };
  aov: number;
  pending_verification_count: number;
  customers: OverviewCustomers;
  action_queue: OverviewActionQueue;
  daily_revenue: OverviewDailyRevenue[];
  all_time_daily_revenue: OverviewDailyRevenue[];
  top_products: OverviewTopProduct[];
  system_health: OverviewSystemHealth;
}

export interface AdminPayment {
  id: string;
  tran_id: string;
  customer_name: string;
  customer_phone: string;
  shipping_lat?: number | null;
  shipping_lng?: number | null;
  map_url?: string | null;
  shipping_fee: number;
  total_amount: number;
  payment_status: PaymentStatus;
  payment_provider?: string;
  payment_md5?: string | null;
  order_status: string;
  created_at: string;
}

export interface PaymentsData {
  transactions: AdminPayment[];
  shipping_fee: number;
}

export interface AdminUser {
  id: string;
  email: string;
  receipt_email?: string;
  telegram_username?: string | null;
  telegram_identity?: string | null;
  is_telegram_user?: boolean;
  full_name: string;
  phone: string;
  role: 'admin' | 'staff' | 'customer';
  created_at: string | null;
  last_sign_in_at: string | null;
  banned_until: string | null;
  is_active: boolean;
}

export interface PaymentRecheckResult {
  tran_id: string;
  payment_status: PaymentStatus;
  order_status?: string;
  is_paid: boolean;
  already_paid: boolean;
  message: string;
}

export interface AdminHeroSlide {
  id: string;
  desktop_image_url: string;
  mobile_image_url: string | null;
  primary_to: string | null;
  sort_order: number;
  is_active: boolean;
  created_at?: string;
  updated_at?: string;
}

export interface AdminAnnouncementItem {
  id: string;
  text: string;
  text_km: string | null;
  icon: 'none' | 'truck' | 'qrcode' | 'sparkles' | 'tag' | 'megaphone';
  link_url: string | null;
  sort_order: number;
  is_active: boolean;
  created_at?: string;
  updated_at?: string;
}

export interface AdminEventSlide {
  id: string;
  image_url: string;
  alt_text: string | null;
  link_url: string | null;
  title: string | null;
  description: string | null;
  date: string | null;
  sort_order: number;
  is_active: boolean;
  created_at?: string;
  updated_at?: string;
}
