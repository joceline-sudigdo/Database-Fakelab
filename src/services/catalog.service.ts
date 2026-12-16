import { apiFetch, ApiError } from './api'
import { bumpLookups } from './lookupCache'
import type { PortfolioItem, Product, ProductCategory, StockLog } from '@/types'

interface ApiProduct {
  id: number
  category_id: number
  nama: string
  deskripsi: string | null
  harga_dasar: number
  minimal_order: number
  estimasi_produksi_hari: number
  gambar_url: string | null
  model_url: string | null
  kategori?: ProductCategory
  product_categories?: { id: number; kode: ProductCategory; nama: string }
}

interface ApiPortfolio {
  id: number
  judul: string
  kategori: ProductCategory
  teknik: string | null
  bahan: string | null
  jumlah: number
  warna: string | null
  gambar_url: string | null
}

interface ApiLookupsMeta {
  categories: Array<{ id: number; kode: ProductCategory; nama: string }>
  fabrics: Array<{ id: number; nama: string }>
  techniques: Array<{ id: number; nama: string }>
}

const toProduct = (p: ApiProduct): Product => ({
  id: String(p.id),
  nama: p.nama,
  kategori: p.kategori ?? p.product_categories?.kode ?? 'tshirt',
  deskripsi: p.deskripsi ?? '',
  hargaDasar: p.harga_dasar,
  minimalOrder: p.minimal_order,
  estimasiProduksiHari: p.estimasi_produksi_hari,
  gambar: p.gambar_url ?? '',
  modelUrl: p.model_url ?? '',
  stok: 0,
  stokMinimum: 0,
})

const toPortfolio = (pf: ApiPortfolio): PortfolioItem => ({
  id: String(pf.id),
  judul: pf.judul,
  kategori: pf.kategori,
  teknik: pf.teknik ?? '',
  bahan: pf.bahan ?? '',
  jumlah: pf.jumlah,
  warna: pf.warna ?? '#1d1f24',
  gambar: pf.gambar_url ?? undefined,
})

export const catalogService = {
  list: async (q?: { kategori?: ProductCategory; cari?: string }): Promise<Product[]> => {
    const params = new URLSearchParams()
    if (q?.kategori) params.set('kategori', q.kategori)
    if (q?.cari) params.set('cari', q.cari)
    const qs = params.toString()
    const rows = await apiFetch<ApiProduct[]>(`/products${qs ? `?${qs}` : ''}`)
    return rows.map(toProduct)
  },

  get: async (pid: string): Promise<Product | undefined> => {
    try {
      const row = await apiFetch<ApiProduct>(`/products/${encodeURIComponent(pid)}`)
      return toProduct(row)
    } catch (e) {
      if (e instanceof ApiError && e.status === 404) return undefined
      throw e
    }
  },

  save: async (p: Product): Promise<boolean> => {
    if (!p.nama.trim()) throw new ApiError('Nama produk wajib diisi.')
    if (p.hargaDasar < 0 || p.minimalOrder < 1) {
      throw new ApiError('Angka tidak boleh negatif dan minimal order minimal 1.')
    }
    const lookups = await apiFetch<ApiLookupsMeta>('/lookups')
    const cat = lookups.categories.find((c) => c.kode === p.kategori)
    if (!cat) throw new ApiError(`Kategori "${p.kategori}" tidak ditemukan.`)

    const payload = {
      category_id: cat.id,
      nama: p.nama.trim(),
      deskripsi: p.deskripsi || null,
      harga_dasar: Math.round(p.hargaDasar),
      minimal_order: Math.round(p.minimalOrder),
      estimasi_produksi_hari: Math.round(p.estimasiProduksiHari || 14),
      gambar_url: p.gambar || null,
      model_url: p.modelUrl || null,
      aktif: true,
    }

    const numericId = Number(p.id)
    if (p.id && Number.isInteger(numericId) && numericId > 0) {
      await apiFetch(`/admin/products/${numericId}`, { method: 'PATCH', body: JSON.stringify(payload) })
    } else {
      await apiFetch('/admin/products', { method: 'POST', body: JSON.stringify(payload) })
    }
    bumpLookups()
    return true
  },

  remove: async (pid: string): Promise<boolean> => {
    await apiFetch(`/admin/products/${encodeURIComponent(pid)}`, { method: 'DELETE' })
    bumpLookups()
    return true
  },

  adjustStock: async (pid: string, delta: number, catatan: string): Promise<boolean> => {
    const materialId = Number(pid)
    if (!Number.isInteger(materialId) || materialId <= 0) {
      throw new ApiError('ID bahan tidak valid.')
    }
    await apiFetch('/admin/stock', {
      method: 'POST',
      body: JSON.stringify({ material_id: materialId, delta, catatan: catatan.trim() || 'Penyesuaian stok' }),
    })
    return true
  },

  stockLogs: async (): Promise<StockLog[]> => {
    const data = await apiFetch<{
      movements: Array<{ id: number; material_id: number; delta_on_hand: number; catatan: string | null; waktu: string }>
    }>('/admin/stock')
    return (data.movements ?? []).map((m) => ({
      id: String(m.id),
      productId: String(m.material_id),
      delta: m.delta_on_hand,
      catatan: m.catatan ?? '',
      waktu: m.waktu,
    }))
  },
}

export const portfolioService = {
  list: async (): Promise<PortfolioItem[]> => {
    const rows = await apiFetch<ApiPortfolio[]>('/portfolio')
    return rows.map(toPortfolio)
  },

  save: async (p: PortfolioItem): Promise<boolean> => {
    if (!p.judul.trim()) throw new ApiError('Judul wajib diisi.')
    const lookups = await apiFetch<ApiLookupsMeta>('/lookups')
    const cat = lookups.categories.find((c) => c.kode === p.kategori)
    if (!cat) throw new ApiError(`Kategori "${p.kategori}" tidak ditemukan.`)
    const tek = lookups.techniques.find((t) => t.nama === p.teknik)
    const fab = lookups.fabrics.find((f) => f.nama === p.bahan)

    const payload = {
      judul: p.judul.trim(),
      category_id: cat.id,
      technique_id: tek?.id ?? null,
      fabric_id: fab?.id ?? null,
      jumlah: Math.max(1, Math.round(p.jumlah || 1)),
      warna: p.warna || null,
      gambar_url: p.gambar || null,
    }

    const numericId = Number(p.id)
    if (p.id && Number.isInteger(numericId) && numericId > 0) {
      await apiFetch(`/admin/portfolio/${numericId}`, { method: 'PATCH', body: JSON.stringify(payload) })
    } else {
      await apiFetch('/admin/portfolio', { method: 'POST', body: JSON.stringify(payload) })
    }
    return true
  },

  remove: async (pid: string): Promise<boolean> => {
    await apiFetch(`/admin/portfolio/${encodeURIComponent(pid)}`, { method: 'DELETE' })
    return true
  },
}
