-- ============================================================================
-- Add FOOTWEAR and SUPPORT departments
-- ============================================================================

ALTER TABLE products
    DROP CONSTRAINT IF EXISTS products_department_check;

ALTER TABLE products
    ADD CONSTRAINT products_department_check
    CHECK (department IN ('APPAREL', 'FOOTWEAR', 'ACCESSORIES', 'SUPPORT'));
