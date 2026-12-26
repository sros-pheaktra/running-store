-- Replace zone-based delivery with flat $2.00 shipping and a Google Maps selected location.
ALTER TABLE orders DROP COLUMN IF EXISTS delivery_zone;

ALTER TABLE orders ADD COLUMN IF NOT EXISTS shipping_lat DOUBLE PRECISION;
ALTER TABLE orders ADD COLUMN IF NOT EXISTS shipping_lng DOUBLE PRECISION;
ALTER TABLE orders ADD COLUMN IF NOT EXISTS map_url TEXT;
