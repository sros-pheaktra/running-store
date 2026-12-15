import React, { useCallback, useEffect, useState } from 'react';
import {
  Image as ImageIcon,
  Loader2,
  Plus,
  RefreshCw,
  Save,
  Trash2,
  Upload,
} from 'lucide-react';
import { adminFetch } from './adminApi';
import { AdminProduct, AdminVariant } from './types';
import { SectionState, formatUsd } from './AdminBadges';

const SIZES = ['XS', 'S', 'M', 'L', 'XL', 'S/M', 'L/XL', 'OS'];
const CATEGORIES = [
  'Running Apparel',
  'Running Shorts',
  'Accessories & Belts',
  'Hydration & Packs',
];
const AUDIENCES = ['Unisex', 'Men', 'Women', 'Accessories'];

interface DraftVariant {
  size: string;
  color: string;
  sku: string;
  stock_quantity: string;
}

const DEFAULT_VARIANTS: DraftVariant[] = [
  { size: 'S', color: 'Volt Black', sku: '', stock_quantity: '15' },
  { size: 'M', color: 'Volt Black', sku: '', stock_quantity: '20' },
  { size: 'L', color: 'Volt Black', sku: '', stock_quantity: '15' },
];

async function compressImageToDataUrl(
  file: File,
  maxDim = 1400,
  quality = 0.85
): Promise<string> {
  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Failed to load image'));
      el.src = objectUrl;
    });

    const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(img.width * scale));
    canvas.height = Math.max(1, Math.round(img.height * scale));

    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas 2D context unavailable');
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

    return canvas.toDataURL('image/jpeg', quality);
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

