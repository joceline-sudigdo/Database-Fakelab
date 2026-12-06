import { apiRequest } from './api'
import type { Expense, Order, Product, ProductCategory } from '@/types'

export interface Tx {
  id: string
  tanggal: string
  jenis: 'pemasukan' | 'pengeluaran'
  deskripsi: string
  jumlah: number
}

export const dashboardService = {
  customer: (userId: string) =>
    apiRequest<{
      total: number
      pending: number
      menungguBayar: number
      diproses: number
      terbaru: Order[]
    }>(`/dashboard/customer?userId=${encodeURIComponent(userId)}`),

  admin: () =>
    apiRequest<{
      pending: number
      klarifikasi: number
      verifikasi: number
      diproses: number
      dikirim: number
      stokRendah: Product[]
    }>('/dashboard/admin'),

  finance: (from?: string, to?: string, by: 'hari' | 'bulan' = 'bulan') => {
    const params = new URLSearchParams({ by })
    if (from) params.set('from', from)
    if (to) params.set('to', to)
    return apiRequest<{
      income: number
      expense: number
      profit: number
      tx: Tx[]
      series: { key: string; in: number; out: number }[]
    }>(`/dashboard/finance?${params.toString()}`)
  },

  expenses: () => apiRequest<Expense[]>('/dashboard/expenses'),
  addExpense: (e: Omit<Expense, 'id'>) =>
    apiRequest<{ ok: boolean }>('/dashboard/expenses', {
      method: 'POST',
      body: JSON.stringify(e),
    }).then(() => true),
  removeExpense: (id: string) =>
    apiRequest<{ ok: boolean }>(`/dashboard/expenses/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    }).then(() => true),

  sales: (from?: string, to?: string) => {
    const params = new URLSearchParams()
    if (from) params.set('from', from)
    if (to) params.set('to', to)
    const qs = params.toString()
    return apiRequest<{
      totalOrders: number
      byProduct: { key: string; qty: number; total: number }[]
      byCategory: { key: ProductCategory; qty: number; total: number }[]
      byMonth: { key: string; qty: number; total: number; orders: number }[]
    }>(`/dashboard/sales${qs ? `?${qs}` : ''}`)
  },
}
