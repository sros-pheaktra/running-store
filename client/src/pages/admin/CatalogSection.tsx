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
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-baseline justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-brand-black">Products</h1>
          <p className="mt-1 text-xs text-stone-500">
            Catalog items, variants, and live stock counts.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowCreateForm(true)}
          className="inline-flex items-center gap-1.5 rounded-lg bg-brand-black px-3.5 py-2 text-xs font-medium text-white transition hover:bg-stone-800"
        >
          <Plus className="h-3.5 w-3.5" />
          New product
        </button>
      </div>

      {/* Search + count */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        {!loading && !listError && products.length > 0 ? (
          <div className="relative w-full max-w-sm">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-stone-400"
              aria-hidden="true"
            />
            <input
              type="text"
              value={searchQuery}
              onChange={(event) => setSearchQuery(event.target.value)}
              placeholder="Search name, category, SKU..."
              aria-label="Search products"
              enterKeyHint="search"
              className="h-9 w-full rounded-lg border border-stone-200 bg-white pl-8 pr-8 text-xs text-brand-black transition placeholder:text-stone-400 focus:border-brand-black focus:outline-none"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Clear search"
                className="absolute right-2 top-1/2 inline-flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded text-stone-400 transition hover:text-brand-black"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            )}
          </div>
        ) : (
          <div />
        )}

        <span className="text-xs text-stone-400">
          {searchQuery.trim()
            ? `${filteredProducts.length} of ${products.length}`
            : `${products.length} ${products.length === 1 ? 'item' : 'items'}`}
        </span>
      </div>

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
        <div className="overflow-x-auto rounded-xl border border-stone-200/80 bg-white">
          <table className="min-w-full divide-y divide-stone-100 text-left text-xs">
            <thead className="border-b border-stone-100 text-[11px] font-medium text-stone-400">
              <tr>
                <th className="px-4 py-3">Product</th>
                <th className="hidden px-4 py-3 sm:table-cell">Department</th>
                <th className="hidden px-4 py-3 md:table-cell">Category</th>
                <th className="hidden px-4 py-3 lg:table-cell">Audience</th>
                <th className="px-4 py-3">Price</th>
                <th className="hidden px-4 py-3 sm:table-cell">Variants</th>
                <th className="px-4 py-3">Stock</th>
                {(canEditProducts || canDeleteProducts) && (
                  <th className="px-4 py-3 text-right">Actions</th>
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
                  <tr key={product.id} className="transition hover:bg-stone-50/70">
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-3">
                        <img
                          src={image}
                          alt={product.name}
                          className="h-10 w-10 shrink-0 rounded-lg border border-stone-200 object-cover"
                        />
                        <div className="min-w-0">
                          <div className="truncate font-medium text-brand-black">
                            {product.name}
                          </div>
                          <div className="mt-0.5 flex items-center gap-2 text-[11px] text-stone-400">
                            <span className={product.is_active ? 'text-emerald-700' : 'text-stone-400'}>
                              {product.is_active ? 'Active' : 'Draft'}
                            </span>
                            {lowStockCount > 0 && (
                              <span className="text-amber-700">
                                · {lowStockCount} low
                              </span>
                            )}
                          </div>
                        </div>
                      </div>
                    </td>
                    <td className="hidden whitespace-nowrap px-4 py-3 text-stone-500 sm:table-cell">
                      {departmentLabel(product.department)}
                    </td>
                    <td className="hidden whitespace-nowrap px-4 py-3 text-stone-500 md:table-cell">
                      {product.category}
                    </td>
                    <td className="hidden whitespace-nowrap px-4 py-3 text-stone-500 lg:table-cell">
                      {product.audience || '—'}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 font-medium tabular-nums text-brand-black">
                      {formatUsd(product.base_price)}
                    </td>
                    <td className="hidden whitespace-nowrap px-4 py-3 tabular-nums text-stone-500 sm:table-cell">
                      {variants.length}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 tabular-nums text-stone-600">
                      {totalStock}
                    </td>
                    {(canEditProducts || canDeleteProducts) && (
                      <td className="whitespace-nowrap px-4 py-3 text-right">
                        <div className="inline-flex items-center gap-1">
                          {canEditProducts && (
                            <button
                              type="button"
                              onClick={() => setEditingProduct(product)}
                              aria-label={`Edit ${product.name}`}
                              className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-[11px] font-medium text-stone-600 transition hover:bg-stone-100 hover:text-brand-black"
                            >
                              <Pencil className="h-3.5 w-3.5" />
                              Edit
                            </button>
                          )}
                          {canDeleteProducts && (
                            <button
                              type="button"
                              onClick={() => void handleDeleteProduct(product)}
                              disabled={deletingId === product.id}
                              aria-label={`Delete ${product.name}`}
                              className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-[11px] font-medium text-stone-400 transition hover:bg-red-50 hover:text-red-600 disabled:opacity-50"
                            >
                              {deletingId === product.id ? (
                                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                              ) : (
                                <Trash2 className="h-3.5 w-3.5" />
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
  );
};