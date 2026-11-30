"use client";

import { create } from "zustand";
import { persist, createJSONStorage } from "zustand/middleware";

type MarketplaceUi = {
  /** True while a filter/sort navigation is in flight (dims stale results). */
  pending: boolean;
  setPending: (pending: boolean) => void;
  filtersOpen: boolean;
  setFiltersOpen: (open: boolean) => void;
  /** Query string applied optimistically while the navigation is in flight. */
  optimisticQuery: string | null;
  setOptimisticQuery: (query: string | null) => void;
};

export const useMarketplaceUi = create<MarketplaceUi>((set) => ({
  pending: false,
  setPending: (pending) => set({ pending }),
  filtersOpen: false,
  setFiltersOpen: (filtersOpen) => set({ filtersOpen }),
  optimisticQuery: null,
  setOptimisticQuery: (optimisticQuery) => set({ optimisticQuery }),
}));

type RecentlyViewed = {
  items: { id: string; slug: string; title: string; image: string | null; viewedAt: number }[];
  add: (item: { id: string; slug: string; title: string; image: string | null }) => void;
  clear: () => void;
};

/** Recently viewed listings, persisted in localStorage (never sent to the server). */
export const useRecentlyViewed = create<RecentlyViewed>()(
  persist(
    (set) => ({
      items: [],
      add: (item) =>
        set((state) => ({
          items: [{ ...item, viewedAt: Date.now() }, ...state.items.filter((i) => i.id !== item.id)].slice(0, 12),
        })),
      clear: () => set({ items: [] }),
    }),
    { name: "autosavdo:recently-viewed", storage: createJSONStorage(() => localStorage) },
  ),
);
