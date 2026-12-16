// Stok bahan + mutasi (mode API). Stok tidak pernah diubah langsung: hanya lewat pembelian, penyesuaian,
// atau otomatis oleh status pesanan (reservasi saat diproses, pemakaian saat dikirim, lepas saat batal).
import { del, get, patch, post, put } from './http'

export type MaterialGroup = 'bahan_dasar' | 'tinta' | 'film' | 'kemasan' | 'aksesori' | 'paket'
export type StockStatus = 'aman' | 'menipis' | 'habis'

export interface Material {
  id: number; kode: string; nama: string; kelompok: MaterialGroup; satuan: string
  onHand: number; reserved: number; available: number; stokMinimum: number
  hargaBeliTerakhir: number; aktif: boolean; status: StockStatus | null; produk?: string | null; kain?: string | null
  productId?: number | null; fabricId?: number | null; warna?: string | null; size?: string | null
}
export type MaterialUnit = 'pcs' | 'gram' | 'meter' | 'lembar' | 'ml'
export type SizeKey = 'S' | 'M' | 'L' | 'XL' | '2XL' | '3XL' | 'ALL'
export interface MaterialInput {
  kode: string; nama: string; kelompok: MaterialGroup; satuan: MaterialUnit
  productId?: number | null; fabricId?: number | null; warna?: string | null; size?: SizeKey | null
  stokMinimum?: number; aktif?: boolean
}
/** Baris resep: material + jumlah per pcs. printSizeKode hanya untuk resep teknik. */
export interface RecipeLine { materialId: number; kode: string; nama: string; satuan: string; qty: number; printSizeKode?: string }
export interface BomOptions {
  products: { id: number; nama: string; aktif: boolean; jumlahResep: number }[]
  techniques: { id: number; nama: string; aktif: boolean; jumlahResep: number }[]
  printSizes: { kode: string; label: string; dimensi: string }[]
}
export interface Movement {
  id: number; waktu: string; jenis: string; kode: string; nama: string; satuan: string; qty: number
  deltaOnHand: number; deltaReserved: number; saldoOnHand: number; saldoReserved: number
  orderKode: string | null; catatan: string | null; olehNama: string | null
}
export interface Shortage { materialId: number; kode: string; nama: string; satuan: string; kebutuhan: number; available: number; kurang: number }

const qs = (o: Record<string, string | number | undefined>) => {
  const p = Object.entries(o).filter(([, v]) => v !== undefined && v !== '').map(([k, v]) => `${k}=${encodeURIComponent(String(v))}`)
  return p.length ? `?${p.join('&')}` : ''
}

interface RecipeRow { materialId: number; kode: string; nama: string; satuan: string; qty?: number; qtyPerPcs?: number; printSizeKode?: string }
const line = (r: RecipeRow, qty?: number): RecipeLine => ({ materialId: r.materialId, kode: r.kode, nama: r.nama, satuan: r.satuan, qty: qty ?? 0 })

export const stockApi = {
  materials: (f: { kelompok?: string; status?: string; q?: string; aktif?: 'semua' } = {}) => get<Material[]>(`/admin/materials${qs(f)}`),
  createMaterial: (m: MaterialInput) => post<{ id: number }>('/admin/materials', m),
  updateMaterial: (id: number, m: Partial<MaterialInput>) => patch<{ id: number }>(`/admin/materials/${id}`, m),
  removeMaterial: (id: number) => del<void>(`/admin/materials/${id}`),

  /** Isi paket (kelompok 'paket'): bahan penyusun + jumlah per 1 paket. */
  components: async (id: number) => (await get<RecipeRow[]>(`/admin/materials/${id}/components`)).map((r) => line(r, r.qty)),
  saveComponents: (id: number, l: RecipeLine[]) => put(`/admin/materials/${id}/components`, l.map((x) => ({ materialId: x.materialId, qty: x.qty }))),

  bomOptions: () => get<BomOptions>('/admin/bom/options'),
  productBom: async (id: number) => (await get<RecipeRow[]>(`/admin/bom/products/${id}`)).map((r) => line(r, r.qtyPerPcs)),
  saveProductBom: (id: number, l: RecipeLine[]) => put(`/admin/bom/products/${id}`, l.map((x) => ({ materialId: x.materialId, qtyPerPcs: x.qty }))),
  techniqueBom: async (id: number) => (await get<RecipeRow[]>(`/admin/bom/techniques/${id}`)).map((r) => ({ ...line(r, r.qtyPerPcs), printSizeKode: r.printSizeKode })),
  saveTechniqueBom: (id: number, l: RecipeLine[]) =>
    put(`/admin/bom/techniques/${id}`, l.map((x) => ({ printSizeKode: x.printSizeKode, materialId: x.materialId, qtyPerPcs: x.qty }))),

  movements: (f: { materialId?: number; jenis?: string; page?: number } = {}) =>
    get<Movement[]>(`/admin/stock/movements${qs({ ...f, pageSize: 50 })}`),
  shortage: () => get<Shortage[]>('/admin/stock/shortage'),
  adjust: (materialId: number, delta: number, alasan: string) => post('/admin/stock-adjustments', { materialId, delta, alasan }),
  purchase: (pemasok: string, items: { materialId: number; qty: number; hargaSatuan: number }[], catatan?: string) =>
    post<{ id: number; total: number }>('/admin/purchases', { pemasok, items, catatan }),
}
