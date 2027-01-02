import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  Flame,
  Image as ImageIcon,
  Loader2,
  Plus,
  RefreshCw,
  Sparkles,
  Star,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { adminFetch } from './adminApi';
import { AdminProduct, AdminVariant } from './types';
import { useToast } from './Toast';
import { compressImageToDataUrl } from '../../lib/imageUpload';

type DepartmentValue = AdminProduct['department'];
type PublishStatus = 'active' | 'draft';

const DEPARTMENTS: Array<{ value: DepartmentValue; label: string }> = [
  { value: 'APPAREL', label: 'Apparel' },
  { value: 'FOOTWEAR', label: 'Footwear' },
  { value: 'ACCESSORIES', label: 'Accessories' },
  { value: 'SUPPORT', label: 'Support' },
];

const AUDIENCES = ['Unisex', 'Men', 'Women', 'Accessories'];

const CREATE_PRODUCT_NATURES: Record<DepartmentValue, string[]> = {
  APPAREL: [
    'Short Sleeves T-Shirt',
    'Shorts',
    'Sports Bra',
    'Tank Top',
    'Boxer Shorts',
    'Long-Sleeved T-Shirt',
    'Trousers',
    'Windbreaker',
    'Running Tights',
    'Full Briefs',
  ],
  FOOTWEAR: [
    'Daily trainers',
    'Tempo / speed shoes',
    'Race-day carbon-plated shoes',
    'Trail runners',
    'Recovery slides',
  ],
  ACCESSORIES: [
    'Watch',
    'Backpack',
    'Cap',
    'Headband',
    'Massage Roller',
    'Hand Massager',
    'Sunglasses',
    'Massage Ball',
    'Visor',
    'Flask',
  ],
  SUPPORT: [
    'Knee Support',
    'Ankle Brace Support',
    'Kinesiology Tape',
    'Support Strip',
    'Thigh Brace Support',
    'Calf Support',
  ],
};

const SIZE_PRESETS: Record<DepartmentValue, string[]> = {
  APPAREL: ['XS', 'S', 'M', 'L', 'XL'],
  FOOTWEAR: [
    'EU 38',
    'EU 39',
    'EU 40',
    'EU 41',
    'EU 42',
    'EU 43',
    'EU 44',
    'EU 45',
    'EU 46',
  ],
  ACCESSORIES: ['OS', 'S', 'M', 'L', 'XL'],
  SUPPORT: ['OS', 'S', 'M', 'L', 'XL'],
};

const COLORWAY_SWATCH_PRESETS = [
  '#0F1115',
  '#FF5500',
  '#1E3A8A',
  '#115E59',
  '#7E22CE',
  '#A3E635',
  '#DC2626',
  '#D6D3D1',
];

const labelClass = 'block text-[11px] font-medium text-stone-500';
const inputClass =
  'mt-1 w-full rounded-lg border border-stone-200 bg-white px-3 py-2 text-xs text-brand-black transition placeholder:text-stone-400 focus:border-brand-black focus:outline-none disabled:cursor-not-allowed disabled:bg-stone-50 disabled:text-stone-400';

function slugify(value: string): string {
  return value
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 255);
}

function normalizeHex(value: string, fallback = '#0F1115'): string {
  const trimmed = value.trim();
  return /^#[0-9A-Fa-f]{6}$/.test(trimmed) ? trimmed.toUpperCase() : fallback;
}

function skuBaseFromProduct(slugValue: string, nameValue: string): string {
  const base = slugify(slugValue.trim() || nameValue.trim()) || 'product';
  return base.slice(0, 60);
}

function buildSku(skuBase: string, color: string, size: string): string {
  const colorPart = slugify(color) || 'color';
  const sizePart = slugify(size) || 'size';
  return `${skuBase}-${colorPart}-${sizePart}`.toUpperCase().slice(0, 100);
}

interface ColorwayDraft {
  id: string;
  color: string;
  hex: string;
  image_url: string;
  uploading: boolean;
  error: string | null;
}

function pickCoverColorId(
  colorwayList: ColorwayDraft[],
  preferredId?: string | null
): string | null {
  if (preferredId) {
    const preferred = colorwayList.find((colorway) => colorway.id === preferredId);
    if (preferred?.image_url.trim()) return preferred.id;
  }
  return (
    colorwayList.find((colorway) => colorway.image_url.trim())?.id ||
    colorwayList[0]?.id ||
    null
  );
}

interface VariantDraft {
  id: string;
  existingVariantId?: string;
  colorId: string;
  size: string;
  sku: string;
  skuTouched: boolean;
  stock_quantity: string;
  price_override: string;
}

