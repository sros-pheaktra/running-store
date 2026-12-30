-- Product detail images shown on the storefront product page under related products.
ALTER TABLE products
    ADD COLUMN IF NOT EXISTS detail_images JSONB NOT NULL DEFAULT '[]'::jsonb;
