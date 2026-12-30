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

/** Product natures used by the admin create form, grouped by department. */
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

/** "Generate Sizes for Color" size presets by department. */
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

const labelClass =
  'block text-[11px] font-extrabold uppercase tracking-wider text-stone-500';
const inputClass =
  'w-full rounded-xl border border-stone-300 bg-white px-3.5 py-2.5 text-sm text-brand-black transition placeholder:text-stone-400 focus:border-brand-black focus:outline-none focus:ring-2 focus:ring-brand-volt/40 disabled:cursor-not-allowed disabled:bg-stone-100 disabled:text-stone-400';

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

/** Builds a suggested SKU from the product slug, colour, and size. */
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

/** Keeps the cover on the preferred row only while it still has an image. */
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
  <section className="rounded-2xl border border-stone-200 bg-white p-4 shadow-sm sm:p-6">
    <div className="flex items-start gap-3">
      <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-brand-black text-[11px] font-black text-brand-volt">
        {step}
      </span>
      <div className="min-w-0">
        <h2 className="text-sm font-black tracking-tight text-brand-black sm:text-base">{title}</h2>
        {description && <p className="mt-0.5 text-xs text-stone-500">{description}</p>}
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
      fail('Please wait for all colourway images to finish uploading.');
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
      fail('Add at least one complete colorway with a colour name and image before submitting.');
      return;
    }

    const seenColorNames = new Set<string>();
    for (const colorway of completeColorways) {
      const key = colorway.color.trim().toLowerCase();
      if (seenColorNames.has(key)) {
        fail(`Colour names must be unique across colorways ("${colorway.color.trim()}").`);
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
      fail('Add at least one variant (use “Generate Sizes for Color”).');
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
        fail(
          `${label} uses a colourway that needs both a colour name and an uploaded image.`
        );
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

      const sku =
        variant.sku.trim() || buildSku(skuBase, colorName, variant.size);
      if (seenSkus.has(sku.toLowerCase())) {
        fail(`Duplicate SKU "${sku}". Make sure every variant has a unique SKU.`);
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
      detail_images: detailImages
        .map((image) => image.image_url.trim())
        .filter(Boolean),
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

        // Delete removed variants first so recreated SKUs/size-color combos don't collide.
        for (let index = 0; index < deletedVariantIds.length; index += 1) {
          setSubmitStage(
            `Removing variants ${index + 1} of ${deletedVariantIds.length}...`
          );
          await adminFetch<{ id: string }>(
            `/admin/products/${initialProduct.id}/variants/${deletedVariantIds[index]}`,
            { method: 'DELETE' }
          );
        }

        setSubmitStage('Saving product changes...');
        const updated = await adminFetch<AdminProduct>(
          `/admin/products/${initialProduct.id}`,
          {
            method: 'PATCH',
            body: JSON.stringify(payload),
          }
        );

        const savedVariants: AdminVariant[] = [];
        for (let index = 0; index < preparedVariants.length; index += 1) {
          const { existingVariantId, ...variantPayload } = preparedVariants[index];
          setSubmitStage(`Saving variants ${index + 1} of ${preparedVariants.length}...`);
          if (existingVariantId) {
            const saved = await adminFetch<AdminVariant>(
              `/admin/products/${initialProduct.id}/variants/${existingVariantId}`,
              {
                method: 'PATCH',
                body: JSON.stringify(variantPayload),
              }
            );
            savedVariants.push(saved);
          } else {
            const saved = await adminFetch<AdminVariant>(
              `/admin/products/${initialProduct.id}/variants`,
              {
                method: 'POST',
                body: JSON.stringify(variantPayload),
              }
            );
            savedVariants.push(saved);
          }
        }

        const completeProduct: AdminProduct = {
          ...updated,
          image_url: coverColorway.image_url.trim(),
          color_images: payload.color_images,
          variants: savedVariants,
        };
        showToast(`Updated "${updated.name}".`);
        onCreated(completeProduct);
        return;
      }

      setSubmitStage('Creating product...');
      const created = await adminFetch<AdminProduct>('/admin/products', {
        method: 'POST',
        body: JSON.stringify({
          ...payload,
          variants: preparedVariants.map(({ existingVariantId: _unused, ...variant }) => variant),
        }),
      });

      const completeProduct: AdminProduct = {
        ...created,
        image_url: coverColorway.image_url.trim(),
        color_images: payload.color_images,
        variants: created.variants || [],
      };
      showToast(
        `Created "${created.name}" with ${completeProduct.variants.length} variant${
          completeProduct.variants.length === 1 ? '' : 's'
        }.`
      );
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
    <div className="mx-auto w-full max-w-5xl" aria-busy={submitting}>
      <form onSubmit={handleSubmit} noValidate className="flex flex-col">
        <div className="space-y-5">
          <div className="space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="flex items-start gap-3">
                <button
                  type="button"
                  onClick={onCancel}
                  disabled={submitting}
                  aria-label="Back to products"
                  className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-stone-300 bg-white text-stone-600 transition hover:border-brand-black hover:text-brand-black disabled:opacity-50"
                >
                  <ArrowLeft className="h-4 w-4" />
                </button>
                <div>
                  <h1 className="text-2xl font-black tracking-tight text-brand-black sm:text-3xl">
                    {isEditing ? 'Edit Product' : 'Create Product'}
                  </h1>
                  <p className="mt-0.5 text-xs font-medium text-stone-500 sm:text-sm">
                    {isEditing
                      ? 'Update catalog details, colorway images, and size variants.'
                      : 'Add catalog details, colorway images, and size variants.'}
                  </p>
                </div>
              </div>
            </div>

            {formMessage && (
              <div
                role={formMessage.type === 'error' ? 'alert' : 'status'}
                className={`flex items-start justify-between gap-3 rounded-2xl px-4 py-3 text-xs font-semibold ${
                  formMessage.type === 'success'
                    ? 'bg-emerald-50 text-emerald-800'
                    : 'bg-red-50 text-red-700'
                }`}
              >
                <span className="flex items-start gap-2">
                  {formMessage.type === 'error' && (
                    <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                  )}
                  {formMessage.text}
                </span>
                <button
                  type="button"
                  onClick={() => setFormMessage(null)}
                  aria-label="Dismiss message"
                  className="rounded-lg p-1 text-current opacity-70 transition hover:opacity-100"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            )}
          </div>
            {/* 1. Product details */}
          <FormSection
            step="1"
            title="Product details"
            description="Storefront name, categorization, pricing, and copy."
          >
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="cp-name" className={labelClass}>
                  Product name (English) <span className="text-red-500">*</span>
                </label>
                <input
                  id="cp-name"
                  type="text"
                  required
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                  placeholder="Mekong Aero Singlet"
                  className={`${inputClass} mt-1.5`}
                />
              </div>
              <div>
                <label htmlFor="cp-name-km" className={labelClass}>
                  Product name (Khmer) <span className="font-semibold normal-case">optional</span>
                </label>
                <input
                  id="cp-name-km"
                  type="text"
                  lang="km"
                  value={nameKm}
                  onChange={(event) => setNameKm(event.target.value)}
                  placeholder="ឈ្មោះផលិតផលជាភាសាខ្មែរ"
                  className={`${inputClass} mt-1.5`}
                />
              </div>
            </div>

            <div>
              <label htmlFor="cp-slug" className={labelClass}>
                Slug
              </label>
              <div className="mt-1.5 flex gap-2">
                <input
                  id="cp-slug"
                  type="text"
                  value={slug}
                  onChange={(event) => {
                    setSlugTouched(true);
                    setSlug(event.target.value);
                  }}
                  placeholder="mekong-aero-singlet"
                  className={`${inputClass} font-mono text-xs sm:text-sm`}
                />
                {slugTouched && (
                  <button
                    type="button"
                    onClick={() => {
                      setSlugTouched(false);
                      setSlug(slugify(name));
                    }}
                    className="inline-flex shrink-0 items-center gap-1.5 rounded-xl border border-stone-300 bg-white px-3 py-2 text-[11px] font-extrabold text-stone-600 transition hover:border-brand-black hover:text-brand-black"
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                    Auto
                  </button>
                )}
              </div>
              <p className="mt-1 text-[11px] text-stone-400">
                Auto-generated from the English name. Edit it to customize.
              </p>
            </div>

            <div className="grid gap-4 sm:grid-cols-3">
              <div>
                <label htmlFor="cp-department" className={labelClass}>
                  Department <span className="text-red-500">*</span>
                </label>
                <select
                  id="cp-department"
                  value={department}
                  onChange={(event) =>
                    handleDepartmentChange(event.target.value as DepartmentValue)
                  }
                  className={`${inputClass} mt-1.5`}
                >
                  {DEPARTMENTS.map((item) => (
                    <option key={item.value} value={item.value}>
                      {item.label}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="cp-category" className={labelClass}>
                  Product nature <span className="text-red-500">*</span>
                </label>
                <select
                  id="cp-category"
                  value={category}
                  onChange={(event) => handleCategoryChange(event.target.value)}
                  className={`${inputClass} mt-1.5`}
                >
                  {!natureOptions.includes(category) && category && (
                    <option value={category}>{category}</option>
                  )}
                  {natureOptions.map((option) => (
                    <option key={option} value={option}>
                      {option}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="cp-audience" className={labelClass}>
                  Audience
                </label>
                <select
                  id="cp-audience"
                  value={audience}
                  onChange={(event) => setAudience(event.target.value)}
                  className={`${inputClass} mt-1.5`}
                >
                  {!AUDIENCES.includes(audience) && audience && (
                    <option value={audience}>{audience}</option>
                  )}
                  {AUDIENCES.map((option) => (
                    <option key={option} value={option}>
                      {option}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="cp-base-price" className={labelClass}>
                  Base price (USD) <span className="text-red-500">*</span>
                </label>
                <input
                  id="cp-base-price"
                  type="number"
                  min="0"
                  step="0.01"
                  inputMode="decimal"
                  required
                  value={basePrice}
                  onChange={(event) => setBasePrice(event.target.value)}
                  placeholder="34.00"
                  className={`${inputClass} mt-1.5`}
                />
              </div>
              <div>
                <label htmlFor="cp-compare-price" className={labelClass}>
                  Compare-at price (USD){' '}
                  <span className="font-semibold normal-case">optional</span>
                </label>
                <input
                  id="cp-compare-price"
                  type="number"
                  min="0"
                  step="0.01"
                  inputMode="decimal"
                  value={compareAtPrice}
                  onChange={(event) => setCompareAtPrice(event.target.value)}
                  placeholder="39.00"
                  className={`${inputClass} mt-1.5`}
                />
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="cp-description" className={labelClass}>
                  Description (English)
                </label>
                <textarea
                  id="cp-description"
                  rows={3}
                  value={description}
                  onChange={(event) => setDescription(event.target.value)}
                  placeholder="Featherweight micro-perforated mesh engineered to dump heat."
                  className={`${inputClass} mt-1.5 resize-y`}
                />
              </div>
              <div>
                <label htmlFor="cp-description-km" className={labelClass}>
                  Description (Khmer)
                </label>
                <textarea
                  id="cp-description-km"
                  rows={3}
                  lang="km"
                  value={descriptionKm}
                  onChange={(event) => setDescriptionKm(event.target.value)}
                  placeholder="ការពិពណ៌នាផលិតផលជាភាសាខ្មែរ"
                  className={`${inputClass} mt-1.5 resize-y`}
                />
              </div>
            </div>

            <div className="grid gap-4 lg:grid-cols-2">
              <fieldset>
                <legend className={labelClass}>Status</legend>
                <div className="mt-1.5 grid grid-cols-2 gap-1 rounded-xl border border-stone-200 bg-stone-100 p-1">
                  <button
                    type="button"
                    aria-pressed={status === 'active'}
                    onClick={() => setStatus('active')}
                    className={`rounded-lg px-3 py-2 text-xs font-extrabold transition ${
                      status === 'active'
                        ? 'bg-brand-black text-brand-volt shadow-sm'
                        : 'text-stone-600 hover:text-brand-black'
                    }`}
                  >
                    Active
                  </button>
                  <button
                    type="button"
                    aria-pressed={status === 'draft'}
                    onClick={() => setStatus('draft')}
                    className={`rounded-lg px-3 py-2 text-xs font-extrabold transition ${
                      status === 'draft'
                        ? 'bg-brand-black text-brand-volt shadow-sm'
                        : 'text-stone-600 hover:text-brand-black'
                    }`}
                  >
                    Draft
                  </button>
                </div>
                <p className="mt-1 text-[11px] text-stone-400">
                  Active products are visible in the storefront. Drafts stay hidden.
                </p>
              </fieldset>

              <fieldset>
                <legend className={labelClass}>Merchandising flags</legend>
                <div className="mt-1.5 grid gap-2 sm:grid-cols-2">
                  <label
                    className={`flex cursor-pointer items-center gap-2.5 rounded-xl border px-3 py-2.5 transition ${
                      isFeatured
                        ? 'border-brand-black bg-stone-50'
                        : 'border-stone-200 bg-white hover:border-stone-400'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={isFeatured}
                      onChange={(event) => setIsFeatured(event.target.checked)}
                      className="h-4 w-4 accent-brand-black"
                    />
                    <Star
                      className={`h-4 w-4 shrink-0 ${
                        isFeatured ? 'fill-current text-brand-orange' : 'text-stone-400'
                      }`}
                    />
                    <span className="text-xs font-extrabold text-brand-black">Featured</span>
                  </label>
                  <label
                    className={`flex cursor-pointer items-center gap-2.5 rounded-xl border px-3 py-2.5 transition ${
                      isBestSeller
                        ? 'border-brand-black bg-stone-50'
                        : 'border-stone-200 bg-white hover:border-stone-400'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={isBestSeller}
                      onChange={(event) => setIsBestSeller(event.target.checked)}
                      className="h-4 w-4 accent-brand-black"
                    />
                    <Flame
                      className={`h-4 w-4 shrink-0 ${
                        isBestSeller ? 'fill-current text-brand-orange' : 'text-stone-400'
                      }`}
                    />
                    <span className="text-xs font-extrabold text-brand-black">Best Seller</span>
                  </label>
                </div>
              </fieldset>
            </div>
          </FormSection>

          {/* 2. Colours & images */}
          <FormSection
            step="2"
            title="Colours & images"
            description="Upload a 4:5 image per colourway, then pick which image is the default product cover."
          >
            <div className="space-y-3">
              {colorways.map((colorway, index) => {
                const isCover = coverColorId === colorway.id;
                const fileInputId = `color-file-${colorway.id}`;
                const pickerValue = normalizeHex(colorway.hex);
                return (
                  <div
                    key={colorway.id}
                    className={`relative rounded-2xl border p-3 transition sm:p-4 ${
                      isCover ? 'border-brand-black bg-stone-50/70' : 'border-stone-200 bg-white'
                    }`}
                  >
                    <input
                      id={fileInputId}
                      type="file"
                      accept="image/*"
                      className="sr-only"
                      disabled={colorway.uploading}
                      onChange={(event) => handleColorFileInput(colorway.id, event)}
                    />

                    <div className="flex flex-col gap-3 sm:flex-row">
                      {/* 4:5 live preview / dropzone */}
                      <div
                        onDragOver={(event) => {
                          event.preventDefault();
                          if (!colorway.uploading) setDragOverId(colorway.id);
                        }}
                        onDragLeave={() =>
                          setDragOverId((prev) => (prev === colorway.id ? null : prev))
                        }
                        onDrop={(event) => {
                          event.preventDefault();
                          setDragOverId(null);
                          if (colorway.uploading) return;
                          const file = event.dataTransfer.files?.[0];
                          if (file) void handleColorFile(colorway.id, file);
                        }}
                        className={`relative aspect-[4/5] w-full max-w-[160px] shrink-0 overflow-hidden rounded-xl border-2 border-dashed bg-stone-100 transition ${
                          dragOverId === colorway.id
                            ? 'border-brand-orange bg-orange-50'
                            : colorway.error
                              ? 'border-red-300'
                              : 'border-stone-300'
                        }`}
                      >
                        {colorway.image_url ? (
                          <>
                            <img
                              src={colorway.image_url}
                              alt={
                                colorway.color.trim()
                                  ? `${colorway.color} colourway preview`
                                  : 'Colourway preview'
                              }
                              className="h-full w-full object-cover"
                            />
                            <div className="absolute inset-x-0 bottom-0 flex items-center justify-end gap-1 bg-gradient-to-t from-black/70 via-black/25 to-transparent p-1.5">
                              <label
                                htmlFor={fileInputId}
                                title="Replace image"
                                aria-label="Replace image"
                                className={`inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-lg bg-white/95 text-stone-700 shadow-sm transition hover:bg-white hover:text-brand-black ${
                                  colorway.uploading ? 'pointer-events-none opacity-50' : ''
                                }`}
                              >
                                <Upload className="h-3.5 w-3.5" />
                              </label>
                              <button
                                type="button"
                                onClick={() => removeColorImage(colorway.id)}
                                disabled={colorway.uploading}
                                title="Remove image"
                                aria-label="Remove image"
                                className="inline-flex h-7 w-7 items-center justify-center rounded-lg bg-white/95 text-stone-700 shadow-sm transition hover:bg-white hover:text-red-600 disabled:opacity-50"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                            {colorway.uploading && (
                              <div className="absolute inset-0 flex items-center justify-center bg-white/75">
                                <Loader2 className="h-5 w-5 animate-spin text-brand-black" />
                              </div>
                            )}
                          </>
                        ) : (
                          <label
                            htmlFor={fileInputId}
                            className={`flex h-full w-full flex-col items-center justify-center gap-1.5 px-2 text-center transition ${
                              colorway.uploading
                                ? 'cursor-wait'
                                : 'cursor-pointer hover:bg-stone-50'
                            }`}
                          >
                            {colorway.uploading ? (
                              <Loader2 className="h-5 w-5 animate-spin text-brand-black" />
                            ) : (
                              <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-white text-stone-500 shadow-sm">
                                <Upload className="h-4 w-4" />
                              </span>
                            )}
                            <span className="text-[10px] font-extrabold leading-tight text-stone-600">
                              {colorway.uploading
                                ? 'Compressing & uploading...'
                                : dragOverId === colorway.id
                                  ? 'Drop image here'
                                  : 'Drag & drop or choose image'}
                            </span>
                            <span className="text-[9px] font-semibold leading-tight text-stone-400">
                              4:5 · JPG, PNG, WebP · max 25MB
                            </span>
                          </label>
                        )}
                      </div>

                      {/* Colour details */}
                      <div className="min-w-0 flex-1 space-y-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="text-[11px] font-extrabold uppercase tracking-wider text-stone-400">
                            Colourway {index + 1}
                          </span>
                          <div className="flex items-center gap-1.5">
                            {isCover && (
                              <span className="inline-flex items-center gap-1 rounded-full bg-brand-black px-2 py-1 text-[9px] font-extrabold uppercase tracking-wide text-brand-volt">
                                <Star className="h-2.5 w-2.5 fill-current" />
                                Default cover
                              </span>
                            )}
                            <button
                              type="button"
                              onClick={() => removeColorway(colorway.id)}
                              disabled={colorways.length <= 1 || colorway.uploading}
                              aria-label={`Remove colourway ${index + 1}`}
                              title={
                                colorways.length <= 1
                                  ? 'At least one colourway is required'
                                  : 'Remove colourway'
                              }
                              className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-stone-200 bg-white text-stone-500 transition hover:border-red-300 hover:bg-red-50 hover:text-red-600 disabled:cursor-not-allowed disabled:opacity-40"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>

                        <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_auto]">
                          <div>
                            <label
                              htmlFor={`color-name-${colorway.id}`}
                              className={labelClass}
                            >
                              Colour name <span className="text-red-500">*</span>
                            </label>
                            <input
                              id={`color-name-${colorway.id}`}
                              type="text"
                              value={colorway.color}
                              onChange={(event) =>
                                updateColorway(colorway.id, { color: event.target.value })
                              }
                              placeholder="e.g. Signal Orange"
                              className={`${inputClass} mt-1.5`}
                            />
                          </div>
                          <div>
                            <label
                              htmlFor={`color-hex-${colorway.id}`}
                              className={labelClass}
                            >
                              Swatch
                            </label>
                            <div className="mt-1.5 flex items-center gap-2">
                              <input
                                type="color"
                                value={pickerValue}
                                aria-label={`Colour picker for colourway ${index + 1}`}
                                onChange={(event) =>
                                  updateColorway(colorway.id, {
                                    hex: event.target.value.toUpperCase(),
                                  })
                                }
                                className="h-10 w-10 shrink-0 cursor-pointer rounded-xl border border-stone-300 bg-white p-1"
                              />
                              <input
                                id={`color-hex-${colorway.id}`}
                                type="text"
                                maxLength={7}
                                value={colorway.hex}
                                onChange={(event) =>
                                  updateColorway(colorway.id, {
                                    hex: event.target.value.toUpperCase(),
                                  })
                                }
                                onBlur={() =>
                                  updateColorway(colorway.id, {
                                    hex: normalizeHex(colorway.hex),
                                  })
                                }
                                placeholder="#0F1115"
                                className={`${inputClass} w-24 px-2.5 font-mono text-xs uppercase`}
                              />
                            </div>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            onClick={() => setCoverColorId(colorway.id)}
                            disabled={isCover || !colorway.image_url}
                            title={
                              !colorway.image_url
                                ? 'Upload an image first'
                                : 'Use this image as the product cover'
                            }
                            className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-[11px] font-extrabold transition ${
                              isCover
                                ? 'border-brand-black bg-brand-black text-brand-volt'
                                : 'border-stone-300 bg-white text-stone-600 hover:border-brand-black hover:text-brand-black'
                            } disabled:cursor-not-allowed disabled:opacity-50`}
                          >
                            <Star
                              className={`h-3.5 w-3.5 ${isCover ? 'fill-current' : ''}`}
                            />
                            {isCover ? 'Default Cover' : 'Set as Default Cover'}
                          </button>
                          <label
                            htmlFor={fileInputId}
                            className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-stone-300 bg-white px-2.5 py-1.5 text-[11px] font-extrabold text-stone-600 transition hover:border-brand-black hover:text-brand-black ${
                              colorway.uploading ? 'pointer-events-none opacity-50' : ''
                            }`}
                          >
                            {colorway.uploading ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            ) : (
                              <Upload className="h-3.5 w-3.5" />
                            )}
                            {colorway.uploading
                              ? 'Uploading...'
                              : colorway.image_url
                                ? 'Replace image'
                                : 'Upload image'}
                          </label>
                        </div>

                        {colorway.error && (
                          <p
                            role="alert"
                            className="flex items-start gap-1.5 rounded-lg bg-red-50 px-2.5 py-2 text-[11px] font-semibold text-red-700"
                          >
                            <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                            {colorway.error}
                          </p>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            <button
              type="button"
              onClick={addColorway}
              disabled={submitting}
              className="inline-flex items-center gap-1.5 rounded-xl border border-dashed border-stone-400 bg-white px-3.5 py-2.5 text-xs font-extrabold text-stone-700 transition hover:border-brand-black hover:text-brand-black disabled:opacity-50"
            >
              <Plus className="h-4 w-4" />
              Add Colourway
            </button>
          </FormSection>

          {/* 3. Variants */}
          <FormSection
            step="3"
            title="Variants"
            description="Generate the department's sizes for a colour, then adjust SKUs, stock, or price overrides."
          >
            <div className="rounded-xl border border-stone-200 bg-stone-50 p-3">
              <div className="flex flex-col gap-2.5 sm:flex-row sm:items-end">
                <div className="min-w-0 flex-1">
                  <label htmlFor="cp-generate-color" className={labelClass}>
                    Colour
                  </label>
                  <select
                    id="cp-generate-color"
                    value={effectiveGenerateColorId}
                    onChange={(event) => setGenerateColorId(event.target.value)}
                    disabled={namedColorways.length === 0 || submitting}
                    className={`${inputClass} mt-1.5`}
                  >
                    {namedColorways.length === 0 ? (
                      <option value="">Add and name a colourway first</option>
                    ) : (
                      namedColorways.map((colorway) => (
                        <option key={colorway.id} value={colorway.id}>
                          {colorway.color}
                        </option>
                      ))
                    )}
                  </select>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    if (effectiveGenerateColorId) {
                      generateVariantsForColor(effectiveGenerateColorId);
                    }
                  }}
                  disabled={!effectiveGenerateColorId || submitting}
                  className="inline-flex items-center justify-center gap-2 rounded-xl bg-brand-black px-4 py-2.5 text-xs font-extrabold text-brand-volt transition hover:bg-brand-slate disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  Generate Sizes for Color
                </button>
              </div>
              <p className="mt-2 text-[11px] font-medium text-stone-500">
                {DEPARTMENTS.find((item) => item.value === department)?.label} preset:{' '}
                {sizeOptions.join(', ')}
              </p>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-bold text-stone-600">
                {variants.length} variant{variants.length === 1 ? '' : 's'}
              </span>
              <button
                type="button"
                onClick={addVariantRow}
                disabled={submitting}
                className="inline-flex items-center gap-1.5 rounded-lg border border-stone-300 bg-white px-2.5 py-1.5 text-[11px] font-extrabold text-stone-700 transition hover:border-brand-black hover:text-brand-black disabled:opacity-50"
              >
                <Plus className="h-3.5 w-3.5" />
                Add Variant
              </button>
            </div>

            {variants.length === 0 ? (
              <div className="rounded-xl border border-dashed border-stone-300 bg-stone-50 px-4 py-6 text-center">
                <p className="text-xs font-extrabold text-brand-black">No variants yet</p>
                <p className="mt-1 text-[11px] text-stone-500">
                  Use “Generate Sizes for Color” or add variants one by one.
                </p>
              </div>
            ) : (
              <div className="space-y-2.5">
                {variants.map((variant, index) => {
                  const variantColorway = colorways.find(
                    (colorway) => colorway.id === variant.colorId
                  );
                  return (
                    <div
                      key={variant.id}
                      className="rounded-xl border border-stone-200 bg-stone-50/70 p-3"
                    >
                      <div className="grid gap-2.5 sm:grid-cols-12 sm:items-end">
                        <div className="sm:col-span-3">
                          <label
                            htmlFor={`variant-color-${variant.id}`}
                            className={labelClass}
                          >
                            Colour #{index + 1}
                          </label>
                          <div className="mt-1.5 flex items-center gap-2">
                            <span
                              aria-hidden="true"
                              className="h-4 w-4 shrink-0 rounded-full border border-stone-300"
                              style={{
                                backgroundColor: normalizeHex(
                                  variantColorway?.hex || '#D6D3D1',
                                  '#D6D3D1'
                                ),
                              }}
                            />
                            <select
                              id={`variant-color-${variant.id}`}
                              value={variant.colorId}
                              onChange={(event) =>
                                updateVariant(variant.id, {
                                  colorId: event.target.value,
                                })
                              }
                              className={inputClass}
                            >
                              {!namedColorways.some(
                                (colorway) => colorway.id === variant.colorId
                              ) && <option value="">Select a colourway</option>}
                              {namedColorways.map((colorway) => (
                                <option key={colorway.id} value={colorway.id}>
                                  {colorway.color}
                                </option>
                              ))}
                            </select>
                          </div>
                        </div>

                        <div className="sm:col-span-2">
                          <label
                            htmlFor={`variant-size-${variant.id}`}
                            className={labelClass}
                          >
                            Size
                          </label>
                          <select
                            id={`variant-size-${variant.id}`}
                            value={variant.size}
                            onChange={(event) =>
                              updateVariant(variant.id, { size: event.target.value })
                            }
                            className={`${inputClass} mt-1.5`}
                          >
                            {!sizeOptions.includes(variant.size) && (
                              <option value={variant.size}>{variant.size}</option>
                            )}
                            {sizeOptions.map((size) => (
                              <option key={size} value={size}>
                                {size}
                              </option>
                            ))}
                          </select>
                        </div>

                        <div className="sm:col-span-3">
                          <label
                            htmlFor={`variant-sku-${variant.id}`}
                            className={labelClass}
                          >
                            SKU{' '}
                            <span className="font-semibold normal-case">
                              {variant.skuTouched ? '(edited)' : '(auto)'}
                            </span>
                          </label>
                          <div className="mt-1.5 flex gap-1.5">
                            <input
                              id={`variant-sku-${variant.id}`}
                              type="text"
                              value={variant.sku}
                              onChange={(event) =>
                                updateVariant(variant.id, {
                                  sku: event.target.value,
                                  skuTouched: true,
                                })
                              }
                              placeholder="MEKONG-AERO-SINGLET-SIGNAL-ORANGE-M"
                              className={`${inputClass} min-w-0 px-2.5 font-mono text-xs uppercase`}
                            />
                            <button
                              type="button"
                              onClick={() => regenerateVariantSku(variant.id)}
                              title="Reset to auto-generated SKU"
                              aria-label="Reset SKU to auto-generated"
                              className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-stone-300 bg-white text-stone-500 transition hover:border-brand-black hover:text-brand-black"
                            >
                              <RefreshCw className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>

                        <div className="sm:col-span-2">
                          <label
                            htmlFor={`variant-stock-${variant.id}`}
                            className={labelClass}
                          >
                            Stock
                          </label>
                          <input
                            id={`variant-stock-${variant.id}`}
                            type="number"
                            min="0"
                            step="1"
                            inputMode="numeric"
                            value={variant.stock_quantity}
                            onChange={(event) =>
                              updateVariant(variant.id, {
                                stock_quantity: event.target.value,
                              })
                            }
                            className={`${inputClass} mt-1.5 px-2.5`}
                          />
                        </div>

                        <div className="sm:col-span-2">
                          <label
                            htmlFor={`variant-price-${variant.id}`}
                            className={labelClass}
                          >
                            Price override
                          </label>
                          <input
                            id={`variant-price-${variant.id}`}
                            type="number"
                            min="0"
                            step="0.01"
                            inputMode="decimal"
                            value={variant.price_override}
                            onChange={(event) =>
                              updateVariant(variant.id, {
                                price_override: event.target.value,
                              })
                            }
                            placeholder="Optional"
                            className={`${inputClass} mt-1.5 px-2.5`}
                          />
                        </div>
                      </div>
                      <div className="mt-2 flex justify-end">
                        <button
                          type="button"
                          onClick={() => removeVariantRow(variant.id)}
                          disabled={submitting}
                          className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-bold text-stone-500 transition hover:bg-red-50 hover:text-red-600 disabled:opacity-50"
                        >
                          <Trash2 className="h-3 w-3" />
                          Remove variant
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </FormSection>

          {/* 4. Additional product gallery images */}
          <FormSection
            step="4"
            title="Product gallery images"
            description="Images shown as thumbnails beside the main product photo."
          >
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {detailImages.map((image, index) => (
                <div
                  key={image.id}
                  className="relative overflow-hidden rounded-xl border border-stone-200 bg-stone-50"
                >
                  {image.image_url ? (
                    <img
                      src={image.image_url}
                      alt={`Product gallery image ${index + 1}`}
                      className="aspect-[4/5] w-full object-cover"
                    />
                  ) : (
                    <div className="flex aspect-[4/5] w-full flex-col items-center justify-center gap-2 text-stone-400">
                      {image.uploading ? (
                        <>
                          <Loader2 className="h-5 w-5 animate-spin" />
                          <span className="text-[11px] font-bold">Uploading...</span>
                        </>
                      ) : (
                        <AlertCircle className="h-5 w-5 text-red-500" />
                      )}
                    </div>
                  )}
                  {!image.uploading && (
                    <button
                      type="button"
                      onClick={() => removeDetailImage(image.id)}
                      aria-label={`Remove gallery image ${index + 1}`}
                      className="absolute right-2 top-2 inline-flex h-8 w-8 items-center justify-center rounded-lg bg-white/95 text-stone-700 shadow-sm transition hover:text-red-600"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                  {image.error && (
                    <p
                      role="alert"
                      className="bg-red-50 px-2.5 py-2 text-[11px] font-semibold text-red-700"
                    >
                      {image.error}
                    </p>
                  )}
                </div>
              ))}

              <label className="relative flex aspect-[4/5] cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed border-stone-300 bg-white text-center transition hover:border-brand-black hover:bg-stone-50">
                <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-stone-100 text-stone-600">
                  <Upload className="h-4 w-4" />
                </span>
                <span className="text-xs font-extrabold text-stone-700">
                  Upload gallery images
                </span>
                <span className="px-3 text-[10px] font-semibold text-stone-400">
                  JPG, PNG, WebP · max 25MB
                </span>
                <input
                  type="file"
                  accept="image/*"
                  multiple
                  className="sr-only"
                  onChange={handleDetailFiles}
                />
              </label>
            </div>
          </FormSection>

        </div>

        {/* Bottom action section — in normal form flow, not fixed */}
        <div className="mt-5 flex flex-col-reverse gap-2 rounded-2xl border border-stone-200 bg-white px-4 py-3 shadow-sm sm:flex-row sm:items-center sm:justify-between">
          <p
            aria-live="polite"
            className="text-[11px] font-semibold text-stone-500"
          >
            {submitStage ||
              (isUploading
                ? 'Uploading colourway images...'
                : isEditing
                  ? 'Changes to product details, colorways, and variants are saved together.'
                  : 'The product is created first, then its variants are saved.')}
          </p>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onCancel}
              disabled={submitting}
              className="flex-1 rounded-xl border border-stone-300 bg-white px-4 py-2.5 text-xs font-bold text-stone-700 transition hover:bg-stone-50 disabled:opacity-50 sm:flex-none"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={busy}
              className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl bg-brand-black px-5 py-2.5 text-xs font-extrabold text-brand-volt transition hover:bg-brand-slate disabled:cursor-not-allowed disabled:opacity-60 sm:min-w-[190px] sm:flex-none"
            >
              {busy && <Loader2 className="h-4 w-4 animate-spin" />}
              {submitting
                ? submitStage || (isEditing ? 'Saving...' : 'Creating...')
                : isUploading
                  ? 'Uploading images...'
                  : isEditing
                    ? 'Save Changes'
                    : 'Create Product'}
            </button>
          </div>
        </div>
      </form>
    </div>
  );
};
