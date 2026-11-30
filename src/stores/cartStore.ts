import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import type { CartItem } from '@/types'

interface CartState {
  items: CartItem[]
  add: (i: CartItem) => void
  update: (i: CartItem) => void
  remove: (id: string) => void
  clear: () => void
}

export const useCartStore = create<CartState>()(
  persist((set) => ({
    items: [],
    add: (i) => set((s) => ({ items: [...s.items, i] })),
    update: (i) => set((s) => ({ items: s.items.map((x) => (x.id === i.id ? i : x)) })),
    remove: (id) => set((s) => ({ items: s.items.filter((x) => x.id !== id) })),
    clear: () => set({ items: [] }),
  }), { name: 'fakelab-cart-v2', skipHydration: true }),
)
