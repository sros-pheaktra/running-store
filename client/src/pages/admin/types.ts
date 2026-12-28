import type { PaymentStatus } from '../../types';

export type AdminSection = 'overview' | 'stock' | 'catalog' | 'orders' | 'staff' | 'content';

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
  order_items?: AdminOrderItem[];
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

export interface OverviewData {
  total_revenue: number;
  paid_orders: number;
  low_stock_count: number;
  total_orders: number;
  orders_today: number;
  active_users: number;
  low_stock_variants: LowStockVariant[];
  recent_orders: AdminOrder[];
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