function buildInitialEditorState(product?: AdminProduct): {
  colorways: ColorwayDraft[];
  coverColorId: string | null;
  variants: VariantDraft[];
  nextId: number;
} {
  if (!product) {
    return {
      colorways: [
        {
          id: 'colorway-1',
          color: '',
          hex: COLORWAY_SWATCH_PRESETS[0],
          image_url: '',
          uploading: false,
          error: null,
        },
      ],
      coverColorId: 'colorway-1',
      variants: [],
      nextId: 1,
    };
  }

  let nextId = 0;
  const colorways: ColorwayDraft[] = [];
  const colorIdByName = new Map<string, string>();

  const registerColorway = (color: string, hex?: string, imageUrl?: string) => {
    const cleanColor = color.trim();
    if (!cleanColor) return '';
    const key = cleanColor.toLowerCase();
    const existingId = colorIdByName.get(key);
    if (existingId) {
      if (imageUrl) {
        const match = colorways.find((c) => c.id === existingId);
        if (match && !match.image_url) match.image_url = imageUrl;
      }
      return existingId;
    }
    const id = `colorway-${++nextId}`;
    colorIdByName.set(key, id);
    colorways.push({
      id,
      color: cleanColor,
      hex: normalizeHex(
        hex || COLORWAY_SWATCH_PRESETS[(nextId - 1) % COLORWAY_SWATCH_PRESETS.length]
      ),
      image_url: (imageUrl || '').trim(),
      uploading: false,
      error: null,
    });
    return id;
  };

  for (const entry of product.color_images || []) {
    registerColorway(entry.color, entry.hex, entry.image_url);
  }
  for (const variant of product.variants || []) {
    registerColorway(variant.color, variant.color_hex, variant.image_url || product.image_url || '');
  }

  if (colorways.length === 0) {
    const fallbackId = `colorway-${++nextId}`;
    colorways.push({
      id: fallbackId,
      color: 'Default',
      hex: COLORWAY_SWATCH_PRESETS[0],
      image_url: (product.image_url || '').trim(),
      uploading: false,
      error: null,
    });
  }

  const coverMatch = product.image_url
    ? colorways.find((c) => c.image_url === product.image_url)
    : null;
  const coverColorId = coverMatch?.id || pickCoverColorId(colorways);

  const variants: VariantDraft[] = (product.variants || []).map((variant) => ({
    id: `variant-${++nextId}`,
    existingVariantId: variant.id,
    colorId:
      colorIdByName.get(String(variant.color || '').trim().toLowerCase()) ||
      colorways[0]?.id ||
      '',
    size: variant.size,
    sku: variant.sku,
    skuTouched: true,
    stock_quantity: String(variant.stock_quantity ?? 0),
    price_override:
      variant.price_override === null || variant.price_override === undefined
        ? ''
        : String(variant.price_override),
  }));

  return { colorways, coverColorId, variants, nextId };
}

function refreshAutoSkus(
  variantList: VariantDraft[],
  skuBase: string,
  colorwayList: ColorwayDraft[]
): VariantDraft[] {
  const colorById = new Map(colorwayList.map((colorway) => [colorway.id, colorway.color.trim()]));
  return variantList.map((variant) => {
    if (variant.skuTouched) return variant;
    return {
      ...variant,
      sku: buildSku(skuBase, colorById.get(variant.colorId) || '', variant.size),
    };
  });
}

const FormSection: React.FC<{
  step: string;
  title: string;
  description?: string;
  children: React.ReactNode;
}> = ({ step, title, description, children }) => (
  <section className="rounded-xl border border-stone-200/80 bg-white p-5">
    <div className="flex items-baseline gap-2.5 border-b border-stone-100 pb-3">
      <span className="font-mono text-[11px] text-stone-400">{step}</span>
      <div>
        <h2 className="text-sm font-semibold text-brand-black">{title}</h2>
        {description && <p className="mt-0.5 text-xs text-stone-400">{description}</p>}
      </div>
    </div>
    <div className="mt-4 space-y-4">{children}</div>
  </section>
);

export interface CreateProductFormProps {
  initialProduct?: AdminProduct | null;
  onCancel: () => void;
  onCreated: (product: AdminProduct) => void;
}

