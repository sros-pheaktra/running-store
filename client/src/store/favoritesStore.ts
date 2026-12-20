import { create } from 'zustand';
import { persist } from 'zustand/middleware';

interface FavoritesStore {
  productIds: string[];
  toggleFavorite: (productId: string) => boolean;
  isFavorite: (productId: string) => boolean;
  clearFavorites: () => void;
}

export const useFavoritesStore = create<FavoritesStore>()(
  persist(
    (set, get) => ({
      productIds: [],
      toggleFavorite: (productId) => {
        const exists = get().productIds.includes(productId);
        set({
          productIds: exists
            ? get().productIds.filter((id) => id !== productId)
            : [...get().productIds, productId],
        });
        return !exists;
      },
      isFavorite: (productId) => get().productIds.includes(productId),
      clearFavorites: () => set({ productIds: [] }),
    }),
    {
      name: 'khmer-pace-favorites-v1',
      partialize: (state) => ({ productIds: state.productIds }),
    }
  )
);
