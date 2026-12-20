export type AdminSection = 'overview' | 'stock' | 'catalog' | 'orders' | 'staff';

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

export interface AdminOrderItem {
  id: string;
  product_name_snapshot: string;
  variant_snapshot: string;
  quantity: number;
  unit_price: number;
}

export interface AdminOrder {
  id: string;
  tran_id: string;
  customer_name: string;
  customer_phone: string;
  delivery_zone: 'PHNOM_PENH' | 'PROVINCE';
  shipping_address?: string;
  shipping_fee: number;
  total_amount: number;
  payment_status: 'PENDING' | 'PAID' | 'FAILED';
  order_status: string;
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
  phnom_penh_orders: number;
  province_orders: number;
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
  delivery_zone: 'PHNOM_PENH' | 'PROVINCE';
  shipping_fee: number;
  total_amount: number;
  payment_status: 'PENDING' | 'PAID' | 'FAILED';
  order_status: string;
  created_at: string;
}

export interface PaymentsData {
  transactions: AdminPayment[];
  shipping_fees: {
    PHNOM_PENH: number;
    PROVINCE: number;
  };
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
  payment_status: 'PENDING' | 'PAID' | 'FAILED';
  is_paid: boolean;
  already_paid: boolean;
  message: string;
}
