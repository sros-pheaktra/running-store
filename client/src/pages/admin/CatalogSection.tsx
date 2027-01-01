import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Loader2, Pencil, Plus, Search, Trash2, X } from 'lucide-react';
import { adminFetch } from './adminApi';
import { AdminProduct } from './types';
import { SectionState, formatUsd } from './AdminBadges';
import { useAdminRealtime } from './useAdminRealtime';
import { useToast } from './Toast';
import { CreateProductForm } from './CreateProductForm';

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

export const CatalogSection: React.FC<{
  autoCreate?: boolean;
  canEditProducts?: boolean;
  canDeleteProducts?: boolean;
}> = ({
  autoCreate = false,
  canEditProducts = true,
  canDeleteProducts = true,
}) => {
  const [products, setProducts] = useState<AdminProduct[]>([]);
  const [loading, setLoading] = useState(true);
  const [listError, setListError] = useState<string | null>(null);

  const [showCreateForm, setShowCreateForm] = useState(autoCreate);
  const [editingProduct, setEditingProduct] = useState<AdminProduct | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const { showToast } = useToast();

  const loadProducts = useCallback(async (showLoader = true) => {
    if (showLoader) {
      setLoading(true);
      setListError(null);
    }
    try {
      const data = await adminFetch<AdminProduct[]>('/admin/products');
      setProducts(data || []);
      if (showLoader) setListError(null);
    } catch (err: any) {
      if (showLoader) {
        setListError(err?.message || 'Failed to load products.');
      }
    } finally {
      if (showLoader) setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadProducts(true);
  }, [loadProducts]);

  useAdminRealtime({
    channel: 'catalog',
    tables: ['products', 'product_variants'],
    onUpdate: () => loadProducts(false),
  });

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
        setEditingProduct(null);
      }
      showToast(`Deleted "${product.name}".`);
    } catch (err: any) {
      showToast(err?.message || 'Failed to delete product.', 'error');
    } finally {
      setDeletingId(null);
    }
  };

  const filteredProducts = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    if (!query) return products;
    return products.filter((product) =>
      [
        product.name,
        product.name_km,
        product.category,
        product.department,
        product.audience,
        product.description,
        ...(product.variants || []).flatMap((variant) => [
          variant.sku,
          variant.size,
          variant.color,
        ]),
      ].some((value) => String(value ?? '').toLowerCase().includes(query))
    );
  }, [products, searchQuery]);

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

  if (editingProduct) {
    return (
      <CreateProductForm
        key={editingProduct.id}
        initialProduct={editingProduct}
        onCancel={() => setEditingProduct(null)}
        onCreated={(updated) => {
          setProducts((prev) =>
            prev.map((product) => (product.id === updated.id ? updated : product))
          );
          setEditingProduct(null);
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
            onClick={() => setShowCreateForm(true)}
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
            {searchQuery.trim()
              ? `${filteredProducts.length} of ${products.length} products`
              : `${products.length} product${products.length === 1 ? '' : 's'}`}
          </span>
        </div>

        {!loading && !listError && products.length > 0 && (
          <div className="relative max-w-md">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-stone-400"
              aria-hidden="true"
            />
            <input
              type="text"
              value={searchQuery}
              onChange={(event) => setSearchQuery(event.target.value)}
              placeholder="Search products, categories, SKUs..."
              aria-label="Search products"
              enterKeyHint="search"
              className="h-10 w-full rounded-xl border border-stone-200 bg-white pl-9 pr-10 text-sm font-medium text-brand-black shadow-sm transition placeholder:text-stone-400 focus:border-brand-black focus:outline-none focus:ring-2 focus:ring-brand-volt/50"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Clear search"
                className="absolute right-2 top-1/2 inline-flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-full text-stone-400 transition hover:bg-stone-100 hover:text-brand-black"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            )}
          </div>
        )}

        <SectionState
          loading={loading}
          error={listError}
          onRetry={() => void loadProducts()}
          empty={!loading && !listError && filteredProducts.length === 0}
          emptyTitle={
            products.length === 0
              ? 'No products yet'
              : 'No products match your search'
          }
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
                  {(canEditProducts || canDeleteProducts) && (
                    <th className="px-4 py-3 text-right sm:px-5">Actions</th>
                  )}
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100">
                {filteredProducts.map((product) => {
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
                      {(canEditProducts || canDeleteProducts) && (
                        <td className="whitespace-nowrap px-4 py-3 text-right sm:px-5">
                          <div className="inline-flex items-center gap-1.5">
                            {canEditProducts && (
                              <button
                                type="button"
                                onClick={() => setEditingProduct(product)}
                                className="inline-flex items-center gap-1.5 rounded-lg border border-stone-300 bg-white px-2.5 py-1.5 text-[11px] font-bold text-stone-700 transition hover:border-brand-black hover:text-brand-black"
                              >
                                <Pencil className="h-3 w-3" />
                                Edit
                              </button>
                            )}
                            {canDeleteProducts && (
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
                            )}
                          </div>
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </SectionState>
      </div>
    </div>
  );
};
