-- ============================================================================
-- Top announcement bar items managed from Admin -> Home Content
-- ============================================================================

CREATE TABLE IF NOT EXISTS announcement_items (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    text TEXT NOT NULL,
    text_km TEXT,
    icon VARCHAR(32) NOT NULL DEFAULT 'none'
        CHECK (icon IN ('none', 'truck', 'qrcode', 'sparkles', 'tag', 'megaphone')),
    link_url TEXT,
    sort_order INT NOT NULL DEFAULT 0,
    is_active BOOLEAN NOT NULL DEFAULT true,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

CREATE INDEX IF NOT EXISTS idx_announcement_items_sort
    ON announcement_items(sort_order, created_at);

ALTER TABLE announcement_items ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Public can read announcement items" ON announcement_items;
CREATE POLICY "Public can read announcement items"
    ON announcement_items FOR SELECT
    USING (true);

-- Seed the default announcement bar items only when the table is empty
INSERT INTO announcement_items (text, text_km, icon, sort_order, is_active)
SELECT v.text, v.text_km, v.icon, v.sort_order, v.is_active
FROM (
    VALUES
        (
            'Phnom Penh Same-Day / Next-Day ($2.00)',
            'ភ្នំពេញ ដឹកថ្ងៃតែមួយ / ថ្ងៃបន្ទាប់ ($2.00)',
            'truck',
            0,
            true
        ),
        (
            'Provincial Cambodia 1–3 Days ($2.00)',
            'បណ្តាខេត្តកម្ពុជា ១–៣ ថ្ងៃ ($2.00)',
            'truck',
            1,
            true
        ),
        (
            'Instant Bakong KHQR',
            'Bakong KHQR ភ្លាមៗ',
            'qrcode',
            2,
            true
        )
) AS v(text, text_km, icon, sort_order, is_active)
WHERE NOT EXISTS (SELECT 1 FROM announcement_items);

-- Enable realtime broadcasts for announcement_items idempotently
DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime')
       AND NOT EXISTS (
           SELECT 1
           FROM pg_publication_tables
           WHERE pubname = 'supabase_realtime'
             AND schemaname = 'public'
             AND tablename = 'announcement_items'
       ) THEN
        ALTER PUBLICATION supabase_realtime ADD TABLE public.announcement_items;
    END IF;
END $$;
