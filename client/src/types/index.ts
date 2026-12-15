export type Department = 'APPAREL' | 'ACCESSORIES';

export type Audience = 'Unisex' | 'Men' | 'Women' | 'Accessories';

export type RunningCategory =
  | 'Running Apparel'
  | 'Running Shorts'
  | 'Accessories & Belts'
  | 'Hydration & Packs'
  // Legacy categories remain valid so older catalog rows still render
  | 'Tops'
  | 'T-Shirts'
  | 'Tights'
  | 'Trousers'
  | 'Shorts'
  | 'Socks'
  | 'Hats'
  | 'Bags'
  | 'Running Belts'
  | 'Armbands'
  | 'Running Packs';

export type DeliveryZone = 'PHNOM_PENH' | 'PROVINCE';
export type PaymentOption = 'abapay_khqr' | 'cards';

export type OrderStatus =
  | 'PROCESSING'
  | 'PACKED'
  | 'SHIPPED'
  | 'DELIVERED'
  | 'CANCELLED';

export interface ProductVariant {
  id: string;
  product_id: string;
  size: string;
  color: string;
  color_hex: string;
  sku: string;
  stock_quantity: number;
  image_url: string;
}

export interface Product {
  id: string;
  name: string;
  description: string | null;
  description_km?: string | null;
  department: Department;
  audience?: Audience;
  category: RunningCategory;
  base_price: number;
  fabric_details: string | null;
  size_guide_json: Record<string, Record<string, string | number>>;
  is_active: boolean;
  created_at: string;
  variants: ProductVariant[];
}

export interface CartItem {
  variantId: string;
  productId: string;
  name: string;
  sku: string;
  size: string;
  color: string;
  price: number;
  maxStock: number;
  image: string;
  quantity: number;
}

export interface PayWayFields {
  api_url: string;
  req_time: string;
  merchant_id: string;
  tran_id: string;
  amount: string;
  items: string;
  firstname: string;
  lastname: string;
  email: string;
  phone: string;
  type: string;
  payment_option: PaymentOption;
  return_url: string;
  continue_success_url: string;
  currency: string;
  hash: string;
}

export interface CheckoutResponseData {
  tran_id: string;
  subtotal: number;
  shipping_fee: number;
  total_amount: number;
  qrImage?: string;
  qr_image?: string;
  qrString?: string;
  qr_string?: string;
  abapay_deeplink?: string;
  app_store?: string;
  play_store?: string;
  payway_fields?: PayWayFields;
}

export interface OrderItemSnapshot {
  id: string;
  product_name_snapshot: string;
  variant_snapshot: string;
  quantity: number;
  unit_price: number;
}

export interface OrderRecord {
  id: string;
  tran_id: string;
  customer_name: string;
  customer_phone: string;
  delivery_zone: DeliveryZone;
  shipping_address: string;
  shipping_fee: number;
  total_amount: number;
  payment_status: 'PENDING' | 'PAID' | 'FAILED';
  order_status: OrderStatus;
  created_at: string;
  items: OrderItemSnapshot[];
}
