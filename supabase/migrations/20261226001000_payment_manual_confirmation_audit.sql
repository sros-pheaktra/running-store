-- Manual payment confirmation audit fields (used when Bakong verification API is unavailable
-- but funds were confirmed in the merchant account).
ALTER TABLE public.orders
  ADD COLUMN IF NOT EXISTS payment_confirmed_at TIMESTAMPTZ NULL,
  ADD COLUMN IF NOT EXISTS payment_confirmed_by UUID NULL,
  ADD COLUMN IF NOT EXISTS payment_note TEXT NULL;

COMMENT ON COLUMN public.orders.payment_confirmed_at IS 'When payment was manually confirmed by an admin (fallback when gateway verification is unavailable).';
COMMENT ON COLUMN public.orders.payment_confirmed_by IS 'Admin user id who manually confirmed payment.';
COMMENT ON COLUMN public.orders.payment_note IS 'Manual payment confirmation note/audit reason.';
