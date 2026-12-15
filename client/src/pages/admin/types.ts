export type AdminSection = 'overview' | 'catalog' | 'orders' | 'payments';

export interface AdminVariant {
  id: string;
  product_id: string;
  size: string;
  color: string;
  color_hex: string;
  sku: string;
  stock_quantity: number;
  image_url: string;
}

export interface AdminProduct {
  id: string;
  name: string;
  description: string | null;
  description_km?: string | null;
  department: 'APPAREL' | 'ACCESSORIES';
  audience?: string;
  category: string;
  base_price: number;
  fabric_details?: string | null;
  size_guide_json?: Record<string, unknown>;
  is_active: boolean;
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

export interface PaymentRecheckResult {
  tran_id: string;
  payment_status: 'PENDING' | 'PAID' | 'FAILED';
  is_paid: boolean;
  already_paid: boolean;
  message: string;
}
