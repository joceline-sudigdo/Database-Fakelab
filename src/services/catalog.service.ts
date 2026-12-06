import { ApiError, apiRequest } from './api'
import { bumpLookups } from './lookupCache'
import type { PortfolioItem, Product, ProductCategory, StockLog } from '@/types'

export const catalogService = {
  list: (q?: { kategori?: ProductCategory; cari?: string }) => {
    const params = new URLSearchParams()
    if (q?.kategori) params.set('kategori', q.kategori)
    if (q?.cari) params.set('cari', q.cari)
    const qs = params.toString()
    return apiRequest<Product[]>(`/products${qs ? `?${qs}` : ''}`)
  },
  get: async (pid: string): Promise<Product | undefined> => {
    try {
      return await apiRequest<Product>(`/products/${encodeURIComponent(pid)}`)
    } catch (e) {
      if (e instanceof ApiError && e.status === 404) return undefined
      throw e
    }
  },
  save: async (p: Product) => {
    await apiRequest<Product>('/products', {
      method: 'POST',
      body: JSON.stringify(p),
    })
    bumpLookups()
    return true
  },
  remove: async (pid: string) => {
    await apiRequest<{ ok: boolean }>(`/products/${encodeURIComponent(pid)}`, {
      method: 'DELETE',
    })
    bumpLookups()
    return true
  },
  adjustStock: (pid: string, delta: number, catatan: string) =>
    apiRequest<{ ok: boolean }>(`/products/${encodeURIComponent(pid)}/stock`, {
      method: 'POST',
      body: JSON.stringify({ delta, catatan }),
    }).then(() => true),
  stockLogs: () => apiRequest<StockLog[]>('/stock-logs'),
}

export const portfolioService = {
  list: () => apiRequest<PortfolioItem[]>('/portfolio'),
  save: (p: PortfolioItem) =>
    apiRequest<PortfolioItem>('/portfolio', {
      method: 'POST',
      body: JSON.stringify(p),
    }).then(() => true),
  remove: (pid: string) =>
    apiRequest<{ ok: boolean }>(`/portfolio/${encodeURIComponent(pid)}`, {
      method: 'DELETE',
    }).then(() => true),
}
