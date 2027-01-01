-- ============================================================================
-- Pending-proof stock reservation (TTL), checkout idempotency key,
-- receipt lock on confirmation, and abandoned-order expiration cleanup.
-- ============================================================================

-- 1. Idempotency key & receipt lock columns ---------------------------------
ALTER TABLE public.orders
  ADD COLUMN IF NOT EXISTS idempotency_key VARCHAR(128),
  ADD COLUMN IF NOT EXISTS receipt_locked_at TIMESTAMPTZ;

CREATE UNIQUE INDEX IF NOT EXISTS idx_orders_idempotency_key
  ON public.orders(idempotency_key)
  WHERE idempotency_key IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_orders_expired_pending
  ON public.orders(expires_at)
  WHERE payment_status = 'PENDING' AND order_status = 'PENDING_VERIFICATION';

COMMENT ON COLUMN public.orders.idempotency_key IS
  'Client-generated idempotency key per checkout attempt to prevent duplicate pending orders.';
COMMENT ON COLUMN public.orders.receipt_locked_at IS
  'Timestamp when payment was confirmed and the receipt snapshot was locked.';

-- 2. Atomic TTL stock reservation for a newly created PENDING order ----------
CREATE OR REPLACE FUNCTION public.reserve_order_stock(p_order_id UUID)
RETURNS VOID AS $$
DECLARE
  v_order RECORD;
BEGIN
  SELECT id, payment_status, order_status, stock_deducted_at
  INTO v_order
  FROM public.orders
  WHERE id = p_order_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Order not found';
  END IF;

  IF v_order.order_status = 'CANCELLED' OR v_order.payment_status = 'FAILED' THEN
    RAISE EXCEPTION 'Cannot reserve stock for a cancelled or failed order';
  END IF;

  IF v_order.stock_deducted_at IS NOT NULL THEN
    RETURN;
  END IF;

  PERFORM public.deduct_variant_stock(p_order_id);

  UPDATE public.orders
  SET stock_deducted_at = now()
  WHERE id = p_order_id;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

GRANT EXECUTE ON FUNCTION public.reserve_order_stock(UUID) TO service_role;

-- 3. Guarded payment approval: lock receipt & prevent approving FAILED/CANCELLED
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

  IF v_order.order_status = 'CANCELLED' OR v_order.payment_status = 'FAILED' THEN
    RAISE EXCEPTION 'Cancelled or failed orders cannot be approved';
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
      stock_deducted_at = COALESCE(stock_deducted_at, now()),
      receipt_locked_at = COALESCE(receipt_locked_at, now())
  WHERE id = p_order_id;

  RETURN QUERY SELECT v_order.tran_id::VARCHAR, 'PAID'::VARCHAR, 'PROCESSING'::VARCHAR, false;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

GRANT EXECUTE ON FUNCTION public.approve_order_payment(UUID, UUID, TEXT) TO service_role;

-- 4. Atomic abandoned pending-order cleanup (releases expired TTL holds) ----
CREATE OR REPLACE FUNCTION public.expire_abandoned_pending_orders(p_limit INTEGER DEFAULT 100)
RETURNS TABLE (
  expired_count INTEGER,
  expired_tran_ids TEXT[]
) AS $$
DECLARE
  v_order RECORD;
  v_count INTEGER := 0;
  v_tran_ids TEXT[] := ARRAY[]::TEXT[];
BEGIN
  FOR v_order IN
    SELECT id, tran_id, stock_deducted_at
    FROM public.orders
    WHERE payment_status = 'PENDING'
      AND order_status = 'PENDING_VERIFICATION'
      AND expires_at IS NOT NULL
      AND expires_at <= now()
    ORDER BY expires_at ASC
    LIMIT GREATEST(1, LEAST(COALESCE(p_limit, 100), 500))
    FOR UPDATE SKIP LOCKED
  LOOP
    IF v_order.stock_deducted_at IS NOT NULL THEN
      PERFORM public.restore_variant_stock(v_order.id);
    END IF;

    UPDATE public.orders
    SET payment_status = 'FAILED',
        order_status = 'CANCELLED',
        cancelled_at = COALESCE(cancelled_at, now()),
        cancellation_reason = 'RESERVATION_EXPIRED',
        stock_deducted_at = NULL
    WHERE id = v_order.id;

    v_count := v_count + 1;
    v_tran_ids := array_append(v_tran_ids, v_order.tran_id::TEXT);
  END LOOP;

  RETURN QUERY SELECT v_count, v_tran_ids;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

GRANT EXECUTE ON FUNCTION public.expire_abandoned_pending_orders(INTEGER) TO service_role;
