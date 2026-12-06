import { ApiError, apiRequest } from './api'
import type { Address, CartItem, Order, OrderMode, OrderStatus, User } from '@/types'

export const orderService = {
  list: (f?: { userId?: string }) => {
    const qs = f?.userId ? `?userId=${encodeURIComponent(f.userId)}` : ''
    return apiRequest<Order[]>(`/orders${qs}`)
  },
  get: async (kode: string): Promise<Order | undefined> => {
    try {
      return await apiRequest<Order>(`/orders/${encodeURIComponent(kode)}`)
    } catch (e) {
      if (e instanceof ApiError && e.status === 404) return undefined
      throw e
    }
  },
  create: (i: { user: User; items: CartItem[]; mode: OrderMode; alamat: Address; catatan: string }) =>
    apiRequest<Order>('/orders', {
      method: 'POST',
      body: JSON.stringify({
        items: i.items,
        mode: i.mode,
        alamat: i.alamat,
        catatan: i.catatan,
      }),
    }),
  setFinalPrice: (kode: string, harga: number, catatan: string) =>
    apiRequest<Order>(`/orders/${encodeURIComponent(kode)}/final-price`, {
      method: 'PATCH',
      body: JSON.stringify({ harga, catatan }),
    }),
  saveNote: (kode: string, catatan: string) =>
    apiRequest<Order>(`/orders/${encodeURIComponent(kode)}/note`, {
      method: 'PATCH',
      body: JSON.stringify({ catatan }),
    }),
  updateStatus: (kode: string, status: OrderStatus, catatan?: string) =>
    apiRequest<Order>(`/orders/${encodeURIComponent(kode)}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status, catatan }),
    }),
  resolveClarification: (kode: string, catatan?: string) =>
    apiRequest<Order>(`/orders/${encodeURIComponent(kode)}/resolve-clarification`, {
      method: 'POST',
      body: JSON.stringify({ catatan }),
    }),
}
