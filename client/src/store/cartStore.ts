import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { CartItem } from '../types';

interface CartStore {
  items: CartItem[];
  isOpen: boolean;
  openCart: () => void;
  closeCart: () => void;
  addItem: (item: CartItem) => void;
  removeItem: (variantId: string) => void;
  updateQuantity: (variantId: string, quantity: number) => void;
  clearCart: () => void;
  getSubtotal: () => number;
  getTotalItems: () => number;
}

export const useCartStore = create<CartStore>()(
  persist(
    (set, get) => ({
      items: [],
      isOpen: false,
      openCart: () => set({ isOpen: true }),
      closeCart: () => set({ isOpen: false }),

      addItem: (newItem) => {
        const current = get().items;
        const existing = current.find((i) => i.variantId === newItem.variantId);

        if (existing) {
          const nextQty = Math.min(existing.quantity + newItem.quantity, newItem.maxStock);
          set({
            items: current.map((i) =>
              i.variantId === newItem.variantId ? { ...i, quantity: nextQty } : i
            ),
            isOpen: true,
          });
        } else {
          set({
            items: [
              ...current,
              { ...newItem, quantity: Math.min(newItem.quantity, newItem.maxStock) },
            ],
            isOpen: true,
          });
        }
      },

      removeItem: (variantId) =>
        set({ items: get().items.filter((i) => i.variantId !== variantId) }),

      updateQuantity: (variantId, quantity) => {
        if (quantity <= 0) {
          get().removeItem(variantId);
          return;
        }
        set({
          items: get().items.map((i) =>
            i.variantId === variantId
              ? { ...i, quantity: Math.min(quantity, i.maxStock) }
              : i
          ),
        });
      },

      clearCart: () => set({ items: [] }),

      getSubtotal: () =>
        get().items.reduce((sum, item) => sum + item.price * item.quantity, 0),

      getTotalItems: () =>
        get().items.reduce((sum, item) => sum + item.quantity, 0),
    }),
    {
      name: 'running-store-cart-v1',
      partialize: (state) => ({ items: state.items }),
    }
  )
);