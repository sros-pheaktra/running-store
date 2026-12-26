-- ============================================================================
-- Home carousel content managed from admin (hero + upcoming event)
-- ============================================================================

CREATE TABLE IF NOT EXISTS hero_slides (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    desktop_image_url TEXT NOT NULL,
    mobile_image_url TEXT,
    primary_to TEXT,
    sort_order INT NOT NULL DEFAULT 0,
    is_active BOOLEAN NOT NULL DEFAULT true,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

CREATE TABLE IF NOT EXISTS event_slides (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    image_url TEXT NOT NULL,
    alt_text TEXT,
    link_url TEXT,
    title TEXT,
    description TEXT,
    date TEXT,
    sort_order INT NOT NULL DEFAULT 0,
    is_active BOOLEAN NOT NULL DEFAULT true,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

ALTER TABLE event_slides ADD COLUMN IF NOT EXISTS link_url TEXT;
ALTER TABLE event_slides ADD COLUMN IF NOT EXISTS title TEXT;
ALTER TABLE event_slides ADD COLUMN IF NOT EXISTS description TEXT;
ALTER TABLE event_slides ADD COLUMN IF NOT EXISTS date TEXT;

CREATE INDEX IF NOT EXISTS idx_hero_slides_sort ON hero_slides(sort_order, created_at);
CREATE INDEX IF NOT EXISTS idx_event_slides_sort ON event_slides(sort_order, created_at);

ALTER TABLE hero_slides ENABLE ROW LEVEL SECURITY;
ALTER TABLE event_slides ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Public can read hero slides" ON hero_slides;
CREATE POLICY "Public can read hero slides"
    ON hero_slides FOR SELECT
    USING (true);

DROP POLICY IF EXISTS "Public can read event slides" ON event_slides;
CREATE POLICY "Public can read event slides"
    ON event_slides FOR SELECT
    USING (true);
