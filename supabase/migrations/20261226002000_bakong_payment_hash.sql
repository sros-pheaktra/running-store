-- Store the 64-char Bakong full transaction hash returned by successful MD5 checks.
-- Allows subsequent re-checks via POST /v1/check_transaction_by_hash (or hash_list)
-- when MD5 lookup is unavailable.
ALTER TABLE public.orders
  ADD COLUMN IF NOT EXISTS payment_hash VARCHAR(128);

CREATE INDEX IF NOT EXISTS idx_orders_payment_hash ON public.orders(payment_hash);

COMMENT ON COLUMN public.orders.payment_hash IS 'Full 64-char Bakong transaction hash (data.hash) captured after successful payment verification; used with /v1/check_transaction_by_hash';
