-- ============================================================================
-- Manual KHQR payment proof review flow
--
-- Checkout creates orders in payment_status = 'PENDING' and
-- order_status = 'PENDING_VERIFICATION'. Customers submit payment proof
-- (reference ID, screenshot, optional payer/bank note) which moves the order to
-- payment_status = 'SUBMITTED_FOR_REVIEW'. Admins approve (PAID + PROCESSING,
-- stock deducted once) or reject / request resubmission (FAILED / NEEDS_PROOF).
-- ============================================================================

-- 1. Payment statuses --------------------------------------------------------
ALTER TABLE public.orders
  DROP CONSTRAINT IF EXISTS orders_payment_status_check;

ALTER TABLE public.orders
  ADD CONSTRAINT orders_payment_status_check
  CHECK (payment_status IN (
    'PENDING',
    'PENDING_VERIFICATION',
    'SUBMITTED_FOR_REVIEW',
    'PAID',
    'FAILED',
    'NEEDS_PROOF'
  ));

-- 2. Fulfillment (order_status) includes PENDING_VERIFICATION -----------------
ALTER TABLE public.orders
  DROP CONSTRAINT IF EXISTS orders_order_status_check;

ALTER TABLE public.orders
  ADD CONSTRAINT orders_order_status_check
  CHECK (order_status IN (
    'PENDING_VERIFICATION',
    'PROCESSING',
    'PACKED',
    'SHIPPED',
    'DELIVERED',
    'CANCELLED'
  ));

ALTER TABLE public.orders
  ALTER COLUMN order_status SET DEFAULT 'PENDING_VERIFICATION';

-- 3. Payment proof / manual review fields ------------------------------------
ALTER TABLE public.orders
  ADD COLUMN IF NOT EXISTS currency VARCHAR(10) NOT NULL DEFAULT 'USD',
  ADD COLUMN IF NOT EXISTS payment_reference VARCHAR(255) NULL,
  ADD COLUMN IF NOT EXISTS payment_proof_url TEXT NULL,
  ADD COLUMN IF NOT EXISTS payment_proof_path TEXT NULL,
  ADD COLUMN IF NOT EXISTS payment_payer_name VARCHAR(255) NULL,
  ADD COLUMN IF NOT EXISTS payment_bank_name VARCHAR(120) NULL,
  ADD COLUMN IF NOT EXISTS payment_account_number VARCHAR(120) NULL,
  ADD COLUMN IF NOT EXISTS payment_bank_note TEXT NULL,
  ADD COLUMN IF NOT EXISTS payment_submitted_at TIMESTAMPTZ NULL,
  ADD COLUMN IF NOT EXISTS payment_rejection_reason TEXT NULL,
  ADD COLUMN IF NOT EXISTS payment_reviewed_at TIMESTAMPTZ NULL,
  ADD COLUMN IF NOT EXISTS payment_reviewed_by UUID NULL,
  ADD COLUMN IF NOT EXISTS stock_deducted_at TIMESTAMPTZ NULL;

CREATE INDEX IF NOT EXISTS idx_orders_payment_reference
  ON public.orders(payment_reference);

COMMENT ON COLUMN public.orders.currency IS 'Order currency code (USD).';
COMMENT ON COLUMN public.orders.payment_reference IS 'Customer supplied transaction / hash / reference ID for manual payment review.';
COMMENT ON COLUMN public.orders.payment_proof_url IS 'Public URL of the uploaded payment proof screenshot.';
COMMENT ON COLUMN public.orders.payment_proof_path IS 'Object storage path of the uploaded payment proof screenshot.';
COMMENT ON COLUMN public.orders.payment_submitted_at IS 'When the customer last submitted payment proof.';
COMMENT ON COLUMN public.orders.payment_rejection_reason IS 'Reason an admin rejected payment or requested resubmission.';
COMMENT ON COLUMN public.orders.payment_reviewed_at IS 'When an admin approved/rejected the submitted payment proof.';
COMMENT ON COLUMN public.orders.payment_reviewed_by IS 'Admin user id who reviewed the payment proof.';
COMMENT ON COLUMN public.orders.stock_deducted_at IS 'When stock was deducted/locked for this order after payment approval.';

