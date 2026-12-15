-- ============================================================================
-- KHMER PACE bilingual catalog + PACKED fulfillment status
-- ============================================================================

-- 1. Bilingual product copy and storefront audience (Unisex / Men / Women / Accessories)
ALTER TABLE products
    ADD COLUMN IF NOT EXISTS description_km TEXT,
    ADD COLUMN IF NOT EXISTS audience VARCHAR(20) NOT NULL DEFAULT 'Unisex';

ALTER TABLE products
    DROP CONSTRAINT IF EXISTS products_audience_check;

ALTER TABLE products
    ADD CONSTRAINT products_audience_check
    CHECK (audience IN ('Unisex', 'Men', 'Women', 'Accessories'));

-- 2. Add the KHMER PACE catalog categories while keeping legacy categories valid
ALTER TABLE products
    DROP CONSTRAINT IF EXISTS products_category_check;

ALTER TABLE products
    ADD CONSTRAINT products_category_check CHECK (category IN (
        'Running Apparel',
        'Running Shorts',
        'Accessories & Belts',
        'Hydration & Packs',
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
    ));

-- 3. PACKED status between PROCESSING and SHIPPED
ALTER TABLE orders
    DROP CONSTRAINT IF EXISTS orders_order_status_check;

ALTER TABLE orders
    ADD CONSTRAINT orders_order_status_check
    CHECK (order_status IN ('PROCESSING', 'PACKED', 'SHIPPED', 'DELIVERED', 'CANCELLED'));

CREATE INDEX IF NOT EXISTS idx_orders_order_status ON orders(order_status);
