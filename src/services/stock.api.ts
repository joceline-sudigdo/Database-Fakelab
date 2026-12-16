// Stok bahan + mutasi (mode API). Stok tidak pernah diubah langsung: hanya lewat pembelian, penyesuaian,
// atau otomatis oleh status pesanan (reservasi saat diproses, pemakaian saat dikirim, lepas saat batal).
import { get, post } from './http'

export type MaterialGroup = 'bahan_dasar' | 'tinta' | 'film' | 'kemasan' | 'aksesori' | 'paket'
export type StockStatus = 'aman' | 'menipis' | 'habis'

export interface Material {
  id: number; kode: string; nama: string; kelompok: MaterialGroup; satuan: string
  onHand: number; reserved: number; available: number; stokMinimum: number
  hargaBeliTerakhir: number; aktif: boolean; status: StockStatus | null; produk?: string | null; kain?: string | null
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

export const stockApi = {
  materials: (f: { kelompok?: string; status?: string; q?: string } = {}) => get<Material[]>(`/admin/materials${qs(f)}`),
  movements: (f: { materialId?: number; jenis?: string; page?: number } = {}) =>
    get<Movement[]>(`/admin/stock/movements${qs({ ...f, pageSize: 50 })}`),
  shortage: () => get<Shortage[]>('/admin/stock/shortage'),
  adjust: (materialId: number, delta: number, alasan: string) => post('/admin/stock-adjustments', { materialId, delta, alasan }),
  purchase: (pemasok: string, items: { materialId: number; qty: number; hargaSatuan: number }[], catatan?: string) =>
    post<{ id: number; total: number }>('/admin/purchases', { pemasok, items, catatan }),
}
