import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Loader2, Minus, Plus, Search, X } from 'lucide-react';
import { adminFetch } from './adminApi';
import { AdminProduct, AdminVariant } from './types';
import { SectionState } from './AdminBadges';
import { useAdminRealtime } from './useAdminRealtime';
import { useToast } from './Toast';

const SIZES = ['XS', 'S', 'M', 'L', 'XL', 'S/M', 'L/XL', 'OS'];

type StockFilter = 'all' | 'in' | 'low' | 'out';

function statusMeta(stock: number): { label: string; dot: string; text: string } {
  if (stock === 0) return { label: 'Out', dot: 'bg-red-500', text: 'text-red-600' };
  if (stock <= 3) return { label: 'Low', dot: 'bg-amber-500', text: 'text-amber-700' };
  return { label: 'In stock', dot: 'bg-emerald-500', text: 'text-stone-600' };
}

const ProductStockCard: React.FC<{
  product: AdminProduct;
  canManageVariants: boolean;
  onVariantUpdate: (productId: string, updated: AdminVariant) => void;
  onVariantAdd: (productId: string, created: AdminVariant) => void;
}> = ({ product, canManageVariants, onVariantUpdate, onVariantAdd }) => {
  const { showToast } = useToast();

  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [savingId, setSavingId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [showAddVariant, setShowAddVariant] = useState(false);
  const [newSize, setNewSize] = useState('M');
  const [newColor, setNewColor] = useState('');
  const [newSku, setNewSku] = useState('');
  const [newStock, setNewStock] = useState('10');
  const [addingVariant, setAddingVariant] = useState(false);

  const variants = product.variants || [];

  const setDraftValue = (variantId: string, value: string) => {
    setDrafts((prev) => ({ ...prev, [variantId]: value }));
  };

  const adjustDraft = (variant: AdminVariant, delta: number) => {
    const current = Number(drafts[variant.id] ?? variant.stock_quantity);
    const next = Math.max(0, (Number.isFinite(current) ? current : variant.stock_quantity) + delta);
    setDraftValue(variant.id, String(next));
  };

  const saveStock = async (variant: AdminVariant) => {
    const raw = drafts[variant.id] ?? String(variant.stock_quantity);
    const nextStock = Number(raw);
    if (!Number.isFinite(nextStock) || !Number.isInteger(nextStock) || nextStock < 0) {
      setErrorMsg('Stock must be a non-negative whole number.');
      return;
    }

    setSavingId(variant.id);
    setErrorMsg(null);
    try {
      const updated = await adminFetch<AdminVariant>(`/admin/variants/${variant.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ stock_quantity: nextStock }),
      });
      onVariantUpdate(product.id, updated);
      setDrafts((prev) => {
        const next = { ...prev };
        delete next[variant.id];
        return next;
      });
      showToast(`Saved ${variant.size} / ${variant.color} (${updated.stock_quantity})`);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Failed to update stock.');
    } finally {
      setSavingId(null);
    }
  };

  const addVariant = async (e: React.FormEvent) => {
    e.preventDefault();
    const stock = Number(newStock);
    if (!Number.isFinite(stock) || !Number.isInteger(stock) || stock < 0) {
      setErrorMsg('Stock must be a non-negative whole number.');
      return;
    }
    if (!newColor.trim()) {
      setErrorMsg('Color is required.');
      return;
    }

    setAddingVariant(true);
    setErrorMsg(null);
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
      onVariantAdd(product.id, created);
      setShowAddVariant(false);
      setNewColor('');
      setNewSku('');
      setNewStock('10');
      showToast(`Added ${created.size} / ${created.color}`);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Failed to add variant.');
    } finally {
      setAddingVariant(false);
    }
  };

  return (
    <section className="overflow-hidden rounded-xl border border-stone-200/80 bg-white">
      <div className="flex items-center justify-between gap-3 px-5 py-3.5">
        <div className="flex min-w-0 items-baseline gap-2.5">
          <h3 className="truncate text-sm font-semibold text-brand-black">{product.name}</h3>
          <span className="shrink-0 text-xs text-stone-400">{variants.length}</span>
        </div>
        {canManageVariants && (
          <button
            type="button"
            onClick={() => setShowAddVariant((prev) => !prev)}
            className="shrink-0 text-xs font-medium text-stone-500 transition hover:text-brand-black"
          >
            {showAddVariant ? 'Cancel' : '+ Variant'}
          </button>
        )}
      </div>

      {errorMsg && (
        <div className="mx-5 mb-3 rounded-lg bg-red-50 px-3 py-2 text-xs text-red-700">
          {errorMsg}
        </div>
      )}

      {canManageVariants && showAddVariant && (
        <form
          onSubmit={addVariant}
          className="grid grid-cols-1 gap-2.5 border-t border-stone-100 bg-stone-50/60 px-5 py-3.5 sm:grid-cols-5"
        >
          <select
            value={newSize}
            onChange={(e) => setNewSize(e.target.value)}
            aria-label="Size"
            className="rounded-lg border border-stone-200 bg-white px-2.5 py-2 text-xs focus:border-brand-black focus:outline-none"
          >
            {SIZES.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
          <input
            type="text"
            required
            value={newColor}
            onChange={(e) => setNewColor(e.target.value)}
            placeholder="Color"
            className="rounded-lg border border-stone-200 bg-white px-2.5 py-2 text-xs focus:border-brand-black focus:outline-none"
          />
          <input
            type="text"
            value={newSku}
            onChange={(e) => setNewSku(e.target.value)}
            placeholder="SKU (optional)"
            className="rounded-lg border border-stone-200 bg-white px-2.5 py-2 text-xs focus:border-brand-black focus:outline-none"
          />
          <input
            type="number"
            min="0"
            step="1"
            required
            value={newStock}
            onChange={(e) => setNewStock(e.target.value)}
            placeholder="Stock"
            className="rounded-lg border border-stone-200 bg-white px-2.5 py-2 text-xs focus:border-brand-black focus:outline-none"
          />
          <button
            type="submit"
            disabled={addingVariant}
            className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-brand-black px-3 py-2 text-xs font-medium text-white transition hover:bg-stone-800 disabled:opacity-50"
          >
            {addingVariant && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
            Add
          </button>
        </form>
      )}

      {variants.length === 0 ? (
        <div className="border-t border-stone-100 px-5 py-4 text-xs text-stone-400">
          No variants yet.
        </div>
      ) : (
        <div className="overflow-x-auto border-t border-stone-100">
          <table className="min-w-full text-left text-xs">
            <tbody className="divide-y divide-stone-100">
              {variants.map((variant) => {
                const draft = drafts[variant.id] ?? String(variant.stock_quantity);
                const dirty = draft !== String(variant.stock_quantity);
                const saving = savingId === variant.id;
                const status = statusMeta(variant.stock_quantity);

                return (
                  <tr
                    key={variant.id}
                    className={`transition-colors ${dirty ? 'bg-amber-50/40' : 'hover:bg-stone-50/50'}`}
                  >
                    <td className="whitespace-nowrap px-5 py-2.5">
                      <div className="flex items-center gap-2.5">
                        <span
                          className="h-3 w-3 shrink-0 rounded-full border border-stone-200"
                          style={{ backgroundColor: variant.color_hex || '#0F1115' }}
                        />
                        <span className="font-medium text-stone-900">
                          {variant.size} · {variant.color}
                        </span>
                      </div>
                    </td>

                    <td className="hidden whitespace-nowrap px-3 py-2.5 font-mono text-[11px] text-stone-400 sm:table-cell">
                      {variant.sku}
                    </td>

                    <td className="whitespace-nowrap px-3 py-2.5">
                      <div className="inline-flex items-center rounded-lg border border-stone-200 bg-white">
                        <button
                          type="button"
                          onClick={() => adjustDraft(variant, -1)}
                          aria-label={`Decrease stock for ${variant.size} ${variant.color}`}
                          className="flex h-7 w-7 items-center justify-center text-stone-400 transition hover:text-brand-black"
                        >
                          <Minus className="h-3 w-3" />
                        </button>
                        <input
                          type="number"
                          min="0"
                          step="1"
                          value={draft}
                          onChange={(e) => setDraftValue(variant.id, e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' && dirty && !saving) {
                              void saveStock(variant);
                            }
                          }}
                          className="h-7 w-12 text-center text-xs font-medium text-brand-black focus:outline-none"
                          aria-label={`Stock for ${variant.size} ${variant.color}`}
                        />
                        <button
                          type="button"
                          onClick={() => adjustDraft(variant, 1)}
                          aria-label={`Increase stock for ${variant.size} ${variant.color}`}
                          className="flex h-7 w-7 items-center justify-center text-stone-400 transition hover:text-brand-black"
                        >
                          <Plus className="h-3 w-3" />
                        </button>
                      </div>
                    </td>

                    <td className="whitespace-nowrap px-3 py-2.5">
                      <span className={`inline-flex items-center gap-1.5 text-[11px] font-medium ${status.text}`}>
                        <span className={`h-1.5 w-1.5 rounded-full ${status.dot}`} />
                        {status.label}
                      </span>
                    </td>

                    <td className="whitespace-nowrap px-5 py-2.5 text-right">
                      {dirty || saving ? (
                        <button
                          type="button"
                          onClick={() => void saveStock(variant)}
                          disabled={saving}
                          className="inline-flex items-center gap-1 rounded-md bg-brand-black px-2.5 py-1 text-[11px] font-medium text-white transition hover:bg-stone-800 disabled:opacity-50"
                        >
                          {saving && <Loader2 className="h-3 w-3 animate-spin" />}
                          Save
                        </button>
                      ) : (
                        <span className="text-[11px] text-stone-300">—</span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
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
      inStock: allVariants.filter((v) => v.stock_quantity > 3).length,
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

  const handleVariantUpdate = useCallback((productId: string, updated: AdminVariant) => {
    setProducts((prev) =>
      prev.map((p) =>
        p.id === productId
          ? {
              ...p,
              variants: (p.variants || []).map((v) => (v.id === updated.id ? updated : v)),
            }
          : p
      )
    );
  }, []);

  const handleVariantAdd = useCallback((productId: string, created: AdminVariant) => {
    setProducts((prev) =>
      prev.map((p) =>
        p.id === productId ? { ...p, variants: [...(p.variants || []), created] } : p
      )
    );
  }, []);

  const filterTabs: Array<{ value: StockFilter; label: string; count: number }> = [
    { value: 'all', label: 'All', count: stats.totalVariants },
    { value: 'in', label: 'In stock', count: stats.inStock },
    { value: 'low', label: 'Low', count: stats.lowStock },
    { value: 'out', label: 'Out', count: stats.outOfStock },
  ];

  return (
    <div className="space-y-6">
      {/* Header + inline summary */}
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h1 className="text-2xl font-bold tracking-tight text-brand-black">Stock</h1>
        <p className="text-xs text-stone-500">
          {stats.totalUnits} units · {stats.totalVariants} variants
        </p>
      </div>

      {/* Minimal search + underline filter tabs */}
      <div className="space-y-4">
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
            className="h-10 w-full rounded-lg border border-stone-200 bg-white pl-9 pr-9 text-sm text-brand-black transition placeholder:text-stone-400 focus:border-brand-black focus:outline-none"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              aria-label="Clear search"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-stone-400 hover:text-brand-black"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          )}
        </div>

        <div className="flex items-center justify-between border-b border-stone-200">
          <div className="flex gap-5">
            {filterTabs.map((tab) => {
              const active = filter === tab.value;
              return (
                <button
                  key={tab.value}
                  type="button"
                  onClick={() => setFilter(tab.value)}
                  className={`-mb-px border-b-2 pb-2.5 text-xs font-medium transition ${
                    active
                      ? 'border-brand-black text-brand-black'
                      : 'border-transparent text-stone-500 hover:text-brand-black'
                  }`}
                >
                  {tab.label}
                  <span className="ml-1.5 text-stone-400">{tab.count}</span>
                </button>
              );
            })}
          </div>
          <span className="pb-2.5 text-xs text-stone-400">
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
        <div className="space-y-3">
          {filteredProducts.map((product) => (
            <ProductStockCard
              key={product.id}
              product={product}
              canManageVariants={canManageVariants}
              onVariantUpdate={handleVariantUpdate}
              onVariantAdd={handleVariantAdd}
            />
          ))}
        </div>
      </SectionState>
    </div>
  );
};