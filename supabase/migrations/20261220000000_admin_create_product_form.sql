-- ============================================================================
-- Admin "Create Product" form fields
--   * bilingual product name, slug, compare-at price, cover image
--   * colorway image gallery (images stored once per color, not per size)
--   * optional product specs and storefront flags
--   * per-variant price override + footwear sizes
--   * product nature values used by the admin create form
-- ============================================================================

-- 1. New product-level fields
ALTER TABLE products
    ADD COLUMN IF NOT EXISTS name_km VARCHAR(255),
    ADD COLUMN IF NOT EXISTS slug VARCHAR(255),
    ADD COLUMN IF NOT EXISTS compare_at_price NUMERIC(10, 2),
    ADD COLUMN IF NOT EXISTS image_url TEXT,
    ADD COLUMN IF NOT EXISTS color_images JSONB NOT NULL DEFAULT '[]'::jsonb,
    ADD COLUMN IF NOT EXISTS material_tech TEXT,
    ADD COLUMN IF NOT EXISTS fit_note TEXT,
    ADD COLUMN IF NOT EXISTS capacity_weight TEXT,
    ADD COLUMN IF NOT EXISTS is_featured BOOLEAN NOT NULL DEFAULT false,
    ADD COLUMN IF NOT EXISTS is_best_seller BOOLEAN NOT NULL DEFAULT false;

ALTER TABLE products
    DROP CONSTRAINT IF EXISTS products_compare_at_price_check;

ALTER TABLE products
    ADD CONSTRAINT products_compare_at_price_check
    CHECK (compare_at_price IS NULL OR compare_at_price >= 0);

CREATE INDEX IF NOT EXISTS idx_products_slug ON products(slug);

-- 2. Variant-level price override
ALTER TABLE product_variants
    ADD COLUMN IF NOT EXISTS price_override NUMERIC(10, 2);

ALTER TABLE product_variants
    DROP CONSTRAINT IF EXISTS product_variants_price_override_check;

ALTER TABLE product_variants
    ADD CONSTRAINT product_variants_price_override_check
    CHECK (price_override IS NULL OR price_override >= 0);

-- 3. Footwear sizes for the create form presets
ALTER TABLE product_variants
    DROP CONSTRAINT IF EXISTS product_variants_size_check;

ALTER TABLE product_variants
    ADD CONSTRAINT product_variants_size_check CHECK (size IN (
        'XS', 'S', 'M', 'L', 'XL', 'S/M', 'L/XL', 'OS',
        'EU 38', 'EU 39', 'EU 40', 'EU 41', 'EU 42',
        'EU 43', 'EU 44', 'EU 45', 'EU 46'
    ));

-- 4. Product nature values used by the admin create form, plus all earlier
--    department-specific values and legacy categories kept for compatibility.
ALTER TABLE products
    DROP CONSTRAINT IF EXISTS products_category_check;

ALTER TABLE products
    ADD CONSTRAINT products_category_check CHECK (category IN (
        -- APPAREL
        'Short Sleeves T-Shirt',
        'Shorts',
        'Sports Bra',
        'Tank Top',
        'Boxer Shorts',
        'Long-Sleeved T-Shirt',
        'Trousers',
        'Windbreaker',
        'Running Tights',
        'Full Briefs',
        'running mid tight',
        -- FOOTWEAR
        'Daily trainers',
        'Tempo / speed shoes',
        'Race-day carbon-plated shoes',
        'Trail runners',
        'Recovery slides',
        'Trainers',
        'Socks',
        'Compression Socks',
        -- ACCESSORIES
        'Watch',
        'Backpack',
        'Cap',
        'Headband',
        'Massage Roller',
        'Hand Massager',
        'Sunglasses',
        'Massage Ball',
        'Visor',
        'Flask',
        'Smartphone Armband',
        'Smartphone Belt',
        'Hydration Vest',
        -- SUPPORT
        'Knee Support',
        'Ankle Brace Support',
        'Kinesiology Tape',
        'Support Strip',
        'Thigh Brace Support',
        'Calf Support',
        -- Legacy/generic categories
        'Running Apparel',
        'Running Shorts',
        'Accessories & Belts',
        'Hydration & Packs',
        'Tops',
        'T-Shirts',
        'Tights',
        'Hats',
        'Bags',
        'Running Belts',
        'Armbands',
        'Running Packs'
    ));
