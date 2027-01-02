-- ============================================================================
-- Admin-configurable Store Settings (Shipping, KHQR, Telegram Alert Rules)
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.store_settings (
  id TEXT PRIMARY KEY DEFAULT 'default',
  shipping_fee NUMERIC(10, 2) NOT NULL DEFAULT 2.00 CHECK (shipping_fee >= 0),
  free_shipping_threshold NUMERIC(10, 2) NULL CHECK (free_shipping_threshold IS NULL OR free_shipping_threshold >= 0),
  bakong_account_id VARCHAR(120) NOT NULL DEFAULT '',
  bakong_merchant_name VARCHAR(120) NOT NULL DEFAULT 'Glit',
  bakong_merchant_city VARCHAR(120) NOT NULL DEFAULT 'Phnom Penh',
  telegram_admin_chat_id TEXT NULL,
  notify_buyer_pending BOOLEAN NOT NULL DEFAULT true,
  notify_admin_proof_submitted BOOLEAN NOT NULL DEFAULT true,
  notify_buyer_paid BOOLEAN NOT NULL DEFAULT true,
  notify_buyer_shipped BOOLEAN NOT NULL DEFAULT true,
  notify_buyer_delivered BOOLEAN NOT NULL DEFAULT true,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
  updated_by UUID NULL,
  CONSTRAINT store_settings_singleton CHECK (id = 'default')
);

ALTER TABLE public.store_settings ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Service role full access on store_settings" ON public.store_settings;
CREATE POLICY "Service role full access on store_settings"
  ON public.store_settings FOR ALL
  USING (auth.role() = 'service_role');

INSERT INTO public.store_settings (id)
VALUES ('default')
ON CONFLICT (id) DO NOTHING;