const AdminProductCard: React.FC<{
  product: AdminProduct;
  onProductChange: (product: AdminProduct) => void;
}> = ({ product, onProductChange }) => {
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [savingId, setSavingId] = useState<string | null>(null);
  const [message, setMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(
    null
  );

  const [showAddVariant, setShowAddVariant] = useState(false);
  const [newSize, setNewSize] = useState('M');
  const [newColor, setNewColor] = useState('Volt Black');
  const [newSku, setNewSku] = useState('');
  const [newStock, setNewStock] = useState('10');
  const [addingVariant, setAddingVariant] = useState(false);

  const variants = product.variants || [];
  const image =
    variants.find((v) => v.image_url)?.image_url ||
    `https://placehold.co/120x120/0F1115/A3E635?text=${encodeURIComponent(product.name.slice(0, 2))}`;
  const lowStockCount = variants.filter((v) => v.stock_quantity <= 3).length;

  const saveStock = async (variant: AdminVariant) => {
    const raw = drafts[variant.id] ?? String(variant.stock_quantity);
    const nextStock = Number(raw);
    if (!Number.isFinite(nextStock) || !Number.isInteger(nextStock) || nextStock < 0) {
      setMessage({ type: 'error', text: 'Stock must be a non-negative whole number.' });
      return;
    }

    setSavingId(variant.id);
    setMessage(null);
    try {
      const updated = await adminFetch<AdminVariant>(
        `/admin/variants/${variant.id}`,
        {
          method: 'PATCH',
          body: JSON.stringify({ stock_quantity: nextStock }),
        }
      );
      onProductChange({
        ...product,
        variants: variants.map((v) => (v.id === variant.id ? updated : v)),
      });
      setDrafts((prev) => ({ ...prev, [variant.id]: String(updated.stock_quantity) }));
      setMessage({
        type: 'success',
        text: `Updated ${variant.size} / ${variant.color} stock to ${updated.stock_quantity}.`,
      });
    } catch (err: any) {
      setMessage({ type: 'error', text: err?.message || 'Failed to update stock.' });
    } finally {
      setSavingId(null);
    }
  };

  const addVariant = async (e: React.FormEvent) => {
    e.preventDefault();
    const stock = Number(newStock);
    if (!Number.isFinite(stock) || !Number.isInteger(stock) || stock < 0) {
      setMessage({ type: 'error', text: 'Stock must be a non-negative whole number.' });
      return;
    }
    if (!newColor.trim()) {
      setMessage({ type: 'error', text: 'Color is required.' });
      return;
    }

    setAddingVariant(true);
    setMessage(null);
    try {
      const created = await adminFetch<AdminVariant>(
        `/admin/products/${product.id}/variants`,
        {
          method: 'POST',
          body: JSON.stringify({
            size: newSize,
            color: newColor.trim(),
            sku: newSku.trim() || undefined,
            stock_quantity: stock,
          }),
        }
      );
      onProductChange({ ...product, variants: [...variants, created] });
      setDrafts((prev) => ({ ...prev, [created.id]: String(created.stock_quantity) }));
      setShowAddVariant(false);
      setNewSku('');
      setNewStock('10');
      setMessage({
        type: 'success',
        text: `Added variant ${created.size} / ${created.color}.`,
      });
    } catch (err: any) {
      setMessage({ type: 'error', text: err?.message || 'Failed to add variant.' });
    } finally {
      setAddingVariant(false);
    }
  };

  return (
    <div className="rounded-2xl border border-stone-200 bg-white">
      <div className="flex flex-wrap items-start gap-4 border-b border-stone-100 p-4 sm:p-5">
        <img
          src={image}
          alt={product.name}
          className="h-16 w-16 shrink-0 rounded-xl border border-stone-200 object-cover"
        />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-base font-black text-brand-black">{product.name}</h3>
            <span
              className={`rounded-full px-2 py-0.5 text-[10px] font-extrabold ${
                product.is_active
                  ? 'bg-emerald-100 text-emerald-800'
                  : 'bg-stone-100 text-stone-600'
              }`}
            >
              {product.is_active ? 'ACTIVE' : 'INACTIVE'}
            </span>
            {lowStockCount > 0 && (
              <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-extrabold text-amber-800">
                {lowStockCount} low stock
              </span>
            )}
          </div>
          <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-stone-500">
            <span className="font-bold text-stone-700">{formatUsd(product.base_price)}</span>
            <span>{product.category}</span>
            <span>Department: {product.department}</span>
            {product.audience && <span>Audience: {product.audience}</span>}
            <span>
              {variants.length} variant{variants.length === 1 ? '' : 's'}
            </span>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setShowAddVariant((prev) => !prev)}
          className="inline-flex items-center gap-1 rounded-xl border border-stone-300 px-3 py-1.5 text-xs font-bold text-stone-700 transition hover:bg-stone-50"
        >
          <Plus className="h-3.5 w-3.5" />
          Add Variant
        </button>
      </div>

      {message && (
        <div
          className={`mx-4 mt-4 rounded-xl px-3 py-2 text-xs font-semibold sm:mx-5 ${
            message.type === 'success'
              ? 'bg-emerald-50 text-emerald-800'
              : 'bg-red-50 text-red-700'
          }`}
        >
          {message.text}
        </div>
      )}

      {showAddVariant && (
        <form
          onSubmit={addVariant}
          className="mx-4 mt-4 grid grid-cols-1 gap-3 rounded-xl border border-stone-200 bg-stone-50 p-4 sm:mx-5 sm:grid-cols-5"
        >
          <div>
            <label className="block text-[11px] font-bold text-stone-600">Size</label>
            <select
              value={newSize}
              onChange={(e) => setNewSize(e.target.value)}
              className="mt-1 w-full rounded-lg border border-stone-300 bg-white px-2.5 py-2 text-xs"
            >
              {SIZES.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-[11px] font-bold text-stone-600">Color</label>
            <input
              type="text"
              required
              value={newColor}
              onChange={(e) => setNewColor(e.target.value)}
              className="mt-1 w-full rounded-lg border border-stone-300 bg-white px-2.5 py-2 text-xs"
            />
          </div>
          <div>
            <label className="block text-[11px] font-bold text-stone-600">SKU (optional)</label>
            <input
              type="text"
              value={newSku}
              onChange={(e) => setNewSku(e.target.value)}
              placeholder="Auto-generated"
              className="mt-1 w-full rounded-lg border border-stone-300 bg-white px-2.5 py-2 text-xs"
            />
          </div>
          <div>
            <label className="block text-[11px] font-bold text-stone-600">Stock</label>
            <input
              type="number"
              min="0"
              step="1"
              required
              value={newStock}
              onChange={(e) => setNewStock(e.target.value)}
              className="mt-1 w-full rounded-lg border border-stone-300 bg-white px-2.5 py-2 text-xs"
            />
          </div>
          <div className="flex items-end">
            <button
              type="submit"
              disabled={addingVariant}
              className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-brand-black px-3 py-2 text-xs font-extrabold text-brand-volt transition hover:bg-brand-slate disabled:opacity-50"
            >
              {addingVariant ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Plus className="h-3.5 w-3.5" />
              )}
              Save Variant
            </button>
          </div>
        </form>
      )}

      {variants.length === 0 ? (
        <div className="p-5 text-xs text-stone-500">No variants yet. Add one to start selling.</div>
      ) : (
        <div className="overflow-x-auto">
          <table className="min-w-full text-left text-xs">
            <thead className="bg-stone-50 text-[10px] font-extrabold uppercase tracking-wider text-stone-500">
              <tr>
                <th className="px-5 py-2.5">Variant</th>
                <th className="px-3 py-2.5">SKU</th>
                <th className="px-3 py-2.5">Stock</th>
                <th className="px-3 py-2.5">Inventory</th>
                <th className="px-5 py-2.5 text-right">Inline Edit</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100">
              {variants.map((variant) => {
                const draft = drafts[variant.id] ?? String(variant.stock_quantity);
                const dirty = draft !== String(variant.stock_quantity);
                const saving = savingId === variant.id;
                return (
                  <tr key={variant.id}>
                    <td className="whitespace-nowrap px-5 py-3">
                      <div className="flex items-center gap-2">
                        <span
                          className="h-3.5 w-3.5 rounded-full border border-stone-200"
                          style={{ backgroundColor: variant.color_hex || '#0F1115' }}
                        />
                        <span className="font-bold text-stone-800">
                          {variant.size} · {variant.color}
                        </span>
                      </div>
                    </td>
                    <td className="whitespace-nowrap px-3 py-3 font-mono text-[11px] text-stone-500">
                      {variant.sku}
                    </td>
                    <td className="whitespace-nowrap px-3 py-3">
                      <input
                        type="number"
                        min="0"
                        step="1"
                        value={draft}
                        onChange={(e) =>
                          setDrafts((prev) => ({ ...prev, [variant.id]: e.target.value }))
                        }
                        className="w-20 rounded-lg border border-stone-300 px-2 py-1.5 text-xs font-bold focus:border-brand-black focus:outline-none"
                        aria-label={`Stock for ${variant.size} ${variant.color}`}
                      />
                    </td>
                    <td className="whitespace-nowrap px-3 py-3">
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-extrabold ${
                          variant.stock_quantity === 0
                            ? 'bg-red-100 text-red-700'
                            : variant.stock_quantity <= 3
                              ? 'bg-amber-100 text-amber-800'
                              : 'bg-emerald-100 text-emerald-800'
                        }`}
                      >
                        {variant.stock_quantity === 0
                          ? 'Out of stock'
                          : variant.stock_quantity <= 3
                            ? 'Low stock'
                            : 'In stock'}
                      </span>
                    </td>
                    <td className="whitespace-nowrap px-5 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => void saveStock(variant)}
                        disabled={!dirty || saving}
                        className="inline-flex items-center gap-1 rounded-lg bg-brand-black px-2.5 py-1.5 text-[11px] font-bold text-brand-volt transition hover:bg-brand-slate disabled:cursor-not-allowed disabled:opacity-40"
                      >
                        {saving ? (
                          <Loader2 className="h-3 w-3 animate-spin" />
                        ) : (
                          <Save className="h-3 w-3" />
                        )}
                        Save
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};

export const CatalogSection: React.FC = () => {
  const [products, setProducts] = useState<AdminProduct[]>([]);
  const [loading, setLoading] = useState(true);
  const [listError, setListError] = useState<string | null>(null);

  const [name, setName] = useState('');
  const [department, setDepartment] = useState<'APPAREL' | 'ACCESSORIES'>('APPAREL');
  const [category, setCategory] = useState(CATEGORIES[0]);
  const [audience, setAudience] = useState('Unisex');
  const [basePrice, setBasePrice] = useState('34.00');
  const [description, setDescription] = useState('');
  const [descriptionKm, setDescriptionKm] = useState('');
  const [imageUrl, setImageUrl] = useState('');
  const [uploadingImage, setUploadingImage] = useState(false);
  const [variants, setVariants] = useState<DraftVariant[]>(DEFAULT_VARIANTS.map((v) => ({ ...v })));
  const [saving, setSaving] = useState(false);
  const [formMessage, setFormMessage] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  const loadProducts = useCallback(async (showLoader = true) => {
    if (showLoader) setLoading(true);
    setListError(null);
    try {
      const data = await adminFetch<AdminProduct[]>('/admin/products');
      setProducts(data || []);
    } catch (err: any) {
      setListError(err?.message || 'Failed to load products.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadProducts();
  }, [loadProducts]);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const inputEl = e.currentTarget;
    const file = inputEl.files?.[0];
    if (!file) return;

    setUploadingImage(true);
    setFormMessage(null);
    try {
      if (!file.type.startsWith('image/')) {
        throw new Error('Please choose an image file (JPG, PNG, WebP, etc.).');
      }
      if (file.size > 25 * 1024 * 1024) {
        throw new Error('Image is larger than 25MB. Please choose a smaller file.');
      }

      const base64Data = await compressImageToDataUrl(file);
      const cleanFileName = file.name.replace(/\.[^.]+$/, '.jpg');
      const data = await adminFetch<{ path: string; publicUrl: string }>('/admin/upload', {
        method: 'POST',
        body: JSON.stringify({
          fileName: cleanFileName,
          contentType: 'image/jpeg',
          base64Data,
        }),
      });
      setImageUrl(data.publicUrl);
      setFormMessage({ type: 'success', text: 'Image uploaded to Supabase Storage.' });
    } catch (err: any) {
      setFormMessage({ type: 'error', text: err?.message || 'Image upload failed.' });
    } finally {
      setUploadingImage(false);
      inputEl.value = '';
    }
  };

  const updateVariant = (index: number, field: keyof DraftVariant, value: string) => {
    setVariants((prev) =>
      prev.map((item, i) => (i === index ? { ...item, [field]: value } : item))
    );
  };

  const addVariantRow = () => {
    setVariants((prev) => [...prev, { size: 'M', color: 'Black', sku: '', stock_quantity: '10' }]);
  };

  const removeVariantRow = (index: number) => {
    setVariants((prev) => (prev.length > 1 ? prev.filter((_, i) => i !== index) : prev));
  };

  const resetForm = () => {
    setName('');
    setDescription('');
    setDescriptionKm('');
    setImageUrl('');
    setBasePrice('34.00');
    setVariants(DEFAULT_VARIANTS.map((v) => ({ ...v })));
  };

  const handleCreateProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormMessage(null);

    const price = Number(basePrice);
    if (!Number.isFinite(price) || price < 0) {
      setFormMessage({ type: 'error', text: 'Base price must be a valid non-negative number.' });
      return;
    }
    for (const variant of variants) {
      const stock = Number(variant.stock_quantity);
      if (!variant.color.trim()) {
        setFormMessage({ type: 'error', text: 'Every variant needs a color.' });
        return;
      }
      if (!Number.isFinite(stock) || !Number.isInteger(stock) || stock < 0) {
        setFormMessage({
          type: 'error',
          text: 'Variant stock must be a non-negative whole number.',
        });
        return;
      }
    }

    setSaving(true);
    try {
      const created = await adminFetch<AdminProduct>('/admin/products', {
        method: 'POST',
        body: JSON.stringify({
          name: name.trim(),
          category,
          department,
          audience,
          description: description.trim(),
          description_km: descriptionKm.trim(),
          base_price: price,
          image_url: imageUrl || null,
          is_active: true,
          variants: variants.map((v) => ({
            size: v.size,
            color: v.color.trim(),
            sku: v.sku.trim() || undefined,
            stock_quantity: Number(v.stock_quantity),
          })),
        }),
      });
      setProducts((prev) => [created, ...prev]);
      setFormMessage({
        type: 'success',
        text: `Created "${created.name}" with ${created.variants?.length || 0} variants.`,
      });
      resetForm();
    } catch (err: any) {
      setFormMessage({ type: 'error', text: err?.message || 'Failed to create product.' });
    } finally {
      setSaving(false);
    }
  };

  const handleProductChange = (updated: AdminProduct) => {
    setProducts((prev) => prev.map((p) => (p.id === updated.id ? updated : p)));
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-black tracking-tight text-brand-black sm:text-3xl">
          Catalog &amp; Stock
        </h1>
        <p className="mt-1 text-sm text-stone-600">
          Create products, upload compressed images, and manage variant inventory.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-5">
        <form
          onSubmit={handleCreateProduct}
          className="space-y-5 rounded-2xl border border-stone-200 bg-white p-5 sm:p-6 xl:col-span-2"
        >
          <div>
            <h2 className="text-base font-black text-brand-black">Create Product</h2>
            <p className="mt-0.5 text-xs text-stone-500">
              Images are compressed in the browser before upload.
            </p>
          </div>

          {formMessage && (
            <div
              className={`rounded-xl px-3 py-2.5 text-xs font-semibold ${
                formMessage.type === 'success'
                  ? 'bg-emerald-50 text-emerald-800'
                  : 'bg-red-50 text-red-700'
              }`}
            >
              {formMessage.text}
            </div>
          )}

          <div>
            <label className="block text-xs font-bold text-stone-700" htmlFor="product-name">
              Product Name
            </label>
            <input
              id="product-name"
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Mekong Aero Singlet"
              className="mt-1 w-full rounded-xl border border-stone-300 px-3.5 py-2 text-sm focus:border-brand-black focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-bold text-stone-700" htmlFor="product-department">
                Department
              </label>
              <select
                id="product-department"
                value={department}
                onChange={(e) => setDepartment(e.target.value as 'APPAREL' | 'ACCESSORIES')}
                className="mt-1 w-full rounded-xl border border-stone-300 px-3.5 py-2 text-sm"
              >
                <option value="APPAREL">Apparel</option>
                <option value="ACCESSORIES">Accessories</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-bold text-stone-700" htmlFor="product-audience">
                Audience
              </label>
              <select
                id="product-audience"
                value={audience}
                onChange={(e) => setAudience(e.target.value)}
                className="mt-1 w-full rounded-xl border border-stone-300 px-3.5 py-2 text-sm"
              >
                {AUDIENCES.map((a) => (
                  <option key={a} value={a}>
                    {a}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-bold text-stone-700" htmlFor="product-category">
                Category
              </label>
              <select
                id="product-category"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="mt-1 w-full rounded-xl border border-stone-300 px-3.5 py-2 text-sm"
              >
                {CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-bold text-stone-700" htmlFor="product-price">
                Base Price (USD)
              </label>
              <input
                id="product-price"
                type="number"
                step="0.01"
                min="0"
                required
                value={basePrice}
                onChange={(e) => setBasePrice(e.target.value)}
                className="mt-1 w-full rounded-xl border border-stone-300 px-3.5 py-2 text-sm focus:border-brand-black focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-stone-700" htmlFor="product-image">
              Product Image (Supabase Storage: product-images)
            </label>
            <div className="mt-1 rounded-xl border border-dashed border-stone-300 p-3">
              {imageUrl ? (
                <div className="flex items-center gap-3">
                  <img
                    src={imageUrl}
                    alt="Uploaded product preview"
                    className="h-16 w-16 rounded-lg border border-stone-200 object-cover"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-[11px] font-semibold text-emerald-700">
                      Uploaded successfully
                    </div>
                    <div className="truncate text-[10px] text-stone-500">{imageUrl}</div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setImageUrl('')}
                    className="rounded-lg border border-stone-200 p-2 text-stone-500 transition hover:bg-stone-50 hover:text-red-600"
                    aria-label="Remove uploaded image"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              ) : (
                <label className="flex cursor-pointer flex-col items-center justify-center gap-1.5 py-3 text-center">
                  {uploadingImage ? (
                    <Loader2 className="h-5 w-5 animate-spin text-stone-500" />
                  ) : (
                    <Upload className="h-5 w-5 text-stone-400" />
                  )}
                  <span className="text-xs font-bold text-stone-700">
                    {uploadingImage ? 'Compressing & uploading...' : 'Choose an image to upload'}
                  </span>
                  <span className="inline-flex items-center gap-1 text-[10px] text-stone-400">
                    <ImageIcon className="h-3 w-3" /> JPG, PNG, WebP · max 25MB
                  </span>
                  <input
                    id="product-image"
                    type="file"
                    accept="image/*"
                    onChange={handleFileChange}
                    disabled={uploadingImage}
                    className="hidden"
                  />
                </label>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-bold text-stone-700" htmlFor="product-desc-en">
                Description (EN)
              </label>
              <textarea
                id="product-desc-en"
                rows={3}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Featherweight micro-perforated mesh engineered to dump heat."
                className="mt-1 w-full rounded-xl border border-stone-300 px-3.5 py-2 text-sm focus:border-brand-black focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-stone-700" htmlFor="product-desc-km">
                Description (KM)
              </label>
              <textarea
                id="product-desc-km"
                rows={3}
                value={descriptionKm}
                onChange={(e) => setDescriptionKm(e.target.value)}
                placeholder="ការពិពណ៌នាផលិតផលជាភាសាខ្មែរ"
                className="mt-1 w-full rounded-xl border border-stone-300 px-3.5 py-2 text-sm focus:border-brand-black focus:outline-none"
              />
            </div>
          </div>

          <div className="border-t border-stone-200 pt-4">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-extrabold text-brand-black">Initial Variants</h3>
                <p className="text-[11px] text-stone-500">Size, color, optional SKU, and stock</p>
              </div>
              <button
                type="button"
                onClick={addVariantRow}
                className="inline-flex items-center gap-1 rounded-lg border border-stone-300 px-2.5 py-1.5 text-[11px] font-bold text-stone-700 transition hover:bg-stone-50"
              >
                <Plus className="h-3 w-3" /> Add Row
              </button>
            </div>

            <div className="mt-3 space-y-2.5">
              {variants.map((v, idx) => (
                <div
                  key={idx}
                  className="grid grid-cols-12 items-end gap-2 rounded-xl border border-stone-200 bg-stone-50 p-2.5"
                >
                  <div className="col-span-3">
                    <label className="block text-[10px] font-bold text-stone-500">Size</label>
                    <select
                      value={v.size}
                      onChange={(e) => updateVariant(idx, 'size', e.target.value)}
                      className="mt-1 w-full rounded-lg border border-stone-300 bg-white px-2 py-1.5 text-xs"
                    >
                      {SIZES.map((s) => (
                        <option key={s} value={s}>
                          {s}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="col-span-4">
                    <label className="block text-[10px] font-bold text-stone-500">Color</label>
                    <input
                      type="text"
                      value={v.color}
                      onChange={(e) => updateVariant(idx, 'color', e.target.value)}
                      placeholder="Volt Black"
                      className="mt-1 w-full rounded-lg border border-stone-300 bg-white px-2 py-1.5 text-xs"
                    />
                  </div>
                  <div className="col-span-3">
                    <label className="block text-[10px] font-bold text-stone-500">Stock</label>
                    <input
                      type="number"
                      min="0"
                      step="1"
                      value={v.stock_quantity}
                      onChange={(e) => updateVariant(idx, 'stock_quantity', e.target.value)}
                      className="mt-1 w-full rounded-lg border border-stone-300 bg-white px-2 py-1.5 text-xs"
                    />
                  </div>
                  <div className="col-span-2 flex items-end justify-end">
                    <button
                      type="button"
                      onClick={() => removeVariantRow(idx)}
                      disabled={variants.length <= 1}
                      className="rounded-lg border border-stone-200 bg-white p-1.5 text-stone-500 transition hover:text-red-600 disabled:opacity-30"
                      aria-label="Remove variant row"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <button
            type="submit"
            disabled={saving || uploadingImage}
            className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-brand-black py-3 text-sm font-extrabold text-brand-volt transition hover:bg-brand-slate disabled:opacity-50"
          >
            {saving && <Loader2 className="h-4 w-4 animate-spin" />}
            {saving ? 'Creating Product...' : 'Create Product & Variants'}
          </button>
        </form>

        <div className="space-y-4 xl:col-span-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-black text-brand-black">Live Product List</h2>
              <p className="text-xs text-stone-500">
                {products.length} product{products.length === 1 ? '' : 's'} · inline stock editing
              </p>
            </div>
            <button
              type="button"
              onClick={() => void loadProducts()}
              disabled={loading}
              className="inline-flex items-center gap-1.5 rounded-xl border border-stone-300 bg-white px-3 py-1.5 text-xs font-bold text-stone-700 transition hover:bg-stone-50 disabled:opacity-50"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
              Refresh
            </button>
          </div>

          <SectionState
            loading={loading}
            error={listError}
            onRetry={() => void loadProducts()}
            empty={!loading && !listError && products.length === 0}
            emptyTitle="No products yet"
            emptyBody="Create your first product using the form to see it appear in the live catalog."
          >
            <div className="space-y-4">
              {products.map((product) => (
                <AdminProductCard
                  key={product.id}
                  product={product}
                  onProductChange={handleProductChange}
                />
              ))}
            </div>
          </SectionState>
        </div>
      </div>
    </div>
  );
};
