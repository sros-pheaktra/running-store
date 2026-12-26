-- ============================================================================
-- Enable Supabase Realtime broadcasts for Admin & Staff views
-- ============================================================================

-- Allow authenticated admin/staff users to receive realtime SELECT events
-- under Row-Level Security. (Mutations still go through the Express backend.)
DROP POLICY IF EXISTS "Admin and staff can view all products" ON products;
CREATE POLICY "Admin and staff can view all products"
    ON products FOR SELECT
    USING (
        (auth.jwt() -> 'app_metadata' ->> 'role') IN ('admin', 'staff')
    );

DROP POLICY IF EXISTS "Admin and staff can view all product variants" ON product_variants;
CREATE POLICY "Admin and staff can view all product variants"
    ON product_variants FOR SELECT
    USING (
        (auth.jwt() -> 'app_metadata' ->> 'role') IN ('admin', 'staff')
    );

DROP POLICY IF EXISTS "Admin and staff can view all orders" ON orders;
CREATE POLICY "Admin and staff can view all orders"
    ON orders FOR SELECT
    USING (
        (auth.jwt() -> 'app_metadata' ->> 'role') IN ('admin', 'staff')
    );

DROP POLICY IF EXISTS "Admin and staff can view all order items" ON order_items;
CREATE POLICY "Admin and staff can view all order items"
    ON order_items FOR SELECT
    USING (
        (auth.jwt() -> 'app_metadata' ->> 'role') IN ('admin', 'staff')
    );

-- Add tables to the supabase_realtime publication idempotently
DO $$
DECLARE
    tbl TEXT;
BEGIN
    IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') THEN
        FOREACH tbl IN ARRAY ARRAY[
            'products',
            'product_variants',
            'orders',
            'order_items',
            'hero_slides',
            'event_slides'
        ]
        LOOP
            IF EXISTS (
                SELECT 1
                FROM information_schema.tables
                WHERE table_schema = 'public' AND table_name = tbl
            ) AND NOT EXISTS (
                SELECT 1
                FROM pg_publication_tables
                WHERE pubname = 'supabase_realtime'
                  AND schemaname = 'public'
                  AND tablename = tbl
            ) THEN
                EXECUTE format('ALTER PUBLICATION supabase_realtime ADD TABLE public.%I', tbl);
            END IF;
        END LOOP;
    END IF;
END $$;
