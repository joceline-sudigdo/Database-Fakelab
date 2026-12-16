import { apiFetch, ApiError } from './api'
import type {
  Address,
  CartItem,
  Invoice,
  Order,
  OrderMode,
  OrderStatus,
  PaymentStage,
  PaymentTerm,
  PrintArea,
  PrintSize,
  SizeKey,
  User,
  ViewSide,
} from '@/types'

export interface ApiOrderRaw {
  id: number
  kode: string
  user_id: number
  mode: OrderMode
  status: OrderStatus
  catatan: string | null
  estimasi_total: number
  harga_final: number | null
  catatan_nego: string | null
  penerima_nama: string
  penerima_telepon: string
  alamat: string
  kota: string
  kode_pos: string
  created_at: string
  users?: { id: number; nama: string; email: string }
  order_items?: Array<{
    id: number
    product_id: number
    fabric_id: number
    technique_id: number
    print_size_kode: PrintSize
    print_area: PrintArea
    side: ViewSide
    warna_kain: string
    artwork_url: string | null
    artwork_transform: { x: number; y: number; scale: number }
    unit_price: number
    quantity: number
    discount_percent: number
    film_fee: number
    subtotal: number
    sizes?: Partial<Record<SizeKey, number>>
  }>
  order_status_history?: Array<{ status: OrderStatus; waktu: string; catatan: string | null }>
  invoices?: Array<{
    id: number
    no: string
    tahap: 'penuh' | 'dp' | 'pelunasan'
    nominal_dasar: number
    kode_unik: number
    nominal_tagihan: number | null
    status: 'terbuka' | 'lunas' | 'kedaluwarsa' | 'batal'
    jatuh_tempo: string
    diperpanjang: number
    lunas_pada: string | null
    dibuat_pada: string
  }>
}

const mapStage = (t: 'penuh' | 'dp' | 'pelunasan'): PaymentStage => (t === 'penuh' ? 'lunas' : t)

export function mapApiOrder(raw: ApiOrderRaw): Order {
  const invoices = raw.invoices ?? []
  const activeInv = invoices.find((i) => i.status === 'terbuka') ?? invoices[0]
  const hasDp = invoices.some((i) => i.tahap === 'dp' || i.tahap === 'pelunasan')
  const termin: PaymentTerm = hasDp ? 'dp' : 'lunas'

  const tagihan: Invoice | undefined = activeInv
    ? {
        no: activeInv.no,
        termin,
        tahap: mapStage(activeInv.tahap),
        nominalDasar: activeInv.nominal_dasar,
        kodeUnik: activeInv.kode_unik,
        dibuat: activeInv.dibuat_pada,
        jatuhTempo: activeInv.jatuh_tempo,
        diperpanjang: activeInv.diperpanjang,
      }
    : undefined

  const firstPaid = invoices.find((i) => i.status === 'lunas' && (i.tahap === 'penuh' || i.tahap === 'dp'))
  const totalPaidBase = invoices.filter((i) => i.status === 'lunas').reduce((s, i) => s + i.nominal_dasar, 0)
  const targetTotal = raw.harga_final ?? raw.estimasi_total
  const fullyPaid = totalPaidBase >= targetTotal && !invoices.some((i) => i.status === 'terbuka')
  const latestPaidAt = invoices
    .filter((i) => i.status === 'lunas' && i.lunas_pada)
    .map((i) => i.lunas_pada!)
    .sort()
    .pop()

  const items: CartItem[] = (raw.order_items ?? []).map((it) => {
    const sizes: Record<SizeKey, number> = {
      S: it.sizes?.S ?? 0,
      M: it.sizes?.M ?? 0,
      L: it.sizes?.L ?? 0,
      XL: it.sizes?.XL ?? 0,
      '2XL': it.sizes?.['2XL'] ?? 0,
      '3XL': it.sizes?.['3XL'] ?? 0,
      ALL: it.sizes?.ALL ?? 0,
    }
    const gross = it.unit_price * it.quantity
    return {
      id: String(it.id),
      config: {
        productId: String(it.product_id),
        side: it.side,
        techniqueId: String(it.technique_id),
        printSize: it.print_size_kode,
        printArea: it.print_area,
        fabricId: String(it.fabric_id),
        fabricColor: it.warna_kain,
        sizes,
        artwork: it.artwork_url
          ? { fileName: it.artwork_url.split('/').pop() ?? 'artwork', mime: 'image/png', previewUrl: it.artwork_url, renderable: true }
          : undefined,
        artworkTransform: it.artwork_transform ?? { x: 0, y: 0, scale: 1 },
      },
      estimate: {
        unitPrice: it.unit_price,
        quantity: it.quantity,
        grossSubtotal: gross,
        discountPercent: Number(it.discount_percent ?? 0),
        vendorPabrik: false,
        filmFee: it.film_fee,
        estimatedTotal: it.subtotal,
        belowMinimum: false,
      },
    }
  })

  return {
    kode: raw.kode,
    userId: String(raw.user_id),
    customerNama: raw.users?.nama ?? '-',
    tanggal: raw.created_at,
    mode: raw.mode,
    status: raw.status,
    items,
    alamat: {
      nama: raw.penerima_nama,
      telepon: raw.penerima_telepon,
      alamat: raw.alamat,
      kota: raw.kota,
      kodePos: raw.kode_pos,
    },
    catatan: raw.catatan ?? '',
    estimasiTotal: raw.estimasi_total,
    hargaFinal: raw.harga_final,
    catatanNego: raw.catatan_nego ?? '',
    tagihan,
    diverifikasiPada: firstPaid?.lunas_pada ?? undefined,
    lunasPada: fullyPaid ? latestPaidAt : undefined,
    riwayat: (raw.order_status_history ?? []).map((h) => ({
      status: h.status,
      waktu: h.waktu,
      catatan: h.catatan ?? undefined,
    })),
  }
}

