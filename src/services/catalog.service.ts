import { mockRequest, ApiError } from './api'
import { db } from '@/mock/db'
import { bumpLookups } from './lookupCache'
import type { PortfolioItem, Product, ProductCategory } from '@/types'

const id = () => crypto.randomUUID()

export const catalogService = {
  list: (q?: { kategori?: ProductCategory; cari?: string }) =>
    mockRequest<Product[]>(() => db.products.get().filter((p) =>
      (!q?.kategori || p.kategori === q.kategori) && (!q?.cari || p.nama.toLowerCase().includes(q.cari.toLowerCase())))),
  get: (pid: string) => mockRequest<Product | undefined>(() => db.products.get().find((p) => p.id === pid)),
  save: (p: Product) => mockRequest(() => {
    if (!p.nama.trim()) throw new ApiError('Nama produk wajib diisi.')
    if (p.hargaDasar < 0 || p.stok < 0 || p.stokMinimum < 0 || p.minimalOrder < 1) throw new ApiError('Angka tidak boleh negatif dan minimal order minimal 1.')
    const l = db.products.get(); const i = l.findIndex((x) => x.id === p.id)
    i >= 0 ? (l[i] = p) : l.push({ ...p, id: p.id || 'p-' + id().slice(0, 8) })
    db.products.set(l); bumpLookups(); return true
  }),
  remove: (pid: string) => mockRequest(() => { db.products.set(db.products.get().filter((p) => p.id !== pid)); bumpLookups(); return true }),
  adjustStock: (pid: string, delta: number, catatan: string) => mockRequest(() => {
    const l = db.products.get(); const p = l.find((x) => x.id === pid)
    if (!p) throw new ApiError('Produk tidak ditemukan.', 404)
    if (p.stok + delta < 0) throw new ApiError('Stok tidak boleh kurang dari 0.')
    p.stok += delta; db.products.set(l)
    db.stockLogs.set([{ id: id(), productId: pid, delta, catatan, waktu: new Date().toISOString() }, ...db.stockLogs.get()].slice(0, 100))
    return true
  }),
  stockLogs: () => mockRequest(() => db.stockLogs.get()),
}

export const portfolioService = {
  list: () => mockRequest<PortfolioItem[]>(() => db.portfolio.get()),
  save: (p: PortfolioItem) => mockRequest(() => {
    if (!p.judul.trim()) throw new ApiError('Judul wajib diisi.')
    const l = db.portfolio.get(); const i = l.findIndex((x) => x.id === p.id)
    i >= 0 ? (l[i] = p) : l.push({ ...p, id: 'pf-' + id().slice(0, 8) })
    db.portfolio.set(l); return true
  }),
  remove: (pid: string) => mockRequest(() => { db.portfolio.set(db.portfolio.get().filter((p) => p.id !== pid)); return true }),
}
