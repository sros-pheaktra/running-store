-- ============================================================================
-- Department-specific product natures (Catalog "Product nature" taxonomy)
--   1. Allow all new department product nature categories (keeping legacy
--      categories valid so older rows/code paths still work).
--   2. Recategorize existing rows from the previous generic buckets into the
--      matching department-specific product nature.
-- ============================================================================

-- 1. Drop the old check first so rows can be rewritten to new values
ALTER TABLE products
    DROP CONSTRAINT IF EXISTS products_category_check;

-- 2. Recategorize existing rows

-- FOOTWEAR: previous generic apparel/accessory categories become Socks
UPDATE products
SET category = 'Socks'
WHERE department = 'FOOTWEAR'
  AND category IN (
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
  );

-- APPAREL: previous generic/legacy categories become department product natures
UPDATE products
SET category = CASE
    WHEN name ~* 'singlet|tank' THEN 'Tank Top'
    WHEN name ~* 'long[- ]?sleeve' THEN 'Long-Sleeved T-Shirt'
    WHEN name ~* 'short[- ]?sleeve|t[- ]?shirt|tee' THEN 'Short Sleeves T-Shirt'
    WHEN name ~* 'sports? bra' THEN 'Sports Bra'
    WHEN name ~* 'boxer' THEN 'Boxer Shorts'
    WHEN name ~* 'trouser|pant' THEN 'Trousers'
    WHEN name ~* 'windbreaker|jacket' THEN 'Windbreaker'
    WHEN name ~* 'mid tight' THEN 'running mid tight'
    WHEN name ~* 'tight|legging' THEN 'Running Tights'
    WHEN category IN ('Running Shorts', 'Shorts') THEN 'Shorts'
    WHEN name ~* 'short' THEN 'Shorts'
    WHEN category IN ('Running Apparel', 'Tops', 'T-Shirts') THEN 'Short Sleeves T-Shirt'
    WHEN category = 'Tights' THEN 'Running Tights'
    WHEN category = 'Trousers' THEN 'Trousers'
    ELSE 'Short Sleeves T-Shirt'
END
WHERE department = 'APPAREL'
  AND category IN (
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
  );

-- ACCESSORIES: previous accessory/hydration buckets become accessory natures
UPDATE products
SET category = CASE
    WHEN name ~* 'armband|phone' THEN 'Smartphone Armband'
    WHEN name ~* 'vest' THEN 'Hydration Vest'
    WHEN name ~* 'visor' THEN 'Visor'
    WHEN name ~* 'sunglass|glasses' THEN 'Sunglasses'
    WHEN name ~* 'headband' THEN 'Headband'
    WHEN name ~* 'cap|hat' THEN 'Cap'
    WHEN name ~* 'flask|bottle' THEN 'Flask'
    WHEN name ~* 'belt|waist' THEN 'Smartphone Belt'
    WHEN category = 'Hats' THEN 'Cap'
    WHEN category = 'Running Belts' THEN 'Smartphone Belt'
    WHEN category = 'Armbands' THEN 'Smartphone Armband'
    WHEN category IN ('Running Packs', 'Bags') THEN 'Hydration Vest'
    WHEN category = 'Hydration & Packs' THEN 'Flask'
    ELSE 'Smartphone Belt'
END
WHERE department = 'ACCESSORIES'
  AND category IN (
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
  );

-- SUPPORT: previous generic/legacy categories become support natures
UPDATE products
SET category = CASE
    WHEN name ~* 'knee' THEN 'Knee Support'
    WHEN name ~* 'ankle' THEN 'Ankle Brace Support'
    WHEN name ~* 'tape' THEN 'Kinesiology Tape'
    WHEN name ~* 'strip' THEN 'Support Strip'
    ELSE 'Support Strip'
END
WHERE department = 'SUPPORT'
  AND category IN (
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
  );

-- 3. Expanded constraint: all new department product natures + legacy values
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
        'running mid tight',
        -- FOOTWEAR
        'Trainers',
        'Socks',
        'Compression Socks',
        -- ACCESSORIES
        'Smartphone Armband',
        'Smartphone Belt',
        'Hydration Vest',
        'Cap',
        'Headband',
        'Sunglasses',
        'Visor',
        'Flask',
        -- SUPPORT
        'Knee Support',
        'Ankle Brace Support',
        'Kinesiology Tape',
        'Support Strip',
        -- Legacy/generic categories kept valid for backward compatibility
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
