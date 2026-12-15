-- ============================================================================
-- KHMER PACE — Starter Catalog Seed (English + Khmer copy)
-- Run with `supabase db reset` (applied automatically after migrations).
-- Fixed UUIDs keep this file safe to re-run.
-- ============================================================================

INSERT INTO products (
    id, name, description, description_km, department, audience, category,
    base_price, fabric_details, size_guide_json, is_active
)
VALUES
    (
        '11111111-1111-4111-8111-111111111111',
        'Mekong Aero Singlet',
        'Featherweight 95gsm micro-perforated mesh engineered to dump heat during humid morning tempo runs.',
        'អាវរត់ទម្ងន់ស្រាល 95gsm មានរន្ធខ្យល់តូចៗ ជួយបញ្ចេញកំដៅបានលឿនសម្រាប់ការរត់ពេលព្រឹក។',
        'APPAREL', 'Unisex', 'Running Apparel', 34.00,
        '95gsm micro-perforated recycled polyester mesh with flatlock seams',
        '{"S":{"chest":"34-36 in","length":"26.5 in"},"M":{"chest":"36-38 in","length":"27.5 in"},"L":{"chest":"38-40 in","length":"28.5 in"},"XL":{"chest":"40-43 in","length":"29.5 in"}}'::jsonb,
        true
    ),
    (
        '22222222-2222-4222-8222-222222222222',
        'Angkor 5" Split Shorts',
        '4-way stretch outer shell with an anti-chafe brief liner and secure rear zip pocket for keys or gels.',
        'ខោរត់យឺត ៤ ទិស មានស្រទាប់ទ្រនាប់ការពារការកកិត និងហោប៉ៅរ៉ូតខាងក្រោយសម្រាប់ដាក់សោ ឬជែល។',
        'APPAREL', 'Men', 'Running Shorts', 38.00,
        '4-way stretch ripstop shell, anti-chafe brief liner, rear zip pocket',
        '{"S":{"waist":"28-30 in","hip":"36-38 in","inseam":"5 in"},"M":{"waist":"30-32 in","hip":"38-40 in","inseam":"5 in"},"L":{"waist":"32-35 in","hip":"40-43 in","inseam":"5 in"},"XL":{"waist":"35-38 in","hip":"43-46 in","inseam":"5 in"}}'::jsonb,
        true
    ),
    (
        '33333333-3333-4333-8333-333333333333',
        'Tonle Pace 2-in-1 Shorts',
        'High-waisted breathable outer short with a supportive compression inner short and side phone pocket.',
        'ខោរត់ចង្កេះខ្ពស់មានខ្យល់ចេញចូលល្អ ជាមួយខោរឹបខាងក្នុង និងហោប៉ៅចំហៀងសម្រាប់ដាក់ទូរស័ព្ទ។',
        'APPAREL', 'Women', 'Running Shorts', 42.00,
        'Lightweight woven outer short with supportive 4-way stretch compression liner',
        '{"XS":{"waist":"24-26 in","hip":"34-36 in","inseam":"4 in"},"S":{"waist":"26-28 in","hip":"36-38 in","inseam":"4 in"},"M":{"waist":"28-30 in","hip":"38-40 in","inseam":"4 in"},"L":{"waist":"30-33 in","hip":"40-43 in","inseam":"4 in"},"XL":{"waist":"33-36 in","hip":"43-46 in","inseam":"4 in"}}'::jsonb,
        true
    ),
    (
        '44444444-4444-4444-8444-444444444444',
        'Zero-Bounce Running Belt',
        'Sweat-resistant tubular waist pack that holds a 6.7" phone, keys, and two energy gels with zero bounce.',
        'ខ្សែក្រវាត់រត់ការពារញើស មិនរលាក់ អាចដាក់ទូរស័ព្ទ 6.7 អ៊ីញ សោ និងជែលថាមពលបានពីរកញ្ចប់។',
        'ACCESSORIES', 'Accessories', 'Accessories & Belts', 28.00,
        'Sweat-resistant stretch polyester with silicone grip hem and waterproof zip pocket',
        '{"OS":{"phone_fit":"Up to 6.7 in","capacity":"Keys + 2 gels","fit":"26-42 in waist"}}'::jsonb,
        true
    ),
    (
        '55555555-5555-4555-8555-555555555555',
        '500ml Soft Flask',
        'BPA-free collapsible TPU hydration flask with a high-flow bite valve that shrinks as you drink.',
        'ដបទឹកទន់ TPU គ្មានសារធាតុ BPA ងាយស្រួលបត់ និងមានក្បាលបឺតទឹកហូរលឿន។',
        'ACCESSORIES', 'Accessories', 'Hydration & Packs', 19.00,
        'BPA-free collapsible TPU body with high-flow silicone bite valve',
        '{"OS":{"capacity":"500 ml","weight":"42 g","valve":"High-flow bite valve"}}'::jsonb,
        true
    ),
    (
        '66666666-6666-4666-8666-666666666666',
        'Ultra-Light Running Cap',
        'Quick-dry laser-vented 5-panel cap with a dark underbrim to cut tropical sun glare.',
        'មួករត់ស្ងួតរហ័ស មានរន្ធខ្យល់ឡាស៊ែរ ជួយកាត់បន្ថយពន្លឺថ្ងៃចាំងភ្នែក។',
        'ACCESSORIES', 'Unisex', 'Accessories & Belts', 24.00,
        'Quick-dry recycled ripstop with laser-cut ventilation and dark anti-glare underbrim',
        '{"OS":{"fit":"Adjustable 54-60 cm","weight":"48 g","visor":"Dark underbrim"}}'::jsonb,
        true
    )