-- 4. Payment proof screenshots bucket ----------------------------------------
INSERT INTO storage.buckets (id, name, public)
VALUES ('payment-proofs', 'payment-proofs', true)
ON CONFLICT (id) DO UPDATE SET public = true;

DROP POLICY IF EXISTS "Public read access for payment proofs" ON storage.objects;
CREATE POLICY "Public read access for payment proofs"
  ON storage.objects FOR SELECT
  USING (bucket_id = 'payment-proofs');

-- 5. Atomic, idempotent payment approval -------------------------------------
-- Locks the order row, deducts stock only once, and moves the order to PAID
-- with fulfillment order_status = PROCESSING.
CREATE OR REPLACE FUNCTION public.approve_order_payment(
  p_order_id UUID,
  p_confirmed_by UUID DEFAULT NULL,
  p_note TEXT DEFAULT NULL
)
RETURNS TABLE (
  tran_id VARCHAR,
  payment_status VARCHAR,
  order_status VARCHAR,
  already_paid BOOLEAN
) AS $$
DECLARE
  v_order RECORD;
  v_item RECORD;
  v_stock INTEGER;
BEGIN
  SELECT * INTO v_order
  FROM public.orders
  WHERE id = p_order_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Order not found';
  END IF;

  IF v_order.payment_status = 'PAID' THEN
    RETURN QUERY SELECT v_order.tran_id::VARCHAR, v_order.payment_status::VARCHAR, v_order.order_status::VARCHAR, true;
    RETURN;
  END IF;

  IF v_order.order_status = 'CANCELLED' THEN
    RAISE EXCEPTION 'Cancelled orders cannot be approved';
  END IF;

  IF v_order.stock_deducted_at IS NULL THEN
    FOR v_item IN
      SELECT variant_id, quantity
      FROM public.order_items
      WHERE order_id = p_order_id
      ORDER BY variant_id
    LOOP
      SELECT stock_quantity INTO v_stock
      FROM public.product_variants
      WHERE id = v_item.variant_id
      FOR UPDATE;

      IF v_stock IS NULL THEN
        RAISE EXCEPTION 'Product variant % not found', v_item.variant_id;
      END IF;

      IF v_stock < v_item.quantity THEN
        RAISE EXCEPTION 'Insufficient stock for variant %. Available: %, Requested: %',
          v_item.variant_id, v_stock, v_item.quantity;
      END IF;

      UPDATE public.product_variants
      SET stock_quantity = stock_quantity - v_item.quantity
      WHERE id = v_item.variant_id;
    END LOOP;
  END IF;

  UPDATE public.orders
  SET payment_status = 'PAID',
      order_status = 'PROCESSING',
      payment_confirmed_at = COALESCE(payment_confirmed_at, now()),
      payment_confirmed_by = COALESCE(p_confirmed_by, payment_confirmed_by),
      payment_note = CASE
        WHEN NULLIF(btrim(COALESCE(p_note, '')), '') IS NOT NULL THEN btrim(p_note)
        ELSE payment_note
      END,
      payment_reviewed_at = now(),
      payment_reviewed_by = COALESCE(p_confirmed_by, payment_reviewed_by),
      payment_rejection_reason = NULL,
      stock_deducted_at = COALESCE(stock_deducted_at, now())
  WHERE id = p_order_id;

  RETURN QUERY SELECT v_order.tran_id::VARCHAR, 'PAID'::VARCHAR, 'PROCESSING'::VARCHAR, false;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

GRANT EXECUTE ON FUNCTION public.approve_order_payment(UUID, UUID, TEXT) TO service_role;