export const CreateProductForm: React.FC<CreateProductFormProps> = ({
  initialProduct = null,
  onCancel,
  onCreated,
}) => {
  const isEditing = Boolean(initialProduct);
  const initialEditorRef = useRef<ReturnType<typeof buildInitialEditorState> | null>(null);
  if (!initialEditorRef.current) {
    initialEditorRef.current = buildInitialEditorState(initialProduct || undefined);
  }
  const initialEditor = initialEditorRef.current;

  const { showToast } = useToast();
  const idRef = useRef(initialEditor.nextId);
  const submittingRef = useRef(false);

  const [name, setName] = useState(initialProduct?.name || '');
  const [nameKm, setNameKm] = useState(initialProduct?.name_km || '');
  const [slug, setSlug] = useState(initialProduct?.slug || '');
  const [slugTouched, setSlugTouched] = useState(Boolean(initialProduct?.slug || isEditing));
  const [department, setDepartment] = useState<DepartmentValue>(
    initialProduct?.department || 'APPAREL'
  );
  const [category, setCategory] = useState<string>(
    initialProduct?.category || CREATE_PRODUCT_NATURES.APPAREL[0]
  );
  const [audience, setAudience] = useState(initialProduct?.audience || 'Unisex');
  const [basePrice, setBasePrice] = useState(
    initialProduct ? String(initialProduct.base_price ?? '') : ''
  );
  const [compareAtPrice, setCompareAtPrice] = useState(
    initialProduct?.compare_at_price === null || initialProduct?.compare_at_price === undefined
      ? ''
      : String(initialProduct.compare_at_price)
  );
  const [description, setDescription] = useState(initialProduct?.description || '');
  const [descriptionKm, setDescriptionKm] = useState(initialProduct?.description_km || '');
  const [status, setStatus] = useState<PublishStatus>(
    initialProduct ? (initialProduct.is_active ? 'active' : 'draft') : 'active'
  );
  const [isFeatured, setIsFeatured] = useState(Boolean(initialProduct?.is_featured));
  const [isBestSeller, setIsBestSeller] = useState(Boolean(initialProduct?.is_best_seller));

  const [colorways, setColorways] = useState<ColorwayDraft[]>(initialEditor.colorways);
  const [coverColorId, setCoverColorId] = useState<string | null>(initialEditor.coverColorId);
  const [detailImages, setDetailImages] = useState<
    Array<{ id: string; image_url: string; uploading: boolean; error: string | null }>
  >(() =>
    (initialProduct?.detail_images || [])
      .filter((url): url is string => typeof url === 'string' && Boolean(url.trim()))
      .map((url, index) => ({
        id: `detail-${index + 1}`,
        image_url: url.trim(),
        uploading: false,
        error: null,
      }))
  );
  const [variants, setVariants] = useState<VariantDraft[]>(initialEditor.variants);
  const [generateColorId, setGenerateColorId] = useState('');
  const [dragOverId, setDragOverId] = useState<string | null>(null);

  const [submitting, setSubmitting] = useState(false);
  const [submitStage, setSubmitStage] = useState<string | null>(null);
  const [formMessage, setFormMessage] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  const natureOptions = CREATE_PRODUCT_NATURES[department];
  const sizeOptions = SIZE_PRESETS[department];
  const skuBase = skuBaseFromProduct(slug, name);
  const isUploading =
    colorways.some((colorway) => colorway.uploading) ||
    detailImages.some((image) => image.uploading);

  const namedColorways = useMemo(
    () => colorways.filter((colorway) => colorway.color.trim()),
    [colorways]
  );

  const effectiveGenerateColorId = namedColorways.some(
    (colorway) => colorway.id === generateColorId
  )
    ? generateColorId
    : namedColorways[0]?.id || '';

  useEffect(() => {
    if (!slugTouched) setSlug(slugify(name));
  }, [name, slugTouched]);

  useEffect(() => {
    setVariants((prev) => refreshAutoSkus(prev, skuBase, colorways));
  }, [slug, name]);

  useEffect(() => {
    setCoverColorId((current) => pickCoverColorId(colorways, current));
  }, [colorways]);

  const fail = (text: string) => {
    setFormMessage({ type: 'error', text });
    showToast(text, 'error');
  };

  const handleDepartmentChange = (nextDepartment: DepartmentValue) => {
    setDepartment(nextDepartment);
    const nextCategory = CREATE_PRODUCT_NATURES[nextDepartment][0];
    setCategory(nextCategory);
    const nextSizes = SIZE_PRESETS[nextDepartment];
    setVariants((prev) =>
      refreshAutoSkus(
        isEditing
          ? prev
          : prev.filter((variant) => nextSizes.includes(variant.size)),
        skuBase,
        colorways
      )
    );
    setGenerateColorId('');
  };

  const handleCategoryChange = (nextCategory: string) => {
    setCategory(nextCategory);
    setVariants((prev) => refreshAutoSkus(prev, skuBase, colorways));
  };

  const updateColorway = (
    id: string,
    patch: Partial<Pick<ColorwayDraft, 'color' | 'hex'>>
  ) => {
    const nextColorways = colorways.map((colorway) =>
      colorway.id === id ? { ...colorway, ...patch } : colorway
    );
    setColorways(nextColorways);
    if (patch.color !== undefined) {
      setVariants((prev) => refreshAutoSkus(prev, skuBase, nextColorways));
    }
  };

  const addColorway = () => {
    const id = `colorway-${++idRef.current}`;
    const swatch =
      COLORWAY_SWATCH_PRESETS[colorways.length % COLORWAY_SWATCH_PRESETS.length];
    setColorways((prev) => [
      ...prev,
      {
        id,
        color: '',
        hex: swatch,
        image_url: '',
        uploading: false,
        error: null,
      },
    ]);
  };

  const removeColorway = (id: string) => {
    if (colorways.length <= 1) return;
    const nextColorways = colorways.filter((colorway) => colorway.id !== id);
    setColorways(nextColorways);
    setVariants((prev) => prev.filter((variant) => variant.colorId !== id));
    if (coverColorId === id) {
      setCoverColorId(pickCoverColorId(nextColorways));
    }
    if (generateColorId === id) {
      setGenerateColorId('');
    }
  };

  const handleColorFile = async (colorwayId: string, file: File) => {
    if (!file.type.startsWith('image/')) {
      const message = 'Please choose an image file (JPG, PNG, WebP, etc.).';
      setColorways((prev) =>
        prev.map((colorway) =>
          colorway.id === colorwayId ? { ...colorway, error: message } : colorway
        )
      );
      showToast(message, 'error');
      return;
    }
    if (file.size > 25 * 1024 * 1024) {
      const message = 'Image is larger than 25MB. Please choose a smaller file.';
      setColorways((prev) =>
        prev.map((colorway) =>
          colorway.id === colorwayId ? { ...colorway, error: message } : colorway
        )
      );
      showToast(message, 'error');
      return;
    }

    setColorways((prev) =>
      prev.map((colorway) =>
        colorway.id === colorwayId
          ? { ...colorway, uploading: true, error: null }
          : colorway
      )
    );

    try {
      const base64Data = await compressImageToDataUrl(file);
      const baseName = file.name.replace(/\.[^./\\]+$/, '') || 'colorway';
      const data = await adminFetch<{ path: string; publicUrl: string }>(
        '/admin/upload',
        {
          method: 'POST',
          body: JSON.stringify({
            fileName: `${baseName}.jpg`,
            contentType: 'image/jpeg',
            base64Data,
          }),
        }
      );
      if (!data?.publicUrl) throw new Error('Upload did not return an image URL.');

      setColorways((prev) =>
        prev.map((colorway) =>
          colorway.id === colorwayId
            ? { ...colorway, image_url: data.publicUrl, uploading: false, error: null }
            : colorway
        )
      );
      showToast('Colourway image uploaded.');
    } catch (err: any) {
      const message = err?.message || 'Image upload failed.';
      setColorways((prev) =>
        prev.map((colorway) =>
          colorway.id === colorwayId
            ? { ...colorway, uploading: false, error: message }
            : colorway
        )
      );
      showToast(message, 'error');
    }
  };

  const handleColorFileInput = (
    colorwayId: string,
    event: React.ChangeEvent<HTMLInputElement>
  ) => {
    const input = event.currentTarget;
    const file = input.files?.[0];
    input.value = '';
    if (file) void handleColorFile(colorwayId, file);
  };

  const removeColorImage = (colorwayId: string) => {
    const nextColorways = colorways.map((colorway) =>
      colorway.id === colorwayId
        ? { ...colorway, image_url: '', error: null }
        : colorway
    );
    setColorways(nextColorways);
    if (coverColorId === colorwayId) {
      setCoverColorId(pickCoverColorId(nextColorways, coverColorId));
    }
  };

  const handleDetailFiles = (event: React.ChangeEvent<HTMLInputElement>) => {
    const input = event.currentTarget;
    const files = Array.from(input.files || []);
    input.value = '';
    if (files.length === 0) return;

    for (const file of files) {
      if (!file.type.startsWith('image/')) {
        showToast('Please choose an image file (JPG, PNG, WebP, etc.).', 'error');
        continue;
      }
      if (file.size > 25 * 1024 * 1024) {
        showToast('Image is larger than 25MB. Please choose a smaller file.', 'error');
        continue;
      }

      const id = `detail-${++idRef.current}`;
      setDetailImages((prev) => [
        ...prev,
        { id, image_url: '', uploading: true, error: null },
      ]);

      void (async () => {
        try {
          const base64Data = await compressImageToDataUrl(file);
          const baseName = file.name.replace(/\.[^./\\]+$/, '') || 'detail';
          const data = await adminFetch<{ path: string; publicUrl: string }>(
            '/admin/upload',
            {
              method: 'POST',
              body: JSON.stringify({
                fileName: `detail-${baseName}.jpg`,
                contentType: 'image/jpeg',
                base64Data,
              }),
            }
          );
          if (!data?.publicUrl) throw new Error('Upload did not return an image URL.');
          setDetailImages((prev) =>
            prev.map((image) =>
              image.id === id
                ? { ...image, image_url: data.publicUrl, uploading: false, error: null }
                : image
            )
          );
          showToast('Detail image uploaded.');
        } catch (err: any) {
          const message = err?.message || 'Image upload failed.';
          setDetailImages((prev) =>
            prev.map((image) =>
              image.id === id
                ? { ...image, uploading: false, error: message }
                : image
            )
          );
          showToast(message, 'error');
        }
      })();
    }
  };

  const removeDetailImage = (id: string) => {
    setDetailImages((prev) => prev.filter((image) => image.id !== id));
  };

  const generateVariantsForColor = (colorId: string) => {
    const colorway = colorways.find(
      (item) => item.id === colorId && item.color.trim()
    );
    if (!colorway) {
      setFormMessage({
        type: 'error',
        text: 'Add and name a colourway before generating sizes.',
      });
      return;
    }
    setVariants((prev) => {
      const existingSizes = new Set(
        prev
          .filter((variant) => variant.colorId === colorId)
          .map((variant) => variant.size)
      );
      const additions: VariantDraft[] = sizeOptions
        .filter((size) => !existingSizes.has(size))
        .map((size) => ({
          id: `variant-${++idRef.current}`,
          colorId,
          size,
          sku: buildSku(skuBase, colorway.color.trim(), size),
          skuTouched: false,
          stock_quantity: '10',
          price_override: '',
        }));
      return [...prev, ...additions];
    });
    setFormMessage(null);
  };

  const addVariantRow = () => {
    const colorId = effectiveGenerateColorId;
    if (!colorId) {
      setFormMessage({
        type: 'error',
        text: 'Add and name a colourway before adding variants.',
      });
      return;
    }
    const colorway = colorways.find((item) => item.id === colorId);
    const usedSizes = new Set(
      variants
        .filter((variant) => variant.colorId === colorId)
        .map((variant) => variant.size)
    );
    const size = sizeOptions.find((item) => !usedSizes.has(item));
    if (!size) {
      fail(`All ${sizeOptions.length} sizes are already added for this colour.`);
      return;
    }
    setVariants((prev) => [
      ...prev,
      {
        id: `variant-${++idRef.current}`,
        colorId,
        size,
        sku: buildSku(skuBase, colorway?.color.trim() || '', size),
        skuTouched: false,
        stock_quantity: '10',
        price_override: '',
      },
    ]);
    setFormMessage(null);
  };

  const updateVariant = (id: string, patch: Partial<VariantDraft>) => {
    setVariants((prev) =>
      prev.map((variant) => {
        if (variant.id !== id) return variant;
        const next = { ...variant, ...patch };
        if (
          (patch.colorId !== undefined || patch.size !== undefined) &&
          !next.skuTouched
        ) {
          const colorway = colorways.find((item) => item.id === next.colorId);
          next.sku = buildSku(skuBase, colorway?.color.trim() || '', next.size);
        }
        return next;
      })
    );
  };

  const regenerateVariantSku = (id: string) => {
    setVariants((prev) =>
      prev.map((variant) => {
        if (variant.id !== id) return variant;
        const colorway = colorways.find((item) => item.id === variant.colorId);
        return {
          ...variant,
          skuTouched: false,
          sku: buildSku(skuBase, colorway?.color.trim() || '', variant.size),
        };
      })
    );
  };

  const removeVariantRow = (id: string) => {
    setVariants((prev) => prev.filter((variant) => variant.id !== id));
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (submittingRef.current) return;
    setFormMessage(null);

    const trimmedName = name.trim();
    if (!trimmedName) {
      fail('Product name (English) is required.');
      return;
    }
    if (isUploading) {
      fail('Please wait for all images to finish uploading.');
      return;
    }
    if (basePrice.trim() === '') {
      fail('Base price is required.');
      return;
    }
    const price = Number(basePrice);
    if (!Number.isFinite(price) || price < 0) {
      fail('Base price must be a valid non-negative number.');
      return;
    }

    let compareAt: number | null = null;
    if (compareAtPrice.trim() !== '') {
      compareAt = Number(compareAtPrice);
      if (!Number.isFinite(compareAt) || compareAt < 0) {
        fail('Compare-at price must be a valid non-negative number.');
        return;
      }
    }

    if (!category.trim()) {
      fail('Product nature is required.');
      return;
    }

    const completeColorways = colorways.filter(
      (colorway) => colorway.color.trim() && colorway.image_url.trim()
    );
    if (completeColorways.length === 0) {
      fail('Add at least one colorway with a colour name and image.');
      return;
    }

    const seenColorNames = new Set<string>();
    for (const colorway of completeColorways) {
      const key = colorway.color.trim().toLowerCase();
      if (seenColorNames.has(key)) {
        fail(`Duplicate colourway name "${colorway.color.trim()}".`);
        return;
      }
      seenColorNames.add(key);
    }

    const coverColorway =
      completeColorways.find((colorway) => colorway.id === coverColorId) ||
      completeColorways[0];
    const completeById = new Map(
      completeColorways.map((colorway) => [colorway.id, colorway])
    );

    if (variants.length === 0) {
      fail('Add at least one variant.');
      return;
    }

    const preparedVariants: Array<{
      existingVariantId?: string;
      size: string;
      color: string;
      color_hex: string;
      image_url: string;
      sku: string;
      stock_quantity: number;
      price_override: number | null;
    }> = [];
    const seenVariantKeys = new Set<string>();
    const seenSkus = new Set<string>();

    for (let index = 0; index < variants.length; index += 1) {
      const variant = variants[index];
      const label = `Variant ${index + 1}`;
      const colorway = completeById.get(variant.colorId);
      if (!colorway) {
        fail(`${label} references an incomplete colorway.`);
        return;
      }
      if (!variant.existingVariantId && !sizeOptions.includes(variant.size)) {
        fail(`${label} has an unsupported size for ${department}.`);
        return;
      }
      const stock = Number(variant.stock_quantity);
      if (
        variant.stock_quantity.trim() === '' ||
        !Number.isFinite(stock) ||
        !Number.isInteger(stock) ||
        stock < 0
      ) {
        fail(`${label} stock must be a non-negative whole number.`);
        return;
      }
      let priceOverride: number | null = null;
      if (variant.price_override.trim() !== '') {
        priceOverride = Number(variant.price_override);
        if (!Number.isFinite(priceOverride) || priceOverride < 0) {
          fail(`${label} price override must be a valid non-negative number.`);
          return;
        }
      }

      const colorName = colorway.color.trim();
      const variantKey = `${variant.size}::${colorName.toLowerCase()}`;
      if (seenVariantKeys.has(variantKey)) {
        fail(`Duplicate variant for ${colorName} / ${variant.size}.`);
        return;
      }
      seenVariantKeys.add(variantKey);

      const sku = variant.sku.trim() || buildSku(skuBase, colorName, variant.size);
      if (seenSkus.has(sku.toLowerCase())) {
        fail(`Duplicate SKU "${sku}".`);
        return;
      }
      seenSkus.add(sku.toLowerCase());

      preparedVariants.push({
        existingVariantId: variant.existingVariantId,
        size: variant.size,
        color: colorName,
        color_hex: normalizeHex(colorway.hex),
        image_url: colorway.image_url.trim(),
        sku,
        stock_quantity: stock,
        price_override: priceOverride,
      });
    }

    const payload = {
      name: trimmedName,
      name_km: nameKm.trim() || null,
      slug: slug.trim() || slugify(trimmedName),
      department,
      category,
      audience,
      base_price: Number(price.toFixed(2)),
      compare_at_price: compareAt === null ? null : Number(compareAt.toFixed(2)),
      description: description.trim(),
      description_km: descriptionKm.trim(),
      image_url: coverColorway.image_url.trim(),
      color_images: completeColorways.map((colorway) => ({
        color: colorway.color.trim(),
        hex: normalizeHex(colorway.hex),
        image_url: colorway.image_url.trim(),
      })),
      detail_images: detailImages.map((image) => image.image_url.trim()).filter(Boolean),
      is_active: status === 'active',
      is_featured: isFeatured,
      is_best_seller: isBestSeller,
    };

    submittingRef.current = true;
    setSubmitting(true);
    try {
      if (isEditing && initialProduct) {
        const originalVariantIds = new Set(
          (initialProduct.variants || []).map((v) => v.id)
        );
        const keptExistingIds = new Set(
          preparedVariants
            .map((v) => v.existingVariantId)
            .filter((id): id is string => Boolean(id))
        );
        const deletedVariantIds = [...originalVariantIds].filter(
          (id) => !keptExistingIds.has(id)
        );

        for (let index = 0; index < deletedVariantIds.length; index += 1) {
          setSubmitStage(`Removing variants ${index + 1}/${deletedVariantIds.length}...`);
          await adminFetch<{ id: string }>(
            `/admin/products/${initialProduct.id}/variants/${deletedVariantIds[index]}`,
            { method: 'DELETE' }
          );
        }

        setSubmitStage('Saving product...');
        const updated = await adminFetch<AdminProduct>(
          `/admin/products/${initialProduct.id}`,
          { method: 'PATCH', body: JSON.stringify(payload) }
        );

        const savedVariants: AdminVariant[] = [];
        for (let index = 0; index < preparedVariants.length; index += 1) {
          const { existingVariantId, ...variantPayload } = preparedVariants[index];
          setSubmitStage(`Saving variants ${index + 1}/${preparedVariants.length}...`);
          if (existingVariantId) {
            const saved = await adminFetch<AdminVariant>(
              `/admin/products/${initialProduct.id}/variants/${existingVariantId}`,
              { method: 'PATCH', body: JSON.stringify(variantPayload) }
            );
            savedVariants.push(saved);
          } else {
            const saved = await adminFetch<AdminVariant>(
              `/admin/products/${initialProduct.id}/variants`,
              { method: 'POST', body: JSON.stringify(variantPayload) }
            );
            savedVariants.push(saved);
          }
        }

        showToast(`Updated "${updated.name}".`);
        onCreated({
          ...updated,
          image_url: coverColorway.image_url.trim(),
          color_images: payload.color_images,
          variants: savedVariants,
        });
        return;
      }

      setSubmitStage('Creating product...');
      const created = await adminFetch<AdminProduct>('/admin/products', {
        method: 'POST',
        body: JSON.stringify({
          ...payload,
          variants: preparedVariants.map(
            ({ existingVariantId: _unused, ...variant }) => variant
          ),
        }),
      });

      const completeProduct: AdminProduct = {
        ...created,
        image_url: coverColorway.image_url.trim(),
        color_images: payload.color_images,
        variants: created.variants || [],
      };
      showToast(`Created "${created.name}".`);
      onCreated(completeProduct);
    } catch (err: any) {
      const text =
        err?.message ||
        (isEditing ? 'Failed to update product.' : 'Failed to create product.');
      setFormMessage({ type: 'error', text });
      showToast(text, 'error');
    } finally {
      submittingRef.current = false;
      setSubmitting(false);
      setSubmitStage(null);
    }
  };

  const busy = submitting || isUploading;

  return (
    <div className="mx-auto w-full max-w-4xl pb-24" aria-busy={submitting}>
      <form onSubmit={handleSubmit} noValidate className="space-y-5">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onCancel}
              disabled={submitting}
              aria-label="Back to products"
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-stone-200 bg-white text-stone-600 transition hover:text-brand-black disabled:opacity-50"
            >
              <ArrowLeft className="h-4 w-4" />
            </button>
            <div>
              <h1 className="text-xl font-bold tracking-tight text-brand-black">
                {isEditing ? 'Edit product' : 'New product'}
              </h1>
              <p className="text-xs text-stone-400">
                {isEditing ? initialProduct?.name : 'Details, colorways, gallery, and variants.'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onCancel}
              disabled={submitting}
              className="rounded-lg px-3 py-2 text-xs font-medium text-stone-500 transition hover:bg-stone-100 hover:text-brand-black disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={busy}
              className="inline-flex items-center gap-1.5 rounded-lg bg-brand-black px-4 py-2 text-xs font-medium text-white transition hover:bg-stone-800 disabled:opacity-50"
            >
              {busy && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              {submitting ? 'Saving...' : isEditing ? 'Save changes' : 'Create product'}
            </button>
          </div>
        </div>

        {formMessage && (
          <div
            role="alert"
            className={`flex items-center gap-2 rounded-xl border px-4 py-3 text-xs ${
              formMessage.type === 'error'
                ? 'border-red-200 bg-red-50 text-red-700'
                : 'border-emerald-200 bg-emerald-50 text-emerald-800'
            }`}
          >
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{formMessage.text}</span>
          </div>
        )}

        {/* 01. Basics */}
        <FormSection step="01" title="Basics">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="prod-name" className={labelClass}>
                Name (EN) *
              </label>
              <input
                id="prod-name"
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Aero Tempo Singlet"
                className={inputClass}
              />
            </div>
            <div>
              <label htmlFor="prod-name-km" className={labelClass}>
                Name (KM)
              </label>
              <input
                id="prod-name-km"
                type="text"
                value={nameKm}
                onChange={(e) => setNameKm(e.target.value)}
                placeholder="អាវរត់..."
                className={inputClass}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-4">
            <div>
              <label htmlFor="prod-dept" className={labelClass}>
                Department
              </label>
              <select
                id="prod-dept"
                value={department}
                onChange={(e) => handleDepartmentChange(e.target.value as DepartmentValue)}
                className={inputClass}
              >
                {DEPARTMENTS.map((d) => (
                  <option key={d.value} value={d.value}>
                    {d.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="prod-nature" className={labelClass}>
                Category
              </label>
              <select
                id="prod-nature"
                value={category}
                onChange={(e) => handleCategoryChange(e.target.value)}
                className={inputClass}
              >
                {natureOptions.map((n) => (
                  <option key={n} value={n}>
                    {n}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="prod-audience" className={labelClass}>
                Audience
              </label>
              <select
                id="prod-audience"
                value={audience}
                onChange={(e) => setAudience(e.target.value)}
                className={inputClass}
              >
                {AUDIENCES.map((a) => (
                  <option key={a} value={a}>
                    {a}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="prod-slug" className={labelClass}>
                Slug
              </label>
              <input
                id="prod-slug"
                type="text"
                value={slug}
                onChange={(e) => {
                  setSlugTouched(true);
                  setSlug(e.target.value);
                }}
                placeholder="auto-slug"
                className={`${inputClass} font-mono`}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <label htmlFor="prod-price" className={labelClass}>
                Price (USD) *
              </label>
              <input
                id="prod-price"
                type="number"
                step="0.01"
                min="0"
                value={basePrice}
                onChange={(e) => setBasePrice(e.target.value)}
                placeholder="24.00"
                className={inputClass}
              />
            </div>
            <div>
              <label htmlFor="prod-compare" className={labelClass}>
                Compare at
              </label>
              <input
                id="prod-compare"
                type="number"
                step="0.01"
                min="0"
                value={compareAtPrice}
                onChange={(e) => setCompareAtPrice(e.target.value)}
                placeholder="Optional"
                className={inputClass}
              />
            </div>
            <div>
              <label htmlFor="prod-status" className={labelClass}>
                Status
              </label>
              <select
                id="prod-status"
                value={status}
                onChange={(e) => setStatus(e.target.value as PublishStatus)}
                className={inputClass}
              >
                <option value="active">Active</option>
                <option value="draft">Draft</option>
              </select>
            </div>
          </div>

          <div className="flex flex-wrap gap-5 pt-1">
            <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-stone-600">
              <input
                type="checkbox"
                checked={isFeatured}
                onChange={(e) => setIsFeatured(e.target.checked)}
                className="h-3.5 w-3.5 rounded border-stone-300 accent-brand-black"
              />
              <Star className="h-3.5 w-3.5 text-stone-400" />
              Featured
            </label>
            <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-stone-600">
              <input
                type="checkbox"
                checked={isBestSeller}
                onChange={(e) => setIsBestSeller(e.target.checked)}
                className="h-3.5 w-3.5 rounded border-stone-300 accent-brand-black"
              />
              <Flame className="h-3.5 w-3.5 text-stone-400" />
              Best seller
            </label>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="prod-desc" className={labelClass}>
                Description (EN)
              </label>
              <textarea
                id="prod-desc"
                rows={3}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Breathable fabric for daily mileage..."
                className={inputClass}
              />
            </div>
            <div>
              <label htmlFor="prod-desc-km" className={labelClass}>
                Description (KM)
              </label>
              <textarea
                id="prod-desc-km"
                rows={3}
                value={descriptionKm}
                onChange={(e) => setDescriptionKm(e.target.value)}
                placeholder="ការពិពណ៌នា..."
                className={inputClass}
              />
            </div>
          </div>
        </FormSection>

        {/* 02. Colorways */}
        <FormSection
          step="02"
          title="Colorways"
          description="Each colorway needs a name and image. Select one as the cover."
        >
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {colorways.map((colorway) => {
              const isCover = coverColorId === colorway.id && Boolean(colorway.image_url);
              const isDragOver = dragOverId === colorway.id;
              return (
                <div
                  key={colorway.id}
                  onDragOver={(e) => {
                    e.preventDefault();
                    setDragOverId(colorway.id);
                  }}
                  onDragLeave={() => setDragOverId(null)}
                  onDrop={(e) => {
                    e.preventDefault();
                    setDragOverId(null);
                    const file = e.dataTransfer.files?.[0];
                    if (file) void handleColorFile(colorway.id, file);
                  }}
                  className={`rounded-xl border p-3.5 transition ${
                    isDragOver
                      ? 'border-brand-black bg-stone-50'
                      : 'border-stone-200/80 bg-white'
                  }`}
                >
                  <div className="flex items-start gap-3">
                    <div className="relative h-20 w-20 shrink-0 overflow-hidden rounded-lg border border-stone-200 bg-stone-50">
                      {colorway.uploading ? (
                        <div className="flex h-full items-center justify-center">
                          <Loader2 className="h-4 w-4 animate-spin text-stone-400" />
                        </div>
                      ) : colorway.image_url ? (
                        <>
                          <img
                            src={colorway.image_url}
                            alt=""
                            className="h-full w-full object-cover"
                          />
                          <button
                            type="button"
                            onClick={() => removeColorImage(colorway.id)}
                            aria-label="Remove image"
                            className="absolute right-1 top-1 rounded bg-black/65 p-0.5 text-white hover:bg-black"
                          >
                            <X className="h-3 w-3" />
                          </button>
                        </>
                      ) : (
                        <label className="flex h-full cursor-pointer flex-col items-center justify-center gap-1 text-[10px] text-stone-400 hover:text-brand-black">
                          <Upload className="h-4 w-4" />
                          <span>Upload</span>
                          <input
                            type="file"
                            accept="image/*"
                            className="hidden"
                            onChange={(e) => handleColorFileInput(colorway.id, e)}
                          />
                        </label>
                      )}
                    </div>

                    <div className="min-w-0 flex-1 space-y-2">
                      <div className="flex items-center gap-2">
                        <input
                          type="color"
                          value={normalizeHex(colorway.hex)}
                          onChange={(e) =>
                            updateColorway(colorway.id, { hex: e.target.value })
                          }
                          aria-label="Swatch color"
                          className="h-7 w-7 cursor-pointer rounded border border-stone-200 bg-white p-0.5"
                        />
                        <input
                          type="text"
                          value={colorway.color}
                          onChange={(e) =>
                            updateColorway(colorway.id, { color: e.target.value })
                          }
                          placeholder="Color name (e.g. Volt Black)"
                          className="w-full rounded-lg border border-stone-200 px-2.5 py-1.5 text-xs focus:border-brand-black focus:outline-none"
                        />
                      </div>

                      <div className="flex items-center justify-between gap-2">
                        <button
                          type="button"
                          disabled={!colorway.image_url}
                          onClick={() => setCoverColorId(colorway.id)}
                          className={`rounded-md px-2 py-0.5 text-[11px] font-medium transition ${
                            isCover
                              ? 'bg-brand-black text-white'
                              : 'text-stone-400 hover:bg-stone-100 hover:text-brand-black disabled:opacity-40'
                          }`}
                        >
                          {isCover ? 'Cover' : 'Set cover'}
                        </button>

                        {colorways.length > 1 && (
                          <button
                            type="button"
                            onClick={() => removeColorway(colorway.id)}
                            aria-label="Remove colorway"
                            className="rounded-md p-1 text-stone-400 hover:bg-red-50 hover:text-red-600"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                  {colorway.error && (
                    <p className="mt-2 text-[11px] text-red-600">{colorway.error}</p>
                  )}
                </div>
              );
            })}
          </div>

          <button
            type="button"
            onClick={addColorway}
            className="inline-flex items-center gap-1.5 rounded-lg border border-stone-200 bg-white px-3 py-1.5 text-xs font-medium text-stone-600 transition hover:border-stone-300 hover:text-brand-black"
          >
            <Plus className="h-3.5 w-3.5" />
            Add colorway
          </button>
        </FormSection>

        {/* 03. Detail Gallery */}
        <FormSection step="03" title="Detail gallery" description="Optional extra shots.">
          <div className="flex flex-wrap items-center gap-3">
            {detailImages.map((img) => (
              <div
                key={img.id}
                className="relative h-20 w-20 overflow-hidden rounded-lg border border-stone-200 bg-stone-50"
              >
                {img.uploading ? (
                  <div className="flex h-full items-center justify-center">
                    <Loader2 className="h-4 w-4 animate-spin text-stone-400" />
                  </div>
                ) : img.image_url ? (
                  <img src={img.image_url} alt="" className="h-full w-full object-cover" />
                ) : (
                  <div className="flex h-full items-center justify-center text-red-500">
                    <ImageIcon className="h-4 w-4" />
                  </div>
                )}
                <button
                  type="button"
                  onClick={() => removeDetailImage(img.id)}
                  aria-label="Remove detail image"
                  className="absolute right-1 top-1 rounded bg-black/65 p-0.5 text-white hover:bg-black"
                >
                  <X className="h-3 w-3" />
                </button>
              </div>
            ))}

            <label className="flex h-20 w-20 cursor-pointer flex-col items-center justify-center gap-1 rounded-lg border border-dashed border-stone-300 text-[11px] text-stone-400 transition hover:border-brand-black hover:text-brand-black">
              <Plus className="h-4 w-4" />
              <span>Add</span>
              <input
                type="file"
                accept="image/*"
                multiple
                className="hidden"
                onChange={handleDetailFiles}
              />
            </label>
          </div>
        </FormSection>

        {/* 04. Variants */}
        <FormSection
          step="04"
          title="Variants"
          description="Generate preset sizes for a colorway or adjust individual rows."
        >
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={effectiveGenerateColorId}
              onChange={(e) => setGenerateColorId(e.target.value)}
              aria-label="Colorway for size generation"
              className="rounded-lg border border-stone-200 bg-white px-3 py-1.5 text-xs text-brand-black focus:border-brand-black focus:outline-none"
            >
              {namedColorways.length === 0 ? (
                <option value="">Name a colorway first</option>
              ) : (
                namedColorways.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.color}
                  </option>
                ))
              )}
            </select>

            <button
              type="button"
              onClick={() => generateVariantsForColor(effectiveGenerateColorId)}
              disabled={!effectiveGenerateColorId}
              className="inline-flex items-center gap-1.5 rounded-lg border border-stone-200 bg-white px-3 py-1.5 text-xs font-medium text-stone-700 transition hover:border-stone-300 hover:text-brand-black disabled:opacity-40"
            >
              <Sparkles className="h-3.5 w-3.5" />
              Generate sizes
            </button>

            <button
              type="button"
              onClick={addVariantRow}
              disabled={!effectiveGenerateColorId}
              className="inline-flex items-center gap-1.5 rounded-lg border border-stone-200 bg-white px-3 py-1.5 text-xs font-medium text-stone-700 transition hover:border-stone-300 hover:text-brand-black disabled:opacity-40"
            >
              <Plus className="h-3.5 w-3.5" />
              Add row
            </button>
          </div>

          {variants.length === 0 ? (
            <div className="rounded-lg border border-dashed border-stone-200 px-4 py-6 text-center text-xs text-stone-400">
              No variants yet.
            </div>
          ) : (
            <div className="overflow-x-auto rounded-lg border border-stone-200/80">
              <table className="min-w-full divide-y divide-stone-100 text-left text-xs">
                <thead className="bg-stone-50/70 text-[11px] font-medium text-stone-400">
                  <tr>
                    <th className="px-3 py-2">Colorway</th>
                    <th className="px-3 py-2">Size</th>
                    <th className="px-3 py-2">SKU</th>
                    <th className="px-3 py-2">Stock</th>
                    <th className="px-3 py-2">Override</th>
                    <th className="px-3 py-2 text-right" />
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-100">
                  {variants.map((variant) => (
                    <tr key={variant.id}>
                      <td className="px-3 py-2">
                        <select
                          value={variant.colorId}
                          onChange={(e) =>
                            updateVariant(variant.id, { colorId: e.target.value })
                          }
                          aria-label="Variant colorway"
                          className="rounded-md border border-stone-200 bg-white px-2 py-1 text-xs"
                        >
                          {colorways.map((c) => (
                            <option key={c.id} value={c.id}>
                              {c.color || 'Untitled'}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="px-3 py-2">
                        <select
                          value={variant.size}
                          onChange={(e) =>
                            updateVariant(variant.id, { size: e.target.value })
                          }
                          aria-label="Variant size"
                          className="rounded-md border border-stone-200 bg-white px-2 py-1 text-xs"
                        >
                          {!sizeOptions.includes(variant.size) && (
                            <option value={variant.size}>{variant.size}</option>
                          )}
                          {sizeOptions.map((s) => (
                            <option key={s} value={s}>
                              {s}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="px-3 py-2">
                        <div className="flex items-center gap-1">
                          <input
                            type="text"
                            value={variant.sku}
                            onChange={(e) =>
                              updateVariant(variant.id, {
                                sku: e.target.value,
                                skuTouched: true,
                              })
                            }
                            aria-label="Variant SKU"
                            className="w-40 rounded-md border border-stone-200 px-2 py-1 font-mono text-[11px]"
                          />
                          <button
                            type="button"
                            onClick={() => regenerateVariantSku(variant.id)}
                            aria-label="Reset SKU"
                            className="rounded p-1 text-stone-400 hover:text-brand-black"
                          >
                            <RefreshCw className="h-3 w-3" />
                          </button>
                        </div>
                      </td>
                      <td className="px-3 py-2">
                        <input
                          type="number"
                          min="0"
                          step="1"
                          value={variant.stock_quantity}
                          onChange={(e) =>
                            updateVariant(variant.id, {
                              stock_quantity: e.target.value,
                            })
                          }
                          aria-label="Variant stock"
                          className="w-20 rounded-md border border-stone-200 px-2 py-1 text-xs tabular-nums"
                        />
                      </td>
                      <td className="px-3 py-2">
                        <input
                          type="number"
                          min="0"
                          step="0.01"
                          value={variant.price_override}
                          onChange={(e) =>
                            updateVariant(variant.id, {
                              price_override: e.target.value,
                            })
                          }
                          placeholder="—"
                          aria-label="Price override"
                          className="w-20 rounded-md border border-stone-200 px-2 py-1 text-xs tabular-nums"
                        />
                      </td>
                      <td className="px-3 py-2 text-right">
                        <button
                          type="button"
                          onClick={() => removeVariantRow(variant.id)}
                          aria-label="Remove variant"
                          className="rounded p-1 text-stone-400 hover:bg-red-50 hover:text-red-600"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </FormSection>

        {/* Sticky footer */}
        <div className="sticky bottom-3 z-20 flex items-center justify-between rounded-xl border border-stone-200 bg-white/95 px-4 py-3 shadow-sm backdrop-blur-xs">
          <div className="text-xs text-stone-500">
            {submitStage || `${colorways.length} colorways · ${variants.length} variants`}
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onCancel}
              disabled={submitting}
              className="rounded-lg px-3 py-1.5 text-xs font-medium text-stone-600 hover:bg-stone-100 disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={busy}
              className="inline-flex items-center gap-1.5 rounded-lg bg-brand-black px-4 py-2 text-xs font-medium text-white transition hover:bg-stone-800 disabled:opacity-50"
            >
              {busy && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              {submitting ? 'Saving...' : isEditing ? 'Save changes' : 'Create product'}
            </button>
          </div>
        </div>
      </form>
    </div>
  );
};