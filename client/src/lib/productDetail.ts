import { TranslationKey } from '../i18n';
import { Product, ProductReview, ProductVariant } from '../types';

export type FitVerdict = 'true' | 'small' | 'large';

export interface Colorway {
  color: string;
  hex: string;
  imageUrl: string;
}

export interface GalleryImage {
  url: string;
  color: string;
}

export interface ProductPricing {
  current: number;
  compareAt: number | null;
  discountPct: number;
}

export interface FitProfile {
  verdict: FitVerdict;
  percentages: Record<FitVerdict, number>;
}

export interface ReviewSummary {
  rating: number;
  count: number;
  distribution: Record<1 | 2 | 3 | 4 | 5, number>;
}
export interface CustomerReview {
  id: string;
  author: string;
  rating: number;
  titleKey: TranslationKey;
  bodyKey: TranslationKey;
  timeKey: TranslationKey;
  timeCount: number;
  size: string;
  color: string;
  fitVerdict: FitVerdict;
  /** Present for real DB-backed reviews submitted by signed-in shoppers. */
  title?: string;
  body?: string;
  timeLabel?: string;
  isUserReview?: boolean;
}

export interface ProductSpecs {
  weightGrams: number | null;
  dropMm: number | null;
  stackHeightMm: number | null;
  supportKey: TranslationKey;
  surfaceKey: TranslationKey;
}

export interface SizeChartMeasurement {
  metric: string;
  value: string;
}

export interface SizeChartRow {
  size: string;
  eu: string;
  us: string;
  uk: string;
  cm: string;
  measurements: SizeChartMeasurement[];
  carried: boolean;
}

export interface InitialSelection {
  color: string;
  size: string;
}

export function placeholderProductImage(name: string): string {
  return `https://placehold.co/800x800/0F1115/A3E635?text=${encodeURIComponent(name)}`;
}

export function hashString(value: string): number {
  let hash = 0;
  for (let index = 0; index < value.length; index += 1) {
    hash = (hash * 31 + value.charCodeAt(index)) | 0;
  }
  return Math.abs(hash);
}

