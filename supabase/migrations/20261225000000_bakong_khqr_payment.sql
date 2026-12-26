-- ============================================================================
-- Bakong Open API dynamic KHQR payment tracking
-- ============================================================================

ALTER TABLE orders
    ADD COLUMN IF NOT EXISTS payment_md5 VARCHAR(32);

ALTER TABLE orders
    ADD COLUMN IF NOT EXISTS payment_provider VARCHAR(30) NOT NULL DEFAULT 'BAKONG_KHQR';

CREATE INDEX IF NOT EXISTS idx_orders_payment_md5 ON orders(payment_md5);

COMMENT ON COLUMN orders.payment_md5 IS 'MD5 hash of the generated dynamic Bakong KHQR, used with /v1/check_transaction_by_md5';
COMMENT ON COLUMN orders.payment_provider IS 'Payment provider for this order (BAKONG_KHQR)';
