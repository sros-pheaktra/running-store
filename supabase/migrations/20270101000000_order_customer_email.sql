-- Optional real email address supplied by the customer for order receipts.
-- Telegram accounts use synthetic auth emails internally, so this column is
-- intentionally separate and nullable.
ALTER TABLE orders ADD COLUMN IF NOT EXISTS customer_email VARCHAR(320);
