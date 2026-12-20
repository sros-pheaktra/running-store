import React, { useCallback, useEffect, useState } from 'react';
import {
  Image as ImageIcon,
  Loader2,
  Pencil,
  Plus,
  RefreshCw,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { adminFetch } from './adminApi';
import { AdminProduct } from './types';
import { SectionState, formatUsd } from './AdminBadges';
import { useToast } from './Toast';
import { CreateProductForm } from './CreateProductForm';
import { compressImageToDataUrl } from '../../lib/imageUpload';
import {
  DEPARTMENT_PRODUCT_NATURES,
  getProductNaturesForDepartment,
} from '../../lib/productTaxonomy';

const SIZES = ['XS', 'S', 'M', 'L', 'XL', 'S/M', 'L/XL', 'OS'];
const AUDIENCES = ['Unisex', 'Men', 'Women', 'Accessories'];
const DEPARTMENT_OPTIONS: Array<{ value: AdminProduct['department']; label: string }> = [
  { value: 'APPAREL', label: 'Apparel' },
  { value: 'FOOTWEAR', label: 'Footwear' },
  { value: 'ACCESSORIES', label: 'Accessories' },
  { value: 'SUPPORT', label: 'Support' },
];

function departmentLabel(value: string): string {
  return (
    DEPARTMENT_OPTIONS.find((option) => option.value === String(value).toUpperCase())?.label ||
    value
  );
}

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

export const CatalogSection: React.FC = () => {
  const [products, setProducts] = useState<AdminProduct[]>([]);
  const [loading, setLoading] = useState(true);
  const [listError, setListError] = useState<string | null>(null);

  const [name, setName] = useState('');
  const [department, setDepartment] = useState<AdminProduct['department']>('APPAREL');
  const [category, setCategory] = useState<string>(
    DEPARTMENT_PRODUCT_NATURES.APPAREL[0]
  );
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
  const [isProductModalOpen, setIsProductModalOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<AdminProduct | null>(null);
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [isActive, setIsActive] = useState(true);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const { showToast } = useToast();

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
      setFormMessage(null);
      showToast('Image uploaded.');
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
    setDepartment('APPAREL');
    setCategory(DEPARTMENT_PRODUCT_NATURES.APPAREL[0]);
    setAudience('Unisex');
    setDescription('');
    setDescriptionKm('');
    setImageUrl('');
    setBasePrice('34.00');
    setIsActive(true);
    setVariants(DEFAULT_VARIANTS.map((v) => ({ ...v })));
  };

  const openCreateForm = () => {
    resetForm();
    setEditingProduct(null);
    setFormMessage(null);
    setShowCreateForm(true);
  };

  const openEditModal = (product: AdminProduct) => {
    resetForm();
    const productVariants = product.variants || [];
    setEditingProduct(product);
    setName(product.name);
    setDepartment(product.department);
    setCategory(product.category);
    setAudience(product.audience || 'Unisex');
    setBasePrice(String(product.base_price ?? '0'));
    setDescription(product.description || '');
    setDescriptionKm(product.description_km || '');
    setImageUrl(productVariants.find((v) => v.image_url)?.image_url || '');
    setIsActive(Boolean(product.is_active));
    setFormMessage(null);
    setIsProductModalOpen(true);
  };

  const closeProductModal = () => {
    if (saving) return;
    setIsProductModalOpen(false);
    setEditingProduct(null);
    setFormMessage(null);
  };

  useEffect(() => {
    if (!isProductModalOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !saving) {
        setIsProductModalOpen(false);
        setEditingProduct(null);
        setFormMessage(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isProductModalOpen, saving]);

  const handleSubmitProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormMessage(null);

    if (!name.trim()) {
      setFormMessage({ type: 'error', text: 'Product name is required.' });
      return;
    }

    const price = Number(basePrice);
    if (!Number.isFinite(price) || price < 0) {
      setFormMessage({ type: 'error', text: 'Base price must be a valid non-negative number.' });
      return;
    }

    if (!editingProduct) {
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
    }

    setSaving(true);
    try {
      const payload = {
        name: name.trim(),
        category,
        department,
        audience,
        description: description.trim(),
        description_km: descriptionKm.trim(),
        base_price: price,
        image_url: imageUrl || null,
        is_active: isActive,
      };

      if (editingProduct) {
        const updated = await adminFetch<AdminProduct>(
          `/admin/products/${editingProduct.id}`,
          {
            method: 'PATCH',
            body: JSON.stringify(payload),
          }
        );
        setProducts((prev) => prev.map((p) => (p.id === updated.id ? updated : p)));
        showToast(`Updated "${updated.name}".`);
      } else {
        const created = await adminFetch<AdminProduct>('/admin/products', {
          method: 'POST',
          body: JSON.stringify({
            ...payload,
            variants: variants.map((v) => ({
              size: v.size,
              color: v.color.trim(),
              sku: v.sku.trim() || undefined,
              stock_quantity: Number(v.stock_quantity),
            })),
          }),
        });
        setProducts((prev) => [created, ...prev]);
        showToast(`Created "${created.name}" with ${created.variants?.length || 0} variants.`);
      }

      resetForm();
      setEditingProduct(null);
      setFormMessage(null);
      setIsProductModalOpen(false);
    } catch (err: any) {
      setFormMessage({
        type: 'error',
        text:
          err?.message ||
          (editingProduct ? 'Failed to update product.' : 'Failed to create product.'),
      });
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteProduct = async (product: AdminProduct) => {
    const confirmed = window.confirm(
      `Delete "${product.name}"? This permanently removes the product and its variants.`
    );
    if (!confirmed) return;

    setDeletingId(product.id);
    try {
      await adminFetch<{ id: string }>(`/admin/products/${product.id}`, {
        method: 'DELETE',
      });
      setProducts((prev) => prev.filter((p) => p.id !== product.id));
      if (editingProduct?.id === product.id) {
        setIsProductModalOpen(false);
        setEditingProduct(null);
      }
      showToast(`Deleted "${product.name}".`);
    } catch (err: any) {
      showToast(err?.message || 'Failed to delete product.', 'error');
    } finally {
      setDeletingId(null);
    }
  };

  if (showCreateForm) {
    return (
      <CreateProductForm
        onCancel={() => setShowCreateForm(false)}
        onCreated={(created) => {
          setProducts((prev) => [
            created,
            ...prev.filter((product) => product.id !== created.id),
          ]);
          setShowCreateForm(false);
        }}
      />
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-black tracking-tight text-brand-black sm:text-3xl">
          Product
        </h1>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void loadProducts()}
            disabled={loading}
            className="inline-flex items-center gap-1.5 rounded-xl border border-stone-300 bg-white px-3.5 py-2 text-xs font-bold text-stone-700 transition hover:bg-stone-50 disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
          <button
            type="button"
            onClick={openCreateForm}
            className="inline-flex items-center gap-1.5 rounded-xl bg-brand-black px-4 py-2 text-xs font-extrabold text-brand-volt shadow-sm transition hover:bg-brand-slate"
          >
            <Plus className="h-4 w-4" />
            Create Product
          </button>
        </div>
      </div>

      <div className="space-y-4">
        <div className="flex items-baseline gap-2">
          <h2 className="text-base font-black text-brand-black">Products</h2>
          <span className="text-xs font-semibold text-stone-500">
            {products.length} product{products.length === 1 ? '' : 's'}
          </span>
        </div>

        <SectionState
          loading={loading}
          error={listError}
          onRetry={() => void loadProducts()}
          empty={!loading && !listError && products.length === 0}
          emptyTitle="No products yet"
        >
          <div className="overflow-x-auto rounded-2xl border border-stone-200 bg-white">
            <table className="min-w-full text-left text-xs">
              <thead className="bg-stone-50 text-[11px] font-extrabold uppercase tracking-wider text-stone-500">
                <tr>
                  <th className="px-4 py-3 sm:px-5">Product</th>
                  <th className="px-4 py-3">Department</th>
                  <th className="px-4 py-3">Category</th>
                  <th className="px-4 py-3">Audience</th>
                  <th className="px-4 py-3">Price</th>
                  <th className="px-4 py-3">Variants</th>
                  <th className="px-4 py-3">Stock</th>
                  <th className="px-4 py-3 text-right sm:px-5">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100">
                {products.map((product) => {
                  const variants = product.variants || [];
                  const image =
                    product.image_url ||
                    variants.find((v) => v.image_url)?.image_url ||
                    `https://placehold.co/120x120/0F1115/A3E635?text=${encodeURIComponent(
                      product.name.slice(0, 2)
                    )}`;
                  const totalStock = variants.reduce(
                    (sum, v) => sum + Number(v.stock_quantity || 0),
                    0
                  );
                  const lowStockCount = variants.filter((v) => v.stock_quantity <= 3).length;

                  return (
                    <tr key={product.id} className="hover:bg-stone-50/70">
                      <td className="px-4 py-3 sm:px-5">
                        <div className="flex items-center gap-3">
                          <img
                            src={image}
                            alt={product.name}
                            className="h-11 w-11 shrink-0 rounded-lg border border-stone-200 object-cover"
                          />
                          <div className="min-w-0">
                            <div className="whitespace-nowrap font-black text-brand-black">
                              {product.name}
                            </div>
                            <div className="mt-1 flex flex-wrap items-center gap-1.5">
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
                          </div>
                        </div>
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-stone-600">
                        {departmentLabel(product.department)}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-stone-600">
                        {product.category}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-stone-600">
                        {product.audience || '—'}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 font-bold text-stone-800">
                        {formatUsd(product.base_price)}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-stone-600">
                        {variants.length}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 font-semibold text-stone-700">
                        {totalStock} units
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-right sm:px-5">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => openEditModal(product)}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-stone-300 bg-white px-2.5 py-1.5 text-[11px] font-bold text-stone-700 transition hover:border-brand-black hover:text-brand-black"
                          >
                            <Pencil className="h-3 w-3" />
                            Edit
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleDeleteProduct(product)}
                            disabled={deletingId === product.id}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 bg-white px-2.5 py-1.5 text-[11px] font-bold text-red-600 transition hover:border-red-400 hover:bg-red-50 disabled:opacity-50"
                          >
                            {deletingId === product.id ? (
                              <Loader2 className="h-3 w-3 animate-spin" />
                            ) : (
                              <Trash2 className="h-3 w-3" />
                            )}
                            Delete
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </SectionState>
      </div>

      {isProductModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-brand-black/50 p-4 backdrop-blur-sm"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) closeProductModal();
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="product-modal-title"
            className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl"
          >
            <div className="flex items-center justify-between gap-3 border-b border-stone-200 px-5 py-4 sm:px-6">
              <h2
                id="product-modal-title"
                className="text-base font-black text-brand-black"
              >
                {editingProduct ? 'Edit Product' : 'Create Product'}
              </h2>
              <button
                type="button"
                onClick={closeProductModal}
                disabled={saving}
                aria-label="Close product dialog"
                className="rounded-lg border border-stone-200 bg-white p-1.5 text-stone-500 transition hover:border-stone-400 hover:text-brand-black disabled:opacity-50"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form
              onSubmit={handleSubmitProduct}
              className="space-y-5 overflow-y-auto p-5 sm:p-6"
            >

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
                onChange={(e) => {
                  const nextDepartment = e.target.value as AdminProduct['department'];
                  setDepartment(nextDepartment);
                  const options = getProductNaturesForDepartment(nextDepartment);
                  if (!options.includes(category)) {
                    setCategory(options[0]);
                  }
                }}
                className="mt-1 w-full rounded-xl border border-stone-300 px-3.5 py-2 text-sm"
              >
                {DEPARTMENT_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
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
                {Array.from(
                  new Set([category, ...getProductNaturesForDepartment(department)])
                ).map((c) => (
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
              Product Image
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

          <label className="flex items-center gap-2 text-xs font-bold text-stone-700">
            <input
              type="checkbox"
              checked={isActive}
              onChange={(e) => setIsActive(e.target.checked)}
              className="h-4 w-4 rounded border-stone-300 accent-brand-black"
            />
            Active (visible in storefront)
          </label>

          {!editingProduct && (
            <div className="border-t border-stone-200 pt-4">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-extrabold text-brand-black">Initial Variants</h3>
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
          )}

          <div className="flex flex-col-reverse gap-2 border-t border-stone-100 pt-4 sm:flex-row sm:justify-end">
            <button
              type="button"
              onClick={closeProductModal}
              disabled={saving}
              className="rounded-xl border border-stone-300 bg-white px-4 py-2.5 text-xs font-bold text-stone-700 transition hover:bg-stone-50 disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving || uploadingImage}
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-brand-black px-5 py-2.5 text-sm font-extrabold text-brand-volt transition hover:bg-brand-slate disabled:opacity-50 sm:min-w-[200px]"
            >
              {saving && <Loader2 className="h-4 w-4 animate-spin" />}
              {editingProduct
                ? saving
                  ? 'Saving...'
                  : 'Save Changes'
                : saving
                  ? 'Creating Product...'
                  : 'Create Product & Variants'}
            </button>
          </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