export const orderService = {
  list: async (f?: { userId?: string }): Promise<Order[]> => {
    const path = f?.userId ? '/orders/mine' : '/admin/orders'
    const rows = await apiFetch<ApiOrderRaw[]>(path)
    return rows.map(mapApiOrder)
  },

  get: async (kode: string): Promise<Order | undefined> => {
    try {
      const row = await apiFetch<ApiOrderRaw>(`/orders/${encodeURIComponent(kode)}`)
      return mapApiOrder(row)
    } catch (e) {
      if (e instanceof ApiError && e.status === 404) return undefined
      throw e
    }
  },

  create: async (i: { user: User; items: CartItem[]; mode: OrderMode; alamat: Address; catatan: string }): Promise<Order> => {
    if (!i.items.length) throw new ApiError('Keranjang kosong.')
    const payload = {
      mode: i.mode,
      catatan: i.catatan || undefined,
      penerima_nama: i.alamat.nama,
      penerima_telepon: i.alamat.telepon,
      alamat: i.alamat.alamat,
      kota: i.alamat.kota,
      kode_pos: i.alamat.kodePos,
      items: i.items.map((x) => ({
        product_id: Number(x.config.productId),
        fabric_id: Number(x.config.fabricId),
        technique_id: Number(x.config.techniqueId),
        print_size_kode: x.config.printSize,
        print_area: x.config.printArea,
        side: x.config.side,
        warna_kain: x.config.fabricColor,
        artwork_url: null,
        artwork_transform: x.config.artworkTransform,
        sizes: x.config.sizes,
      })),
    }
    const created = await apiFetch<ApiOrderRaw>('/orders', {
      method: 'POST',
      body: JSON.stringify(payload),
    })
    return mapApiOrder(created)
  },

  setFinalPrice: async (kode: string, harga: number, catatan: string): Promise<Order> => {
    const updated = await apiFetch<ApiOrderRaw>(`/admin/orders/${encodeURIComponent(kode)}/final-price`, {
      method: 'PATCH',
      body: JSON.stringify({ harga_final: harga, catatan_nego: catatan || undefined }),
    })
    return mapApiOrder(updated)
  },

  saveNote: async (kode: string, catatan: string): Promise<Order> => {
    const current = await orderService.get(kode)
    if (!current) throw new ApiError('Pesanan tidak ditemukan.', 404)
    if (current.mode === 'mau_nawar' && current.hargaFinal) {
      return orderService.setFinalPrice(kode, current.hargaFinal, catatan)
    }
    return current
  },

  updateStatus: async (kode: string, status: OrderStatus, catatan?: string): Promise<Order> => {
    const updated = await apiFetch<ApiOrderRaw>(`/admin/orders/${encodeURIComponent(kode)}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status, catatan: catatan?.trim() || undefined }),
    })
    return mapApiOrder(updated)
  },

  resolveClarification: async (kode: string, catatan?: string): Promise<Order> => {
    const current = await orderService.get(kode)
    if (!current) throw new ApiError('Pesanan tidak ditemukan.', 404)
    const nextStatus: OrderStatus =
      current.mode === 'mau_nawar' && current.hargaFinal === null ? 'pending' : 'menunggu_pembayaran'
    return orderService.updateStatus(kode, nextStatus, catatan || 'Klarifikasi selesai')
  },
}
