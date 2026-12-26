import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, Minus, Plus, ShieldCheck, ShoppingBag, Trash2 } from 'lucide-react';
import { useCartStore } from '../store/cartStore';
import { useLanguage } from '../context/LanguageContext';

const FLAT_SHIPPING_FEE = 2.0;

export const Cart: React.FC = () => {
  const { items, updateQuantity, removeItem, clearCart, getSubtotal, getTotalItems } =
    useCartStore();
  const { t } = useLanguage();

  const subtotal = getSubtotal();
  const totalItems = getTotalItems();
  const estimatedTotal = subtotal + FLAT_SHIPPING_FEE;

  const handleClearCart = () => {
    if (window.confirm(t('cart.clearConfirm'))) {
      clearCart();
    }
  };

  if (items.length === 0) {
    return (
      <div className="w-full px-4 py-16 sm:px-6 lg:px-8">
        <div className="mx-auto max-w-lg rounded-2xl border border-dashed border-stone-300 bg-white p-10 text-center">
          <span className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-stone-100">
            <ShoppingBag className="h-7 w-7 text-stone-400" />
          </span>
          <h1 className="mt-5 text-2xl font-black tracking-tight text-brand-black">
            {t('cart.header')}
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-stone-500">{t('cart.empty')}</p>
          <Link
            to="/catalog"
            className="mt-6 inline-block rounded-xl bg-brand-black px-5 py-3 text-sm font-extrabold text-brand-volt transition hover:bg-brand-slate"
          >
            {t('cart.explore')}
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="w-full px-4 py-10 sm:px-6 lg:px-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-black tracking-tight text-brand-black">
            {t('cart.pageTitle')}
          </h1>
          <p className="mt-1 text-sm text-stone-600">
            {t('cart.pageSubtitle')} ({t('cart.itemCount', { count: totalItems })})
          </p>
        </div>
        <button
          type="button"
          onClick={handleClearCart}
          className="inline-flex items-center gap-1.5 rounded-xl border border-stone-200 bg-white px-3.5 py-2 text-xs font-bold text-stone-600 transition hover:border-red-200 hover:bg-red-50 hover:text-red-600"
        >
          <Trash2 className="h-3.5 w-3.5" />
          {t('cart.clearCart')}
        </button>
      </div>

      <div className="mt-8 grid grid-cols-1 gap-8 lg:grid-cols-3">
        <div className="lg:col-span-2">
          <div className="overflow-x-auto rounded-2xl border border-stone-200 bg-white">
            <table className="min-w-full border-collapse text-left">
              <thead>
                <tr className="border-b border-stone-200 bg-stone-50 text-[11px] font-extrabold uppercase tracking-[0.14em] text-stone-500">
                  <th scope="col" className="px-4 py-3 sm:px-5">Product</th>
                  <th scope="col" className="px-4 py-3 whitespace-nowrap">Price</th>
                  <th scope="col" className="px-4 py-3">Quantity</th>
                  <th scope="col" className="px-4 py-3 whitespace-nowrap">Total</th>
                  <th scope="col" className="px-4 py-3 text-right">Remove</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-200">
                {items.map((item) => {
                  const atMaxStock = item.quantity >= item.maxStock;
                  return (
                    <tr key={item.variantId} className="align-middle">
                      <td className="px-4 py-4 sm:px-5">
                        <div className="flex min-w-[240px] items-center gap-4">
                          <Link
                            to={`/product/${item.productId}`}
                            className="h-20 w-20 shrink-0 overflow-hidden rounded-xl bg-stone-100 sm:h-24 sm:w-24"
                          >
                            <img
                              src={item.image || 'https://placehold.co/160x160?text=Gear'}
                              alt={item.name}
                              className="h-full w-full object-cover transition duration-300 hover:scale-105"
                            />
                          </Link>
                          <div className="min-w-0">
                            <Link
                              to={`/product/${item.productId}`}
                              className="line-clamp-2 text-sm font-black text-brand-black transition hover:text-brand-orange sm:text-base"
                            >
                              {item.name}
                            </Link>
                            <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-stone-500">
                              <span>
                                {t('cart.size')}:{' '}
                                <span className="font-semibold text-stone-800">{item.size}</span>
                              </span>
                              <span>
                                {t('cart.color')}:{' '}
                                <span className="font-semibold text-stone-800">{item.color}</span>
                              </span>
                              {item.sku && (
                                <span className="font-mono text-[11px] text-stone-400">{item.sku}</span>
                              )}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-4 text-sm font-semibold text-stone-700 whitespace-nowrap">
                        ${item.price.toFixed(2)}
                      </td>
                      <td className="px-4 py-4">
                        <div className="flex flex-col items-start gap-1.5">
                          <div className="inline-flex items-center rounded-xl border border-stone-200 bg-stone-50">
                            <button
                              type="button"
                              onClick={() => updateQuantity(item.variantId, item.quantity - 1)}
                              aria-label={t('cart.decrease')}
                              className="p-2 text-stone-600 transition hover:bg-stone-200/70"
                            >
                              <Minus className="h-3.5 w-3.5" />
                            </button>
                            <span className="min-w-[2.25rem] text-center text-xs font-black text-brand-black">
                              {item.quantity}
                            </span>
                            <button
                              type="button"
                              onClick={() => updateQuantity(item.variantId, item.quantity + 1)}
                              disabled={atMaxStock}
                              aria-label={t('cart.increase')}
                              className="p-2 text-stone-600 transition hover:bg-stone-200/70 disabled:opacity-40"
                            >
                              <Plus className="h-3.5 w-3.5" />
                            </button>
                          </div>
                          {atMaxStock && (
                            <span className="text-[11px] font-semibold text-amber-700">
                              {t('cart.maxStockReached', { count: item.maxStock })}
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="px-4 py-4 text-sm font-black text-brand-black whitespace-nowrap">
                        ${(item.price * item.quantity).toFixed(2)}
                      </td>
                      <td className="px-4 py-4 text-right">
                        <button
                          type="button"
                          onClick={() => removeItem(item.variantId)}
                          title={t('cart.remove')}
                          aria-label={t('cart.remove')}
                          className="inline-flex rounded-lg p-2 text-stone-400 transition hover:bg-red-50 hover:text-red-600"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div className="pt-4">
            <Link
              to="/catalog"
              className="inline-flex items-center gap-1.5 text-xs font-bold text-stone-600 transition hover:text-brand-black"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              {t('cart.continueShopping')}
            </Link>
          </div>
        </div>

        {/* Sticky Order Summary */}
        <div className="h-fit rounded-2xl border border-stone-200 bg-white p-6 lg:sticky lg:top-24">
          <h2 className="text-base font-bold text-brand-black">{t('cart.orderSummary')}</h2>
          <div className="mt-4 space-y-3 text-sm">
            <div className="flex justify-between gap-3">
              <span className="text-stone-600">{t('cart.subtotal')}</span>
              <span className="font-semibold">${subtotal.toFixed(2)}</span>
            </div>
            <div className="flex justify-between gap-3">
              <span className="text-stone-600">{t('cart.shipping')}</span>
              <span className="shrink-0 font-semibold">${FLAT_SHIPPING_FEE.toFixed(2)}</span>
            </div>
            <div className="flex justify-between border-t border-stone-200 pt-3 text-base font-black">
              <span>{t('cart.estimatedTotal')}</span>
              <span>${estimatedTotal.toFixed(2)}</span>
            </div>
          </div>

          <Link
            to="/checkout"
            className="mt-6 block w-full rounded-xl bg-brand-black py-3.5 text-center text-sm font-extrabold text-brand-volt transition hover:bg-brand-slate"
          >
            {t('cart.checkout')}
          </Link>

          <div className="mt-3 flex items-center justify-center gap-1.5 text-[11px] font-medium text-stone-500">
            <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" />
            {t('footer.securePay')}
          </div>
        </div>
      </div>
    </div>
  );
};