ON CONFLICT (id) DO UPDATE SET
    name = EXCLUDED.name,
    description = EXCLUDED.description,
    description_km = EXCLUDED.description_km,
    department = EXCLUDED.department,
    audience = EXCLUDED.audience,
    category = EXCLUDED.category,
    base_price = EXCLUDED.base_price,
    fabric_details = EXCLUDED.fabric_details,
    size_guide_json = EXCLUDED.size_guide_json,
    is_active = true;

INSERT INTO product_variants (
    id, product_id, size, color, color_hex, sku, stock_quantity, image_url
)
VALUES
    -- Mekong Aero Singlet
    ('a0000000-0000-4000-8000-000000010001', '11111111-1111-4111-8111-111111111111', 'S', 'Volt Black', '#0F1115', 'KP-MEK-SINGT-VBK-S', 16, 'https://placehold.co/800x800/0F1115/A3E635?text=Mekong+Aero+Singlet'),
    ('a0000000-0000-4000-8000-000000010002', '11111111-1111-4111-8111-111111111111', 'M', 'Volt Black', '#0F1115', 'KP-MEK-SINGT-VBK-M', 24, 'https://placehold.co/800x800/0F1115/A3E635?text=Mekong+Aero+Singlet'),
    ('a0000000-0000-4000-8000-000000010003', '11111111-1111-4111-8111-111111111111', 'L', 'Volt Black', '#0F1115', 'KP-MEK-SINGT-VBK-L', 18, 'https://placehold.co/800x800/0F1115/A3E635?text=Mekong+Aero+Singlet'),
    ('a0000000-0000-4000-8000-000000010004', '11111111-1111-4111-8111-111111111111', 'XL', 'Volt Black', '#0F1115', 'KP-MEK-SINGT-VBK-XL', 4, 'https://placehold.co/800x800/0F1115/A3E635?text=Mekong+Aero+Singlet'),
    ('a0000000-0000-4000-8000-000000010005', '11111111-1111-4111-8111-111111111111', 'S', 'Mekong Teal', '#115E59', 'KP-MEK-SINGT-TEAL-S', 10, 'https://placehold.co/800x800/115E59/E2E8F0?text=Mekong+Aero+Singlet+Teal'),
    ('a0000000-0000-4000-8000-000000010006', '11111111-1111-4111-8111-111111111111', 'M', 'Mekong Teal', '#115E59', 'KP-MEK-SINGT-TEAL-M', 14, 'https://placehold.co/800x800/115E59/E2E8F0?text=Mekong+Aero+Singlet+Teal'),
    ('a0000000-0000-4000-8000-000000010007', '11111111-1111-4111-8111-111111111111', 'L', 'Mekong Teal', '#115E59', 'KP-MEK-SINGT-TEAL-L', 9, 'https://placehold.co/800x800/115E59/E2E8F0?text=Mekong+Aero+Singlet+Teal'),
    ('a0000000-0000-4000-8000-000000010008', '11111111-1111-4111-8111-111111111111', 'XL', 'Mekong Teal', '#115E59', 'KP-MEK-SINGT-TEAL-XL', 0, 'https://placehold.co/800x800/115E59/E2E8F0?text=Mekong+Aero+Singlet+Teal'),

    -- Angkor 5" Split Shorts
    ('a0000000-0000-4000-8000-000000020001', '22222222-2222-4222-8222-222222222222', 'S', 'Midnight Slate', '#1E242B', 'KP-ANGKOR-SHORT-SLATE-S', 12, 'https://placehold.co/800x800/1E242B/A3E635?text=Angkor+Split+Shorts'),
    ('a0000000-0000-4000-8000-000000020002', '22222222-2222-4222-8222-222222222222', 'M', 'Midnight Slate', '#1E242B', 'KP-ANGKOR-SHORT-SLATE-M', 20, 'https://placehold.co/800x800/1E242B/A3E635?text=Angkor+Split+Shorts'),
    ('a0000000-0000-4000-8000-000000020003', '22222222-2222-4222-8222-222222222222', 'L', 'Midnight Slate', '#1E242B', 'KP-ANGKOR-SHORT-SLATE-L', 15, 'https://placehold.co/800x800/1E242B/A3E635?text=Angkor+Split+Shorts'),
    ('a0000000-0000-4000-8000-000000020004', '22222222-2222-4222-8222-222222222222', 'XL', 'Midnight Slate', '#1E242B', 'KP-ANGKOR-SHORT-SLATE-XL', 6, 'https://placehold.co/800x800/1E242B/A3E635?text=Angkor+Split+Shorts'),
    ('a0000000-0000-4000-8000-000000020005', '22222222-2222-4222-8222-222222222222', 'S', 'Signal Orange', '#FF5500', 'KP-ANGKOR-SHORT-ORG-S', 3, 'https://placehold.co/800x800/FF5500/0F1115?text=Angkor+Split+Shorts+Orange'),
    ('a0000000-0000-4000-8000-000000020006', '22222222-2222-4222-8222-222222222222', 'M', 'Signal Orange', '#FF5500', 'KP-ANGKOR-SHORT-ORG-M', 11, 'https://placehold.co/800x800/FF5500/0F1115?text=Angkor+Split+Shorts+Orange'),
    ('a0000000-0000-4000-8000-000000020007', '22222222-2222-4222-8222-222222222222', 'L', 'Signal Orange', '#FF5500', 'KP-ANGKOR-SHORT-ORG-L', 8, 'https://placehold.co/800x800/FF5500/0F1115?text=Angkor+Split+Shorts+Orange'),
    ('a0000000-0000-4000-8000-000000020008', '22222222-2222-4222-8222-222222222222', 'XL', 'Signal Orange', '#FF5500', 'KP-ANGKOR-SHORT-ORG-XL', 5, 'https://placehold.co/800x800/FF5500/0F1115?text=Angkor+Split+Shorts+Orange'),

    -- Tonle Pace 2-in-1 Shorts
    ('a0000000-0000-4000-8000-000000030001', '33333333-3333-4333-8333-333333333333', 'XS', 'Deep Teal', '#115E59', 'KP-TONLE-SHORT-TEAL-XS', 8, 'https://placehold.co/800x800/115E59/E2E8F0?text=Tonle+Pace+Shorts'),
    ('a0000000-0000-4000-8000-000000030002', '33333333-3333-4333-8333-333333333333', 'S', 'Deep Teal', '#115E59', 'KP-TONLE-SHORT-TEAL-S', 16, 'https://placehold.co/800x800/115E59/E2E8F0?text=Tonle+Pace+Shorts'),
    ('a0000000-0000-4000-8000-000000030003', '33333333-3333-4333-8333-333333333333', 'M', 'Deep Teal', '#115E59', 'KP-TONLE-SHORT-TEAL-M', 22, 'https://placehold.co/800x800/115E59/E2E8F0?text=Tonle+Pace+Shorts'),
    ('a0000000-0000-4000-8000-000000030004', '33333333-3333-4333-8333-333333333333', 'L', 'Deep Teal', '#115E59', 'KP-TONLE-SHORT-TEAL-L', 12, 'https://placehold.co/800x800/115E59/E2E8F0?text=Tonle+Pace+Shorts'),
    ('a0000000-0000-4000-8000-000000030005', '33333333-3333-4333-8333-333333333333', 'XL', 'Deep Teal', '#115E59', 'KP-TONLE-SHORT-TEAL-XL', 4, 'https://placehold.co/800x800/115E59/E2E8F0?text=Tonle+Pace+Shorts'),
    ('a0000000-0000-4000-8000-000000030006', '33333333-3333-4333-8333-333333333333', 'XS', 'Plum', '#7E22CE', 'KP-TONLE-SHORT-PLUM-XS', 5, 'https://placehold.co/800x800/7E22CE/F5F3FF?text=Tonle+Pace+Shorts+Plum'),
    ('a0000000-0000-4000-8000-000000030007', '33333333-3333-4333-8333-333333333333', 'S', 'Plum', '#7E22CE', 'KP-TONLE-SHORT-PLUM-S', 9, 'https://placehold.co/800x800/7E22CE/F5F3FF?text=Tonle+Pace+Shorts+Plum'),
    ('a0000000-0000-4000-8000-000000030008', '33333333-3333-4333-8333-333333333333', 'M', 'Plum', '#7E22CE', 'KP-TONLE-SHORT-PLUM-M', 14, 'https://placehold.co/800x800/7E22CE/F5F3FF?text=Tonle+Pace+Shorts+Plum'),
    ('a0000000-0000-4000-8000-000000030009', '33333333-3333-4333-8333-333333333333', 'L', 'Plum', '#7E22CE', 'KP-TONLE-SHORT-PLUM-L', 7, 'https://placehold.co/800x800/7E22CE/F5F3FF?text=Tonle+Pace+Shorts+Plum'),
    ('a0000000-0000-4000-8000-000000030010', '33333333-3333-4333-8333-333333333333', 'XL', 'Plum', '#7E22CE', 'KP-TONLE-SHORT-PLUM-XL', 0, 'https://placehold.co/800x800/7E22CE/F5F3FF?text=Tonle+Pace+Shorts+Plum'),

    -- Zero-Bounce Running Belt
    ('a0000000-0000-4000-8000-000000040001', '44444444-4444-4444-8444-444444444444', 'OS', 'Volt Black', '#0F1115', 'KP-ZERO-BELT-VBK-OS', 30, 'https://placehold.co/800x800/0F1115/A3E635?text=Zero-Bounce+Running+Belt'),
    ('a0000000-0000-4000-8000-000000040002', '44444444-4444-4444-8444-444444444444', 'OS', 'Signal Orange', '#FF5500', 'KP-ZERO-BELT-ORG-OS', 14, 'https://placehold.co/800x800/FF5500/0F1115?text=Zero-Bounce+Running+Belt'),

    -- 500ml Soft Flask
    ('a0000000-0000-4000-8000-000000050001', '55555555-5555-4555-8555-555555555555', 'OS', 'Smoke Grey', '#6B7280', 'KP-SOFTFLASK-500-GRY-OS', 22, 'https://placehold.co/800x800/6B7280/FFFFFF?text=500ml+Soft+Flask'),
    ('a0000000-0000-4000-8000-000000050002', '55555555-5555-4555-8555-555555555555', 'OS', 'Volt', '#A3E635', 'KP-SOFTFLASK-500-VLT-OS', 4, 'https://placehold.co/800x800/A3E635/0F1115?text=500ml+Soft+Flask+Volt'),

    -- Ultra-Light Running Cap
    ('a0000000-0000-4000-8000-000000060001', '66666666-6666-4666-8666-666666666666', 'OS', 'Stone', '#D6D3D1', 'KP-ULTRACAP-STN-OS', 15, 'https://placehold.co/800x800/D6D3D1/0F1115?text=Ultra-Light+Running+Cap'),
    ('a0000000-0000-4000-8000-000000060002', '66666666-6666-4666-8666-666666666666', 'OS', 'Black', '#0F1115', 'KP-ULTRACAP-BLK-OS', 22, 'https://placehold.co/800x800/0F1115/A3E635?text=Ultra-Light+Running+Cap'),
    ('a0000000-0000-4000-8000-000000060003', '66666666-6666-4666-8666-666666666666', 'OS', 'Signal Orange', '#FF5500', 'KP-ULTRACAP-ORG-OS', 3, 'https://placehold.co/800x800/FF5500/0F1115?text=Ultra-Light+Running+Cap+Orange')
ON CONFLICT (id) DO UPDATE SET
    product_id = EXCLUDED.product_id,
    size = EXCLUDED.size,
    color = EXCLUDED.color,
    color_hex = EXCLUDED.color_hex,
    sku = EXCLUDED.sku,
    stock_quantity = EXCLUDED.stock_quantity,
    image_url = EXCLUDED.image_url;
