-- Optional courier and tracking details shown to customers in Shipping DMs.
ALTER TABLE public.orders
  ADD COLUMN IF NOT EXISTS courier_name TEXT,
  ADD COLUMN IF NOT EXISTS tracking_number TEXT;

COMMENT ON COLUMN public.orders.courier_name IS 'Delivery partner name used in shipped notifications.';
COMMENT ON COLUMN public.orders.tracking_number IS 'Courier tracking number used in shipped notifications.';
