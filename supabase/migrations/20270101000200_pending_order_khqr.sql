-- ============================================================================
-- Pending order reuse + persisted KHQR snapshot
--
-- Checkout reuses an authenticated user's active PENDING order when the cart
-- signature matches and the KHQR has not expired. Otherwise old pending orders
-- are cancelled (releasing any deducted stock) and a new order + QR are created.
-- ============================================================================

ALTER TABLE public.orders
  ADD COLUMN IF NOT EXISTS cart_signature TEXT,
  ADD COLUMN IF NOT EXISTS khqr_string TEXT,
  ADD COLUMN IF NOT EXISTS khqr_md5 VARCHAR(32),
  ADD COLUMN IF NOT EXISTS expires_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS khqr_deeplink TEXT,
  ADD COLUMN IF NOT EXISTS cancelled_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS cancellation_reason VARCHAR(50);

CREATE INDEX IF NOT EXISTS idx_orders_pending_user
  ON public.orders(user_id, expires_at)
  WHERE payment_status = 'PENDING' AND order_status = 'PENDING_VERIFICATION';

CREATE INDEX IF NOT EXISTS idx_orders_cart_signature
  ON public.orders(user_id, cart_signature);

CREATE INDEX IF NOT EXISTS idx_orders_khqr_md5
  ON public.orders(khqr_md5);

COMMENT ON COLUMN public.orders.cart_signature IS
  'SHA-256 signature of sorted variant_id:qty, promo code, delivery fee and address.';
COMMENT ON COLUMN public.orders.khqr_string IS
  'Generated Bakong KHQR payload string, reused while the pending order is active.';
COMMENT ON COLUMN public.orders.khqr_md5 IS
  'MD5 of the generated Bakong KHQR string used for verification.';
COMMENT ON COLUMN public.orders.expires_at IS
  'Expiry timestamp of the generated KHQR code.';
COMMENT ON COLUMN public.orders.khqr_deeplink IS
  'Optional Bakong app deeplink generated for the stored KHQR string.';
COMMENT ON COLUMN public.orders.cancelled_at IS
  'When the pending order was cancelled or expired.';
COMMENT ON COLUMN public.orders.cancellation_reason IS
  'Reason a pending order was cancelled (USER_CANCELLED, CART_CHANGED, QR_EXPIRED).';

-- Atomically cancels a PENDING order. Stock is only restored when this order
-- actually had stock deducted, so the common pending-order path never touches
-- inventory and repeated cancellations are idempotent.
CREATE OR REPLACE FUNCTION public.cancel_pending_order(
  p_order_id UUID,
  p_reason TEXT DEFAULT NULL
)
RETURNS TABLE (
  tran_id VARCHAR,
  cancelled BOOLEAN
) AS $$
DECLARE
  v_order RECORD;
  v_reason VARCHAR(50);
BEGIN
  SELECT * INTO v_order
  FROM public.orders
  WHERE id = p_order_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Order not found';
  END IF;

  IF v_order.payment_status <> 'PENDING'
     OR v_order.order_status = 'CANCELLED'
     OR v_order.payment_status = 'PAID' THEN
    RETURN QUERY SELECT v_order.tran_id::VARCHAR, false;
    RETURN;
  END IF;

  IF v_order.stock_deducted_at IS NOT NULL THEN
    PERFORM public.restore_variant_stock(p_order_id);
  END IF;

  v_reason := LEFT(
    COALESCE(NULLIF(btrim(COALESCE(p_reason, '')), ''), 'CANCELLED'),
    50
  );

  UPDATE public.orders
  SET payment_status = 'FAILED',
      order_status = 'CANCELLED',
      cancelled_at = COALESCE(cancelled_at, now()),
      cancellation_reason = v_reason,
      stock_deducted_at = NULL
  WHERE id = p_order_id;

  RETURN QUERY SELECT v_order.tran_id::VARCHAR, true;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

GRANT EXECUTE ON FUNCTION public.cancel_pending_order(UUID, TEXT) TO service_role;