export function normalizeHex(value: string | null | undefined, fallback = '#0F1115'): string {
  const raw = (value || '').trim();
  if (/^#[0-9a-fA-F]{6}$/.test(raw)) return raw.toUpperCase();
  if (/^[0-9a-fA-F]{6}$/.test(raw)) return `#${raw.toUpperCase()}`;
  return fallback;
}

/** Picks a readable check-mark color on top of a swatch. */
export function getContrastText(hex: string): string {
  const clean = normalizeHex(hex).replace('#', '');
  const red = parseInt(clean.slice(0, 2), 16);
  const green = parseInt(clean.slice(2, 4), 16);
  const blue = parseInt(clean.slice(4, 6), 16);
  const luminance = (0.299 * red + 0.587 * green + 0.114 * blue) / 255;
  return luminance > 0.62 ? '#0F1115' : '#FFFFFF';
}

export function getColorways(product: Product): Colorway[] {
  const map = new Map<string, Colorway>();
  const upsert = (
    color: string | null | undefined,
    hex: string | null | undefined,
    imageUrl: string | null | undefined
  ) => {
    if (!color) return;
    const url = (imageUrl || '').trim();
    const existing = map.get(color);
    if (existing) {
      if (!existing.imageUrl && url) existing.imageUrl = url;
      return;
    }
    map.set(color, { color, hex: normalizeHex(hex), imageUrl: url });
  };
  for (const image of product.color_images || []) {
    upsert(image?.color, image?.hex, image?.image_url);
  }
  for (const variant of product.variants || []) {
    upsert(variant?.color, variant?.color_hex, variant?.image_url);
  }
  return Array.from(map.values());
}

export function getInitialSizeForColor(product: Product, color: string): string {
  const variants = (product.variants || []).filter((variant) => variant.color === color);
  if (variants.length === 0) return '';
  if (variants.length === 1 && variants[0].size === 'OS') return 'OS';
  return variants.find((variant) => variant.stock_quantity > 0)?.size || '';
}

export function getInitialSelection(product: Product): InitialSelection {
  const colorways = getColorways(product);
  const variants = product.variants || [];
  const color =
    colorways.find((colorway) =>
      variants.some(
        (variant) => variant.color === colorway.color && variant.stock_quantity > 0
      )
    )?.color ||
    colorways[0]?.color ||
    variants[0]?.color ||
    '';
  return { color, size: getInitialSizeForColor(product, color) };
}

export function getGalleryImages(product: Product, activeColor: string): GalleryImage[] {
  const images: GalleryImage[] = [];
  const seen = new Set<string>();
  const add = (url: string | null | undefined, color: string) => {
    const trimmed = (url || '').trim();
    if (!trimmed || seen.has(trimmed)) return;
    seen.add(trimmed);
    images.push({ url: trimmed, color: color || activeColor || 'Default' });
  };

  (product.color_images || [])
    .filter((image) => image.color === activeColor)
    .forEach((image) => add(image.image_url, image.color));
  (product.variants || [])
    .filter((variant) => variant.color === activeColor)
    .forEach((variant) => add(variant.image_url, variant.color));
  const colorImageUrls = new Set(
    (product.color_images || [])
      .map((image) => (image.image_url || '').trim())
      .filter(Boolean)
  );
  const productImage = (product.image_url || '').trim();
  if (productImage && (images.length === 0 || !colorImageUrls.has(productImage))) {
    add(productImage, activeColor);
  }

  if (images.length === 0) {
    (product.color_images || []).forEach((image) => add(image.image_url, image.color));
    (product.variants || []).forEach((variant) => add(variant.image_url, variant.color));
  }
  if (images.length === 0) {
    images.push({
      url: placeholderProductImage(product.name),
      color: activeColor || 'Default',
    });
  }
  return images;
}

export function getProductCardImage(product: Product): string {
  return (
    (product.color_images || []).find((image) => image.image_url)?.image_url ||
    product.image_url ||
    (product.variants || []).find((variant) => variant.image_url)?.image_url ||
    placeholderProductImage(product.name)
  );
}

export function getPricing(product: Product, variant?: ProductVariant | null): ProductPricing {
  const basePrice = Number(product.base_price) || 0;
  const overrideRaw = variant?.price_override;
  const override =
    overrideRaw !== null && overrideRaw !== undefined && String(overrideRaw).trim() !== ''
      ? Number(overrideRaw)
      : Number.NaN;
  const current = Number.isFinite(override) && override > 0 ? override : basePrice;

  const compareRaw = product.compare_at_price;
  const compareNumber =
    compareRaw !== null && compareRaw !== undefined && String(compareRaw).trim() !== ''
      ? Number(compareRaw)
      : Number.NaN;
  let compareAt: number | null =
    Number.isFinite(compareNumber) && compareNumber > current ? compareNumber : null;
  if (compareAt === null && current < basePrice) compareAt = basePrice;

  const discountPct = compareAt
    ? Math.max(0, Math.round(((compareAt - current) / compareAt) * 100))
    : 0;

  return { current, compareAt, discountPct };
}

export function getFitProfile(product: Product): FitProfile {
  const note = `${product.fit_note || ''}`.toLowerCase();
  let verdict: FitVerdict = 'true';
  if (/(runs?\s+large|size\s+down|roomy|relaxed|oversized|generous)/.test(note)) {
    verdict = 'large';
  } else if (/(runs?\s+small|size\s+up|a\s+size\s+up|tight\s+fit|snug)/.test(note)) {
    verdict = 'small';
  } else if (
    [
      'Compression Socks',
      'Sports Bra',
      'Knee Support',
      'Ankle Brace Support',
      'Calf Support',
      'Thigh Brace Support',
    ].includes(product.category)
  ) {
    verdict = 'small';
  } else if (['Trousers', 'Windbreaker', 'Backpack'].includes(product.category)) {
    verdict = 'large';
  }

  const jitter = hashString(`${product.id}:${product.category}`) % 7;
  let percentages: Record<FitVerdict, number>;
  if (verdict === 'small') {
    percentages = { small: 58 + jitter, true: 35 - jitter, large: 7 };
  } else if (verdict === 'large') {
    percentages = { small: 7, true: 35 - jitter, large: 58 + jitter };
  } else {
    percentages = { small: 10 + jitter, true: 80 - jitter * 2, large: 10 + jitter };
  }
  return { verdict, percentages };
}

export function getReviewSummary(product: Product): ReviewSummary {
  const seed = hashString(product.id || product.name);
  const rating = Number((4.4 + (seed % 6) * 0.1).toFixed(1));
  const count = 48 + (seed % 173);
  const five = Math.round(60 + (rating - 4.4) * 35);
  const four = Math.round(22 - (rating - 4.4) * 10);
  const three = Math.max(2, 100 - five - four - 5);
  const tail = Math.max(0, 100 - five - four - three);
  const two = Math.floor(tail * 0.6);
  const one = Math.max(0, tail - two);
  return {
    rating,
    count,
    distribution: { 5: five, 4: four, 3: three, 2: two, 1: one },
  };
}

const REVIEW_AUTHORS = ['Sokha M.', 'Dara K.', 'Bopha L.', 'Vichea T.'];

export function getCustomerReviews(product: Product): CustomerReview[] {
  const seed = hashString(`${product.id}:customer-reviews`);
  const fitVerdict = getFitProfile(product).verdict;
  const carriedSizes = buildSizeChartRows(product)
    .filter((row) => row.carried)
    .map((row) => row.size);
  const sizes = carriedSizes.length > 0 ? carriedSizes : ['OS'];
  const colors = getColorways(product).map((colorway) => colorway.color);
  const colorOptions = colors.length > 0 ? colors : [''];

  const templates: Array<{
    rating: number;
    timeKey: TranslationKey;
    timeCount: number;
    verdict: FitVerdict;
  }> = [
    {
      rating: 5,
      timeKey: 'reviews.time.daysAgo',
      timeCount: 4 + (seed % 5),
      verdict: fitVerdict,
    },
    {
      rating: 5,
      timeKey: 'reviews.time.weeksAgo',
      timeCount: 2 + ((seed >> 2) % 2),
      verdict: 'true',
    },
    {
      rating: 4,
      timeKey: 'reviews.time.weeksAgo',
      timeCount: 3 + ((seed >> 3) % 3),
      verdict: fitVerdict,
    },
  ];

  return templates.map((template, index) => ({
    id: `${product.id}-review-${index + 1}`,
    author: REVIEW_AUTHORS[(seed + index) % REVIEW_AUTHORS.length],
    rating: template.rating,
    titleKey: `reviews.sample.${index + 1}.title` as TranslationKey,
    bodyKey: `reviews.sample.${index + 1}.body` as TranslationKey,
    timeKey: template.timeKey,
    timeCount: template.timeCount,
    size: sizes[(seed + index) % sizes.length],
    color: colorOptions[(seed + index) % colorOptions.length],
    fitVerdict: template.verdict,
  }));
}

export function formatReviewDate(iso: string, language: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  try {
    return new Intl.DateTimeFormat(language === 'km' ? 'km-KH' : 'en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    }).format(date);
  } catch {
    return date.toLocaleDateString();
  }
}

/** Real submitted reviews first, followed by the localized sample cards. */
export function mergeCustomerReviews(
  product: Product,
  liveReviews: ProductReview[],
  language: string
): CustomerReview[] {
  const real: CustomerReview[] = liveReviews.map((review) => ({
    id: `live-${review.id}`,
    author: review.author_name || 'Runner',
    rating: Math.min(5, Math.max(1, Number(review.rating) || 5)),
    titleKey: 'reviews.sample.1.title',
    bodyKey: 'reviews.sample.1.body',
    timeKey: 'reviews.time.daysAgo',
    timeCount: 0,
    size: review.size || 'OS',
    color: review.color || '',
    fitVerdict: (['small', 'true', 'large'].includes(review.fit_verdict)
      ? review.fit_verdict
      : 'true') as FitVerdict,
    title: review.title,
    body: review.body,
    timeLabel: formatReviewDate(review.created_at, language),
    isUserReview: true,
  }));
  const samples = getCustomerReviews(product).map((review) => {
    const daysAgo =
      review.timeKey === 'reviews.time.weeksAgo'
        ? review.timeCount * 7
        : review.timeCount;
    const date = new Date();
    date.setDate(date.getDate() - daysAgo);
    return {
      ...review,
      timeLabel: formatReviewDate(date.toISOString(), language),
    };
  });
  return [...real, ...samples];
}

/** Blends submitted reviews into the baseline rating summary and distribution. */
export function getReviewSummaryWithLive(
  product: Product,
  liveReviews: ProductReview[]
): ReviewSummary {
  const baseline = getReviewSummary(product);
  const counts: Record<1 | 2 | 3 | 4 | 5, number> = {
    5: Math.round((baseline.distribution[5] / 100) * baseline.count),
    4: Math.round((baseline.distribution[4] / 100) * baseline.count),
    3: Math.round((baseline.distribution[3] / 100) * baseline.count),
    2: Math.round((baseline.distribution[2] / 100) * baseline.count),
    1: Math.round((baseline.distribution[1] / 100) * baseline.count),
  };

  let liveRatingSum = 0;
  for (const review of liveReviews) {
    const rating = Math.min(5, Math.max(1, Math.round(Number(review.rating) || 5))) as 1 | 2 | 3 | 4 | 5;
    counts[rating] += 1;
    liveRatingSum += rating;
  }

  const count = baseline.count + liveReviews.length;
  const rating =
    count > 0
      ? Number(((baseline.rating * baseline.count + liveRatingSum) / count).toFixed(1))
      : 0;
  const distribution = { 5: 0, 4: 0, 3: 0, 2: 0, 1: 0 } as Record<1 | 2 | 3 | 4 | 5, number>;
  if (count > 0) {
    ([1, 2, 3, 4, 5] as const).forEach((star) => {
      distribution[star] = Math.round((counts[star] / count) * 100);
    });
  }
  return { rating, count, distribution };
}

/** Blends submitted fit verdicts into the baseline fit-feedback percentages. */
export function getFitPercentagesWithLive(
  product: Product,
  liveReviews: ProductReview[]
): Record<FitVerdict, number> {
  const base = getFitProfile(product).percentages;
  const votes: Record<FitVerdict, number> = { small: 0, true: 0, large: 0 };
  for (const review of liveReviews) {
    const verdict = (['small', 'true', 'large'].includes(review.fit_verdict)
      ? review.fit_verdict
      : 'true') as FitVerdict;
    votes[verdict] += 1;
  }
  const weight = 4; // Each real review carries meaningful weight over baseline.
  const raw = {
    small: base.small + votes.small * weight,
    true: base.true + votes.true * weight,
    large: base.large + votes.large * weight,
  };
  const total = raw.small + raw.true + raw.large || 1;
  const small = Math.round((raw.small / total) * 100);
  const large = Math.round((raw.large / total) * 100);
  return { small, true: Math.max(0, 100 - small - large), large };
}

function extractNumber(text: string, patterns: RegExp[]): number | null {
  for (const pattern of patterns) {
    const match = pattern.exec(text);
    if (match) {
      const value = Number(match[1]);
      if (Number.isFinite(value) && value > 0) return value;
    }
  }
  return null;
}

const FOOTWEAR_WEIGHT: Record<string, number> = {
  'Race-day carbon-plated shoes': 198,
  'Tempo / speed shoes': 225,
  'Trail runners': 268,
  'Daily trainers': 255,
  'Recovery slides': 210,
  Trainers: 240,
};

const APPAREL_WEIGHT: Record<string, number> = {
  'Tank Top': 95,
  'Short Sleeves T-Shirt': 125,
  'Long-Sleeved T-Shirt': 165,
  'Sports Bra': 110,
  Shorts: 145,
  'Running Tights': 190,
  'running mid tight': 180,
  'Boxer Shorts': 100,
  'Full Briefs': 60,
  Trousers: 240,
  Windbreaker: 135,
};

const ACCESSORY_WEIGHT: Record<string, number> = {
  Flask: 42,
  Cap: 48,
  'Hydration Vest': 190,
  'Smartphone Belt': 90,
  'Smartphone Armband': 70,
  Watch: 38,
  Backpack: 320,
  Sunglasses: 28,
  Headband: 18,
};

const SUPPORT_WEIGHT: Record<string, number> = {
  'Knee Support': 110,
  'Ankle Brace Support': 75,
  'Calf Support': 90,
  'Kinesiology Tape': 50,
  'Support Strip': 35,
  'Thigh Brace Support': 120,
};

const FOOTWEAR_DROP: Record<string, number> = {
  'Race-day carbon-plated shoes': 8,
  'Tempo / speed shoes': 6,
  'Trail runners': 6,
  'Daily trainers': 8,
  'Recovery slides': 6,
  Trainers: 8,
};

const FOOTWEAR_STACK: Record<string, number> = {
  'Race-day carbon-plated shoes': 39,
  'Tempo / speed shoes': 35,
  'Trail runners': 30,
  'Daily trainers': 32,
  'Recovery slides': 28,
  Trainers: 30,
};

function deriveSupportKey(product: Product, detailText: string): TranslationKey {
  const category = product.category;
  const text = detailText.toLowerCase();
  if (
    ['Knee Support', 'Ankle Brace Support', 'Calf Support', 'Thigh Brace Support'].includes(category)
  ) {
    return 'specs.support.targeted';
  }
  if (['Kinesiology Tape', 'Support Strip'].includes(category)) return 'specs.support.flexible';
  if (category === 'Race-day carbon-plated shoes') return 'specs.support.carbonPlated';
  if (category === 'Trail runners') return 'specs.support.stability';
  if (category === 'Tempo / speed shoes') return 'specs.support.responsive';
  if (category === 'Recovery slides') return 'specs.support.cushioned';
  if (
    ['Sports Bra', 'Compression Socks', 'Running Tights', 'running mid tight'].includes(category)
  ) {
    return 'specs.support.compression';
  }
  if (
    [
      'Smartphone Armband',
      'Smartphone Belt',
      'Hydration Vest',
      'Backpack',
      'Watch',
      'Flask',
    ].includes(category)
  ) {
    return 'specs.support.secure';
  }
  if (['Daily trainers', 'Trainers'].includes(category)) return 'specs.support.neutral';
  if (/(stability|motion control|medial post)/.test(text)) return 'specs.support.stability';
  if (/(carbon|carbon-plated)/.test(text)) return 'specs.support.carbonPlated';
  if (/(compression|supportive)/.test(text)) return 'specs.support.compression';
  if (/(cushion|recovery|soft)/.test(text)) return 'specs.support.cushioned';
  if (product.department === 'FOOTWEAR') return 'specs.support.neutral';
  if (product.department === 'SUPPORT') return 'specs.support.targeted';
  return 'specs.support.lightweight';
}

function deriveSurfaceKey(product: Product): TranslationKey {
  const category = product.category;
  if (product.department === 'FOOTWEAR') {
    if (category === 'Trail runners') return 'specs.surface.trail';
    if (category === 'Race-day carbon-plated shoes' || category === 'Tempo / speed shoes') {
      return 'specs.surface.raceDay';
    }
    if (category === 'Recovery slides') return 'specs.surface.recovery';
    return 'specs.surface.dailyTraining';
  }
  if (product.department === 'ACCESSORIES') {
    if (['Flask', 'Hydration Vest'].includes(category)) return 'specs.surface.hydration';
    if (['Smartphone Armband', 'Smartphone Belt', 'Backpack'].includes(category)) {
      return 'specs.surface.everydayCarry';
    }
    if (['Cap', 'Visor', 'Sunglasses', 'Headband'].includes(category)) {
      return 'specs.surface.hotWeather';
    }
    return 'specs.surface.allRound';
  }
  if (product.department === 'SUPPORT') return 'specs.surface.supportRecovery';
  if (['Tank Top', 'Shorts', 'Sports Bra', 'Short Sleeves T-Shirt'].includes(category)) {
    return 'specs.surface.hotWeather';
  }
  return 'specs.surface.road';
}

export function deriveProductSpecs(product: Product): ProductSpecs {
  const detailText = [
    product.capacity_weight,
    product.material_tech,
    product.fabric_details,
    product.fit_note,
    product.description,
    ...Object.values(product.size_guide_json || {}).flatMap((specs) =>
      Object.entries(specs || {}).map(([key, value]) => `${key} ${value}`)
    ),
  ]
    .filter(Boolean)
    .join(' · ');

  const isFootwear = product.department === 'FOOTWEAR';
  const explicitWeight = extractNumber(detailText, [/(\d+(?:\.\d+)?)\s*(?:g|grams?)\b/i]);
  const defaultWeight = isFootwear
    ? FOOTWEAR_WEIGHT[product.category] ?? 245
    : product.department === 'APPAREL'
      ? APPAREL_WEIGHT[product.category] ?? 140
      : product.department === 'SUPPORT'
        ? SUPPORT_WEIGHT[product.category] ?? 85
        : ACCESSORY_WEIGHT[product.category] ?? 110;

  const explicitDrop = extractNumber(detailText, [
    /(?:drop|offset)[\s:=()-]{0,12}(\d+(?:\.\d+)?)\s*mm/i,
    /(\d+(?:\.\d+)?)\s*mm\s*(?:heel[- ]?to[- ]?toe\s*)?drop/i,
  ]);
  const explicitStack = extractNumber(detailText, [
    /stack(?:\s*height)?[\s:=()-]{0,12}(\d+(?:\.\d+)?)\s*mm/i,
    /(\d+(?:\.\d+)?)\s*mm\s*stack/i,
  ]);

  return {
    weightGrams: explicitWeight ?? defaultWeight,
    dropMm: explicitDrop ?? (isFootwear ? FOOTWEAR_DROP[product.category] ?? 8 : null),
    stackHeightMm: explicitStack ?? (isFootwear ? FOOTWEAR_STACK[product.category] ?? 30 : null),
    supportKey: deriveSupportKey(product, detailText),
    surfaceKey: deriveSurfaceKey(product),
  };
}

export function formatSpecNumber(value: number): string {
  return Number.isInteger(value) ? String(value) : value.toFixed(1).replace(/\.0$/, '');
}

const FOOTWEAR_CONVERSION: Record<string, { eu: string; us: string; uk: string; cm: string }> = {
  'EU 38': { eu: '38', us: '6', uk: '5.5', cm: '24.0' },
  'EU 39': { eu: '39', us: '6.5', uk: '6', cm: '24.5' },
  'EU 40': { eu: '40', us: '7', uk: '6', cm: '25.0' },
  'EU 41': { eu: '41', us: '7.5', uk: '7', cm: '25.5' },
  'EU 42': { eu: '42', us: '8.5', uk: '7.5', cm: '26.5' },
  'EU 43': { eu: '43', us: '9.5', uk: '8.5', cm: '27.5' },
  'EU 44': { eu: '44', us: '10', uk: '9', cm: '28.0' },
  'EU 45': { eu: '45', us: '10.5', uk: '10', cm: '29.0' },
  'EU 46': { eu: '46', us: '11.5', uk: '10.5', cm: '30.0' },
};

const APPAREL_CONVERSION: Record<string, { eu: string; us: string; uk: string; cm: string }> = {
  XS: { eu: '44', us: 'XS', uk: '34', cm: '82–86' },
  S: { eu: '46', us: 'S', uk: '36', cm: '86–91' },
  M: { eu: '48', us: 'M', uk: '38', cm: '91–97' },
  L: { eu: '50', us: 'L', uk: '40', cm: '97–102' },
  XL: { eu: '52', us: 'XL', uk: '42', cm: '102–107' },
  XXL: { eu: '54', us: 'XXL', uk: '44', cm: '107–112' },
};

const APPAREL_STANDARD_SIZES = ['XS', 'S', 'M', 'L', 'XL'];
const FOOTWEAR_STANDARD_SIZES = [
  'EU 38',
  'EU 39',
  'EU 40',
  'EU 41',
  'EU 42',
  'EU 43',
  'EU 44',
  'EU 45',
  'EU 46',
];
const SIZE_ORDER = ['XS', 'S', 'M', 'L', 'XL', 'XXL', 'OS'];

function normalizeSizeKey(size: string, department: Product['department']): string {
  const trimmed = size.trim();
  if (department === 'FOOTWEAR') {
    const match = /^(?:EU\s*)?(\d{2}(?:\.\d)?)$/i.exec(trimmed);
    return match ? `EU ${match[1]}` : trimmed.toUpperCase();
  }
  return trimmed;
}

export function buildSizeChartRows(product: Product): SizeChartRow[] {
  const guide = product.size_guide_json || {};
  const guideByKey = new Map<string, Record<string, string | number>>();
  for (const [size, specs] of Object.entries(guide)) {
    guideByKey.set(normalizeSizeKey(size, product.department), specs || {});
  }
  const variantSizes = (product.variants || []).map((variant) =>
    normalizeSizeKey(variant.size, product.department)
  );
  const guideSizes = Object.keys(guide).map((size) => normalizeSizeKey(size, product.department));
  const availableSizes = new Set(
    [...variantSizes, ...guideSizes].map((size) => size.trim()).filter(Boolean)
  );

  let baseSizes: string[];
  if (product.department === 'FOOTWEAR') {
    baseSizes = [...FOOTWEAR_STANDARD_SIZES];
  } else if (product.department === 'APPAREL') {
    baseSizes = [...APPAREL_STANDARD_SIZES];
  } else {
    const present = Array.from(availableSizes);
    baseSizes =
      present.length > 0
        ? present.sort((a, b) => {
            const aIndex = SIZE_ORDER.indexOf(a);
            const bIndex = SIZE_ORDER.indexOf(b);
            if (aIndex === -1 && bIndex === -1) return a.localeCompare(b);
            if (aIndex === -1) return 1;
            if (bIndex === -1) return -1;
            return aIndex - bIndex;
          })
        : ['OS'];
  }

  const extras = Array.from(availableSizes)
    .filter((size) => !baseSizes.includes(size))
    .sort((a, b) => {
      const aIndex = SIZE_ORDER.indexOf(a);
      const bIndex = SIZE_ORDER.indexOf(b);
      if (aIndex === -1 && bIndex === -1) return a.localeCompare(b);
      if (aIndex === -1) return 1;
      if (bIndex === -1) return -1;
      return aIndex - bIndex;
    });
  const sizes = [...baseSizes, ...extras];

  return sizes.map((size) => {
    let eu = '—';
    let us = '—';
    let uk = '—';
    let cm = '—';
    if (size === 'OS') {
      us = 'OS';
    } else if (product.department === 'FOOTWEAR') {
      const conversion = FOOTWEAR_CONVERSION[size];
      if (conversion) {
        eu = conversion.eu;
        us = conversion.us;
        uk = conversion.uk;
        cm = conversion.cm;
      } else {
        eu = size.replace(/^EU\s*/i, '');
      }
    } else {
      const conversion = APPAREL_CONVERSION[size];
      if (conversion) {
        eu = conversion.eu;
        us = conversion.us;
        uk = conversion.uk;
        cm = conversion.cm;
      } else if (size) {
        us = size;
      }
    }

    const measurements = Object.entries(guideByKey.get(size) || {}).map(([metric, value]) => ({
      metric,
      value: String(value),
    }));

    return {
      size,
      eu,
      us,
      uk,
      cm,
      measurements,
      carried: availableSizes.has(size),
    };
  });
}

export function pickRelatedProducts(product: Product, catalog: Product[]): Product[] {
  const seen = new Set<string>([product.id]);
  const others = catalog.filter((candidate) => {
    if (!candidate?.id || seen.has(candidate.id)) return false;
    if (candidate.is_active === false) return false;
    seen.add(candidate.id);
    return true;
  });
  const scored = others.map((candidate) => {
    let score = 0;
    if (candidate.department === product.department) score += 3;
    if (candidate.category === product.category) score += 4;
    if (candidate.audience && product.audience && candidate.audience === product.audience) {
      score += 1;
    }
    return { candidate, score };
  });
  scored.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    return new Date(b.candidate.created_at).getTime() - new Date(a.candidate.created_at).getTime();
  });
  return scored.slice(0, 5).map((entry) => entry.candidate);
}
