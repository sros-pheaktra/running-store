-- ============================================================================
-- Customer product reviews (signed-in shoppers, one review per product)
-- ============================================================================

CREATE TABLE IF NOT EXISTS product_reviews (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    product_id UUID NOT NULL REFERENCES products(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    author_name VARCHAR(120) NOT NULL,
    rating SMALLINT NOT NULL CHECK (rating BETWEEN 1 AND 5),
    title VARCHAR(160) NOT NULL,
    body TEXT NOT NULL,
    fit_verdict VARCHAR(10) NOT NULL DEFAULT 'true'
        CHECK (fit_verdict IN ('small', 'true', 'large')),
    size VARCHAR(40),
    color VARCHAR(80),
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    CONSTRAINT product_reviews_one_per_user UNIQUE (product_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_product_reviews_product_id ON product_reviews(product_id);
CREATE INDEX IF NOT EXISTS idx_product_reviews_user_id ON product_reviews(user_id);

ALTER TABLE product_reviews ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Public can read product reviews" ON product_reviews;
CREATE POLICY "Public can read product reviews"
    ON product_reviews FOR SELECT
    USING (true);

DROP POLICY IF EXISTS "Users can create their own reviews" ON product_reviews;
CREATE POLICY "Users can create their own reviews"
    ON product_reviews FOR INSERT
    WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can update their own reviews" ON product_reviews;
CREATE POLICY "Users can update their own reviews"
    ON product_reviews FOR UPDATE
    USING (auth.uid() = user_id)
    WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can delete their own reviews" ON product_reviews;
CREATE POLICY "Users can delete their own reviews"
    ON product_reviews FOR DELETE
    USING (auth.uid() = user_id);
