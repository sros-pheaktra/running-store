export type Department = 'APPAREL' | 'FOOTWEAR' | 'ACCESSORIES' | 'SUPPORT';

export type Audience = 'Unisex' | 'Men' | 'Women' | 'Accessories';

export type RunningCategory =
  // APPAREL
  | 'Short Sleeves T-Shirt'
  | 'Shorts'
  | 'Sports Bra'
  | 'Tank Top'
  | 'Boxer Shorts'
  | 'Long-Sleeved T-Shirt'
  | 'Trousers'
  | 'Windbreaker'
  | 'Running Tights'
  | 'Full Briefs'
  | 'running mid tight'
  // FOOTWEAR
  | 'Trainers'
  | 'Socks'
  | 'Compression Socks'
  | 'Daily trainers'
  | 'Tempo / speed shoes'
  | 'Race-day carbon-plated shoes'
  | 'Trail runners'
  | 'Recovery slides'
  // ACCESSORIES
  | 'Smartphone Armband'
  | 'Smartphone Belt'
  | 'Hydration Vest'
  | 'Watch'
  | 'Backpack'
  | 'Cap'
  | 'Headband'
  | 'Massage Roller'
  | 'Hand Massager'
  | 'Sunglasses'
  | 'Massage Ball'
  | 'Visor'
  | 'Flask'
  // SUPPORT
  | 'Knee Support'
  | 'Ankle Brace Support'
  | 'Kinesiology Tape'
  | 'Support Strip'
  | 'Thigh Brace Support'
  | 'Calf Support'
  // Legacy categories remain valid so older catalog rows still render
  | 'Running Apparel'
  | 'Running Shorts'
  | 'Accessories & Belts'
  | 'Hydration & Packs'
  | 'Tops'
  | 'T-Shirts'
  | 'Tights'
  | 'Hats'
  | 'Bags'
  | 'Running Belts'
  | 'Armbands'
  | 'Running Packs';

export type PaymentOption = 'bakong_khqr';

export interface SelectedLocation {
  address: string;
  lat: number | null;
  lng: number | null;
  mapUrl: string | null;
}

export type PaymentStatus =
  | 'PENDING'
  | 'PENDING_VERIFICATION'
  | 'SUBMITTED_FOR_REVIEW'
  | 'PAID'
  | 'FAILED'
  | 'NEEDS_PROOF';

export type OrderStatus =
  | 'PENDING_VERIFICATION'
  | 'PROCESSING'
  | 'PACKED'
  | 'SHIPPED'
  | 'DELIVERED'
  | 'CANCELLED';

export interface ColorImage {
  color: string;
  hex: string;
  image_url: string;
}

