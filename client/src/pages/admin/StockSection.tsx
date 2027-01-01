import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Loader2, Plus, Save, Search, X } from 'lucide-react';
import { adminFetch } from './adminApi';
import { AdminProduct, AdminVariant } from './types';
import { SectionState } from './AdminBadges';
import { useAdminRealtime } from './useAdminRealtime';
import { useToast } from './Toast';

const SIZES = ['XS', 'S', 'M', 'L', 'XL', 'S/M', 'L/XL', 'OS'];

type StockFilter = 'all' | 'in' | 'low' | 'out';

function variantStatus(stock: number): { label: string; className: string } {
  if (stock === 0) return { label: 'Out of stock', className: 'bg-red-100 text-red-700' };
  if (stock <= 3) return { label: 'Low stock', className: 'bg-amber-100 text-amber-800' };
  return { label: 'In stock', className: 'bg-emerald-100 text-emerald-800' };
}

const ProductStockCard: React.FC<{
  product: AdminProduct;
  canManageVariants: boolean;
  onProductChange: (product: AdminProduct) => void;
}> = ({ product, canManageVariants, onProductChange }) => {
  const { showToast } = useToast();

  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [savingId, setSavingId] = useState<string | null>(null);
  const [message, setMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(
    null
  );

  const [showAddVariant, setShowAddVariant] = useState(false);
  const [newSize, setNewSize] = useState('M');
  const [newColor, setNewColor] = useState('');
  const [newSku, setNewSku] = useState('');
  const [newStock, setNewStock] = useState('10');
  const [addingVariant, setAddingVariant] = useState(false);

  const variants = product.variants || [];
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
      const updated = await adminFetch<AdminVariant>(`/admin/variants/${variant.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ stock_quantity: nextStock }),
      });
      onProductChange({
        ...product,
        variants: variants.map((v) => (v.id === variant.id ? updated : v)),
      });
      setDrafts((prev) => ({ ...prev, [variant.id]: String(updated.stock_quantity) }));
      showToast(
        `Updated ${variant.size} / ${variant.color} stock to ${updated.stock_quantity}.`
      );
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
      setNewColor('');
      setNewSku('');
      setNewStock('10');
      showToast(`Added variant ${created.size} / ${created.color}.`);
    } catch (err: any) {
      setMessage({ type: 'error', text: err?.message || 'Failed to add variant.' });
    } finally {
      setAddingVariant(false);
    }
  };

  return (
    <div className="rounded-2xl border border-stone-200 bg-white">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-stone-100 p-4 sm:p-5">
        <div className="flex min-w-0 items-center gap-2">
          <h3 className="truncate text-sm font-black text-brand-black">{product.name}</h3>
          <span className="shrink-0 rounded-full bg-stone-100 px-2 py-0.5 text-[10px] font-extrabold text-stone-600">
            {variants.length} variant{variants.length === 1 ? '' : 's'}
          </span>
          {lowStockCount > 0 && (
            <span className="shrink-0 rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-extrabold text-amber-800">
              {lowStockCount} low stock
            </span>
          )}
        </div>
        {canManageVariants && (
          <button
            type="button"
            onClick={() => setShowAddVariant((prev) => !prev)}
            className="inline-flex shrink-0 items-center gap-1 rounded-xl border border-stone-300 px-3 py-1.5 text-xs font-bold text-stone-700 transition hover:bg-stone-50"
          >
            <Plus className="h-3.5 w-3.5" />
            Add Variant
          </button>
        )}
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

      {canManageVariants && showAddVariant && (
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
              placeholder="Volt Black"
              className="mt-1 w-full rounded-lg border border-stone-300 bg-white px-2.5 py-2 text-xs"
            />
          </div>
          <div>
            <label className="block text-[11px] font-bold text-stone-600">SKU</label>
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
        <div className="p-5 text-xs text-stone-500">No variants yet.</div>
      ) : (
        <div className="overflow-x-auto">
          <table className="min-w-full text-left text-xs">
            <thead className="bg-stone-50 text-[10px] font-extrabold uppercase tracking-wider text-stone-500">
              <tr>
                <th className="px-5 py-2.5">Variant</th>
                <th className="px-3 py-2.5">SKU</th>
                <th className="px-3 py-2.5">Stock</th>
                <th className="px-3 py-2.5">Status</th>
                <th className="px-5 py-2.5 text-right">Save</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100">
              {variants.map((variant) => {
                const draft = drafts[variant.id] ?? String(variant.stock_quantity);
                const dirty = draft !== String(variant.stock_quantity);
                const saving = savingId === variant.id;
                const status = variantStatus(variant.stock_quantity);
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
                        className={`rounded-full px-2 py-0.5 text-[10px] font-extrabold ${status.className}`}
                      >
                        {status.label}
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

export const StockSection: React.FC<{
  canManageVariants?: boolean;
  initialFilter?: StockFilter;
}> = ({ canManageVariants = true, initialFilter = 'all' }) => {
  const [products, setProducts] = useState<AdminProduct[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<StockFilter>(initialFilter);
  const [searchQuery, setSearchQuery] = useState('');

  const loadProducts = useCallback(async (showLoader = true) => {
    if (showLoader) {
      setLoading(true);
      setError(null);
    }
    try {
      const data = await adminFetch<AdminProduct[]>('/admin/products');
      setProducts(data || []);
      if (showLoader) setError(null);
    } catch (err: any) {
      if (showLoader) {
        setError(err?.message || 'Failed to load stock.');
      }
    } finally {
      if (showLoader) setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadProducts(true);
  }, [loadProducts]);

  useAdminRealtime({
    channel: 'stock',
    tables: ['products', 'product_variants'],
    onUpdate: () => loadProducts(false),
  });

  const stats = useMemo(() => {
    const allVariants = products.flatMap((p) => p.variants || []);
    return {
      totalVariants: allVariants.length,
      lowStock: allVariants.filter((v) => v.stock_quantity > 0 && v.stock_quantity <= 3).length,
      outOfStock: allVariants.filter((v) => v.stock_quantity === 0).length,
      totalUnits: allVariants.reduce((sum, v) => sum + Number(v.stock_quantity || 0), 0),
    };
  }, [products]);

  const filteredProducts = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    const matchesQuery = (...values: Array<string | number | null | undefined>) =>
      values.some((value) => String(value ?? '').toLowerCase().includes(query));

    const matchesFilter = (stock: number) => {
      if (filter === 'in') return stock > 3;
      if (filter === 'low') return stock > 0 && stock <= 3;
      if (filter === 'out') return stock === 0;
      return true;
    };

    return products.flatMap((product) => {
      if (filter === 'all' && !query) return [product];

      const productMatches =
        Boolean(query) &&
        matchesQuery(product.name, product.category, product.department, product.audience);
      const matchingVariants = (product.variants || []).filter((variant) => {
        if (!matchesFilter(variant.stock_quantity)) return false;
        if (!query || productMatches) return true;
        return matchesQuery(variant.sku, variant.size, variant.color);
      });

      if (matchingVariants.length === 0) return [];
      return [{ ...product, variants: matchingVariants }];
    });
  }, [products, filter, searchQuery]);

  const handleProductChange = (updated: AdminProduct) => {
    setProducts((prev) => prev.map((p) => (p.id === updated.id ? updated : p)));
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <h1 className="text-2xl font-black tracking-tight text-brand-black sm:text-3xl">
          Stock
        </h1>
      </div>

      <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
        <div className="rounded-2xl border border-stone-200 bg-white p-4 sm:p-5">
          <div className="text-[11px] font-extrabold uppercase tracking-wider text-stone-400">
            Total Variants
          </div>
          <div className="mt-2 text-2xl font-black text-brand-black">{stats.totalVariants}</div>
        </div>
        <div className="rounded-2xl border border-stone-200 bg-white p-4 sm:p-5">
          <div className="text-[11px] font-extrabold uppercase tracking-wider text-stone-400">
            Total Units
          </div>
          <div className="mt-2 text-2xl font-black text-brand-black">{stats.totalUnits}</div>
        </div>
        <div className="rounded-2xl border border-stone-200 bg-white p-4 sm:p-5">
          <div className="text-[11px] font-extrabold uppercase tracking-wider text-stone-400">
            Low Stock
          </div>
          <div
            className={`mt-2 text-2xl font-black ${
              stats.lowStock > 0 ? 'text-amber-700' : 'text-brand-black'
            }`}
          >
            {stats.lowStock}
          </div>
        </div>
        <div className="rounded-2xl border border-stone-200 bg-white p-4 sm:p-5">
          <div className="text-[11px] font-extrabold uppercase tracking-wider text-stone-400">
            Out of Stock
          </div>
          <div
            className={`mt-2 text-2xl font-black ${
              stats.outOfStock > 0 ? 'text-red-700' : 'text-brand-black'
            }`}
          >
            {stats.outOfStock}
          </div>
        </div>
      </div>

      <div className="space-y-3">
        <div className="relative">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-stone-400"
            aria-hidden="true"
          />
          <input
            type="text"
            value={searchQuery}
            onChange={(event) => setSearchQuery(event.target.value)}
            placeholder="Search products, SKUs, sizes, colors..."
            aria-label="Search stock"
            enterKeyHint="search"
            className="h-11 w-full rounded-xl border border-stone-200 bg-white pl-9 pr-10 text-sm font-medium text-brand-black shadow-sm transition placeholder:text-stone-400 focus:border-brand-black focus:outline-none focus:ring-2 focus:ring-brand-volt/50"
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

        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap gap-1.5">
            {(
              [
                { value: 'all', label: 'All' },
                { value: 'in', label: 'In Stock' },
                { value: 'low', label: 'Low Stock (1–3)' },
                { value: 'out', label: 'Out of Stock' },
              ] as const
            ).map((option) => (
              <button
                key={option.value}
                type="button"
                onClick={() => setFilter(option.value)}
                className={`rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                  filter === option.value
                    ? 'bg-brand-black text-brand-volt'
                    : 'border border-stone-200 bg-white text-stone-600 hover:border-stone-400'
                }`}
              >
                {option.label}
              </button>
            ))}
          </div>
          <span className="text-xs font-semibold text-stone-500">
            {filteredProducts.length} product{filteredProducts.length === 1 ? '' : 's'}
          </span>
        </div>
      </div>

      <SectionState
        loading={loading}
        error={error}
        onRetry={() => void loadProducts()}
        empty={!loading && !error && filteredProducts.length === 0}
        emptyTitle={
          searchQuery.trim()
            ? 'No products match your search'
            : filter === 'all'
              ? 'No products yet'
              : 'No variants match this filter'
        }
      >
        <div className="space-y-4">
          {filteredProducts.map((product) => (
            <ProductStockCard
              key={product.id}
              product={product}
              canManageVariants={canManageVariants}
              onProductChange={handleProductChange}
            />
          ))}
        </div>
      </SectionState>
    </div>
  );
};
