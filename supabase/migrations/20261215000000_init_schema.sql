-- ============================================================================
-- Running Apparel & Accessories E-Commerce Schema (Supabase / PostgreSQL)
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- Clean reset for idempotent execution
DROP FUNCTION IF EXISTS restore_variant_stock(UUID);
DROP FUNCTION IF EXISTS deduct_variant_stock(UUID);
DROP TABLE IF EXISTS order_items CASCADE;
DROP TABLE IF EXISTS orders CASCADE;
DROP TABLE IF EXISTS product_variants CASCADE;
DROP TABLE IF EXISTS products CASCADE;

-- ============================================================================
-- 1. PRODUCTS TABLE (Base Running Apparel & Gear)
-- ============================================================================
CREATE TABLE products (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name VARCHAR(255) NOT NULL,
    description TEXT,
    department VARCHAR(50) NOT NULL CHECK (department IN ('APPAREL', 'ACCESSORIES')),
    category VARCHAR(100) NOT NULL CHECK (category IN (
        'Tops',
        'T-Shirts',
        'Tights',
        'Trousers',
        'Shorts',
        'Socks',
        'Hats',
        'Bags',
        'Running Belts',
        'Armbands',
        'Running Packs'
    )),
    base_price NUMERIC(10, 2) NOT NULL CHECK (base_price >= 0),
    fabric_details TEXT, -- e.g., '88% Recycled Polyester, 12% Elastane, Moisture-Wicking Mesh'
    size_guide_json JSONB NOT NULL DEFAULT '{}'::jsonb, -- Body measurements or gear specs (capacity, phone fit)
    is_active BOOLEAN NOT NULL DEFAULT true,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

CREATE INDEX idx_products_department ON products(department);
CREATE INDEX idx_products_category ON products(category);
CREATE INDEX idx_products_is_active ON products(is_active);

-- ============================================================================
-- 2. PRODUCT VARIANTS TABLE (SKU-Level Size & Color Inventory)
-- ============================================================================
CREATE TABLE product_variants (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    product_id UUID NOT NULL REFERENCES products(id) ON DELETE CASCADE,
    size VARCHAR(50) NOT NULL CHECK (size IN ('XS', 'S', 'M', 'L', 'XL', 'S/M', 'L/XL', 'OS')),
    color VARCHAR(50) NOT NULL,
    color_hex VARCHAR(7) NOT NULL CHECK (color_hex ~* '^#[0-9A-F]{6}$'),
    sku VARCHAR(100) UNIQUE NOT NULL, -- e.g. RUN-TEE-ORG-L, RUN-BELT-OS, RUN-PACK-5L-BLK
    stock_quantity INTEGER NOT NULL DEFAULT 0 CHECK (stock_quantity >= 0),
    image_url TEXT NOT NULL,
    UNIQUE (product_id, size, color)
);

CREATE INDEX idx_variants_product_id ON product_variants(product_id);
CREATE INDEX idx_variants_sku ON product_variants(sku);

-- ============================================================================
-- 3. ORDERS TABLE (Customer Checkout & ABA PayWay Tracking)
-- ============================================================================
CREATE TABLE orders (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tran_id VARCHAR(20) UNIQUE NOT NULL, -- Max 20 alphanumeric chars for ABA PayWay
    user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
    customer_name VARCHAR(255) NOT NULL,
    customer_phone VARCHAR(50) NOT NULL,
    delivery_zone VARCHAR(50) NOT NULL CHECK (delivery_zone IN ('PHNOM_PENH', 'PROVINCE')),
    shipping_address TEXT NOT NULL,
    shipping_fee NUMERIC(10, 2) NOT NULL CHECK (shipping_fee >= 0),
    total_amount NUMERIC(10, 2) NOT NULL CHECK (total_amount >= 0),
    payment_status VARCHAR(50) NOT NULL DEFAULT 'PENDING'
        CHECK (payment_status IN ('PENDING', 'PAID', 'FAILED')),
    order_status VARCHAR(50) NOT NULL DEFAULT 'PROCESSING'
        CHECK (order_status IN ('PROCESSING', 'SHIPPED', 'DELIVERED', 'CANCELLED')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

CREATE INDEX idx_orders_tran_id ON orders(tran_id);
CREATE INDEX idx_orders_user_id ON orders(user_id);
CREATE INDEX idx_orders_payment_status ON orders(payment_status);

-- ============================================================================
-- 4. ORDER ITEMS TABLE (Immutable Purchase Snapshots)
-- ============================================================================
CREATE TABLE order_items (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    order_id UUID NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
    variant_id UUID NOT NULL REFERENCES product_variants(id) ON DELETE RESTRICT,
    product_name_snapshot VARCHAR(255) NOT NULL,
    variant_snapshot VARCHAR(100) NOT NULL, -- e.g. 'Size: L | Color: Signal Orange'
    quantity INTEGER NOT NULL CHECK (quantity > 0),
    unit_price NUMERIC(10, 2) NOT NULL CHECK (unit_price >= 0)
);

CREATE INDEX idx_order_items_order_id ON order_items(order_id);

-- ============================================================================
-- 5. ROW-LEVEL SECURITY (RLS) POLICIES
-- ============================================================================
ALTER TABLE products ENABLE ROW LEVEL SECURITY;
ALTER TABLE product_variants ENABLE ROW LEVEL SECURITY;
ALTER TABLE orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE order_items ENABLE ROW LEVEL SECURITY;

-- Storefront Public Read Policies
CREATE POLICY "Public can view active products"
    ON products FOR SELECT
    USING (is_active = true);

CREATE POLICY "Public can view variants of active products"
    ON product_variants FOR SELECT
    USING (
        EXISTS (
            SELECT 1 FROM products
            WHERE products.id = product_variants.product_id
              AND products.is_active = true
        )
    );

-- Authenticated Customer Order Policies
CREATE POLICY "Users can view their own orders"
    ON orders FOR SELECT
    USING (auth.uid() = user_id);

CREATE POLICY "Users can view items in their own orders"
    ON order_items FOR SELECT
    USING (
        EXISTS (
            SELECT 1 FROM orders
            WHERE orders.id = order_items.order_id
              AND orders.user_id = auth.uid()
        )
    );

-- Service Role Full Access (Express Backend)
CREATE POLICY "Service role full access on products"
    ON products FOR ALL
    USING (auth.role() = 'service_role');

CREATE POLICY "Service role full access on product_variants"
    ON product_variants FOR ALL
    USING (auth.role() = 'service_role');

CREATE POLICY "Service role full access on orders"
    ON orders FOR ALL
    USING (auth.role() = 'service_role');

CREATE POLICY "Service role full access on order_items"
    ON order_items FOR ALL
    USING (auth.role() = 'service_role');

-- ============================================================================
-- 6. ATOMIC INVENTORY RPC FUNCTIONS
-- ============================================================================

-- Deducts stock safely using row-level locks (FOR UPDATE) upon payment confirmation
CREATE OR REPLACE FUNCTION deduct_variant_stock(p_order_id UUID)
RETURNS VOID AS $$
DECLARE
    item RECORD;
    v_current_stock INTEGER;
BEGIN
    FOR item IN
        SELECT variant_id, quantity
        FROM order_items
        WHERE order_id = p_order_id
        ORDER BY variant_id -- Consistent lock ordering prevents deadlocks
    LOOP
        SELECT stock_quantity INTO v_current_stock
        FROM product_variants
        WHERE id = item.variant_id
        FOR UPDATE;

        IF v_current_stock IS NULL THEN
            RAISE EXCEPTION 'Product variant % not found', item.variant_id;
        END IF;

        IF v_current_stock < item.quantity THEN
            RAISE EXCEPTION 'Insufficient stock for variant %. Available: %, Requested: %',
                item.variant_id, v_current_stock, item.quantity;
        END IF;

        UPDATE product_variants
        SET stock_quantity = stock_quantity - item.quantity
        WHERE id = item.variant_id;
    END LOOP;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Restores stock when an admin cancels a paid order
CREATE OR REPLACE FUNCTION restore_variant_stock(p_order_id UUID)
RETURNS VOID AS $$
DECLARE
    item RECORD;
BEGIN
    FOR item IN
        SELECT variant_id, quantity
        FROM order_items
        WHERE order_id = p_order_id
        ORDER BY variant_id
    LOOP
        UPDATE product_variants
        SET stock_quantity = stock_quantity + item.quantity
        WHERE id = item.variant_id;
    END LOOP;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- ============================================================================
-- 7. SUPABASE STORAGE BUCKET SETUP (Product Images)
-- ============================================================================
INSERT INTO storage.buckets (id, name, public)
VALUES ('product-images', 'product-images', true)
ON CONFLICT (id) DO NOTHING;

CREATE POLICY "Public read access for product images"
    ON storage.objects FOR SELECT
    USING (bucket_id = 'product-images');

CREATE POLICY "Admins can upload product images"
    ON storage.objects FOR INSERT
    WITH CHECK (
        bucket_id = 'product-images'
        AND (auth.jwt() -> 'app_metadata' ->> 'role') = 'admin'
    );

CREATE POLICY "Admins can delete product images"
    ON storage.objects FOR DELETE
    USING (
        bucket_id = 'product-images'
        AND (auth.jwt() -> 'app_metadata' ->> 'role') = 'admin'
    );