export interface ProductVariant {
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

export interface Product {
  id: string;
  name: string;
  name_km?: string | null;
  slug?: string | null;
  description: string | null;
  description_km?: string | null;
  department: Department;
  audience?: Audience;
  category: RunningCategory;
  base_price: number;
  compare_at_price?: number | string | null;
  image_url?: string | null;
  color_images?: ColorImage[];
  detail_images?: string[];
  material_tech?: string | null;
  fit_note?: string | null;
  capacity_weight?: string | null;
  fabric_details: string | null;
  size_guide_json: Record<string, Record<string, string | number>>;
  is_active: boolean;
  is_featured?: boolean;
  is_best_seller?: boolean;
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

export interface CheckoutResponseData {
  order_id?: string;
  orderId?: string;
  tran_id: string;
  tranId?: string;
  subtotal: number;
  shipping_fee: number;
  total_amount: number;
  currency?: string;
  payment_status?: PaymentStatus;
  order_status?: OrderStatus;
  qrImage?: string;
  qr_image?: string;
  qrString?: string;
  qr_string?: string;
  qr_payload?: string;
  md5?: string;
  khqr_md5?: string;
  bakong_deeplink?: string;
  expiresAt?: string | number;
  expires_at?: string | number;
  remaining_seconds?: number;
  remainingSeconds?: number;
  reused?: boolean;
}

export interface KhqrPaymentSession {
  orderId?: string;
  tranId: string;
  amount: number;
  currency: string;
  qrImage: string;
  qrString?: string;
  md5?: string;
  bakongDeeplink?: string;
  expiresAt: number;
}

export interface PendingPaymentCancelResult {
  tran_id: string;
  payment_status: PaymentStatus;
  order_status: OrderStatus;
  cancelled: boolean;
}

export interface PaymentVerificationResult {
  tran_id: string;
  payment_status: PaymentStatus;
  order_status?: OrderStatus;
  is_paid: boolean;
  already_paid: boolean;
  message: string;
}

export interface PaymentProofInput {
  tran_id: string;
  reference_id?: string;
  hash?: string;
  screenshot_base64?: string;
  screenshot_file_name?: string;
  screenshot_content_type?: string;
  payer_name?: string;
  bank_name?: string;
  account_number?: string;
  bank_note?: string;
}

export interface PaymentProofResult {
  tran_id: string;
  payment_status: PaymentStatus;
  payment_reference?: string | null;
  payment_proof_url?: string | null;
  payment_submitted_at?: string | null;
  already_paid?: boolean;
  message: string;
}

export type FitVerdictValue = 'small' | 'true' | 'large';

export interface ProductReview {
  id: string;
  product_id: string;
  author_name: string;
  rating: number;
  title: string;
  body: string;
  fit_verdict: FitVerdictValue;
  size: string | null;
  color: string | null;
  created_at: string;
  updated_at: string;
  is_mine?: boolean;
}

export interface ProductReviewInput {
  product_id: string;
  rating: number;
  title: string;
  body: string;
  fit_verdict: FitVerdictValue;
  size?: string | null;
  color?: string | null;
}

export interface UserAddress {
  id: string;
  label: string;
  recipient_name: string;
  phone: string;
  address: string;
  city: string;
  notes: string;
  is_default: boolean;
}

export interface OrderItemReorderInfo {
  variant_id: string;
  product_id: string;
  name: string;
  name_km: string | null;
  sku: string;
  size: string;
  color: string;
  price: number;
  stock_quantity: number;
  image: string;
  product_active: boolean;
  category: string | null;
  department: string | null;
}

export interface OrderItemSnapshot {
  id: string;
  variant_id?: string | null;
  product_name_snapshot: string;
  variant_snapshot: string;
  quantity: number;
  unit_price: number;
  reorder?: OrderItemReorderInfo | null;
}

export interface OrderRecord {
  id: string;
  tran_id: string;
  customer_name: string;
  customer_phone: string;
  shipping_address: string;
  shipping_lat?: number | null;
  shipping_lng?: number | null;
  map_url?: string | null;
  shipping_fee: number;
  total_amount: number;
  currency?: string | null;
  payment_status: PaymentStatus;
  order_status: OrderStatus;
  payment_reference?: string | null;
  payment_proof_url?: string | null;
  payment_payer_name?: string | null;
  payment_bank_name?: string | null;
  payment_account_number?: string | null;
  payment_bank_note?: string | null;
  payment_submitted_at?: string | null;
  payment_rejection_reason?: string | null;
  payment_reviewed_at?: string | null;
  payment_confirmed_at?: string | null;
  payment_note?: string | null;
  created_at: string;
  items: OrderItemSnapshot[];
}

export interface HeroSlide {
  id: string;
  desktop_image_url: string;
  mobile_image_url: string | null;
  primary_to: string | null;
  sort_order: number;
  is_active: boolean;
}

export interface EventSlide {
  id: string;
  image_url: string;
  alt_text: string | null;
  link_url: string | null;
  title: string | null;
  description: string | null;
  date: string | null;
  sort_order: number;
  is_active: boolean;
}

export type AnnouncementIcon = 'none' | 'truck' | 'qrcode' | 'sparkles' | 'tag' | 'megaphone';

export interface AnnouncementItem {
  id: string;
  text: string;
  text_km?: string | null;
  icon: AnnouncementIcon;
  link_url?: string | null;
  sort_order: number;
  is_active: boolean;
  updated_at?: string;
}

export interface PublicStoreSettings {
  shipping_fee: number;
  free_shipping_threshold: number | null;
}

export interface HomeContent {
  hero_slides: HeroSlide[];
  event_slides: EventSlide[];
  announcement_items?: AnnouncementItem[];
  store_settings?: PublicStoreSettings;
}
