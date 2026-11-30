import { ApiError, mockRequest } from './api'
import { db } from '@/mock/db'
import { manualTransitions, statusLabel } from '@/utils/labels'
import type { Address, CartItem, Order, OrderMode, OrderStatus, User } from '@/types'

export function mutateOrder(kode: string, fn: (o: Order) => void): Order {
  const l = db.orders.get(); const o = l.find((x) => x.kode === kode)
  if (!o) throw new ApiError('Pesanan tidak ditemukan.', 404)
  fn(o); db.orders.set(l); return o
}
export const pushStatus = (o: Order, status: OrderStatus, catatan?: string) => {
  o.status = status; o.riwayat.push({ status, waktu: new Date().toISOString(), catatan })
}

const newKode = () => {
  const d = new Date(); const p = (n: number) => String(n).padStart(2, '0')
  return `FL-${String(d.getFullYear()).slice(2)}${p(d.getMonth() + 1)}${p(d.getDate())}-${Math.floor(1000 + Math.random() * 9000)}`
}

export const orderService = {
  list: (f?: { userId?: string }) => mockRequest<Order[]>(() =>
    db.orders.get().filter((o) => !f?.userId || o.userId === f.userId).sort((a, b) => b.tanggal.localeCompare(a.tanggal))),
  get: (kode: string) => mockRequest<Order | undefined>(() => db.orders.get().find((o) => o.kode === kode)),

  create: (i: { user: User; items: CartItem[]; mode: OrderMode; alamat: Address; catatan: string }) => mockRequest<Order>(() => {
    if (!i.items.length) throw new ApiError('Keranjang kosong.')
    if (i.items.some((x) => x.estimate.belowMinimum)) throw new ApiError('Ada item di bawah minimal order.')
    // Harga tidak pernah diterima dari pelanggan: dihitung dari estimasi item. Backend kelak yang menentukan.
    const est = Math.round(i.items.reduce((s, x) => s + x.estimate.estimatedTotal, 0))
    if (i.mode === 'langsung_bayar' && i.items.some((x) => x.estimate.vendorPabrik)) throw new ApiError('Pesanan Vendor Pabrik harus melalui negosiasi.')
    const direct = i.mode === 'langsung_bayar'
    const now = new Date().toISOString()
    const o: Order = {
      kode: newKode(), userId: i.user.id, customerNama: i.user.nama, tanggal: now, mode: i.mode,
      status: direct ? 'menunggu_pembayaran' : 'pending', items: i.items, alamat: i.alamat, catatan: i.catatan,
      estimasiTotal: est, hargaFinal: direct ? est : null, catatanNego: '',
      riwayat: [{ status: direct ? 'menunggu_pembayaran' : 'pending', waktu: now }],
    }
    db.orders.set([o, ...db.orders.get()]); return o
  }),

  /** Hanya untuk admin/owner. Juga dipakai untuk menutup klarifikasi pada pesanan nego. */
  setFinalPrice: (kode: string, harga: number, catatan: string) => mockRequest<Order>(() => mutateOrder(kode, (o) => {
    if (o.mode !== 'mau_nawar') throw new ApiError('Harga final hanya diatur untuk pesanan negosiasi.')
    if (!['pending', 'perlu_klarifikasi', 'menunggu_pembayaran'].includes(o.status)) throw new ApiError('Harga tidak dapat diubah pada status ini.')
    if (!Number.isInteger(harga) || harga <= 0) throw new ApiError('Harga final harus bilangan bulat positif.')
    o.hargaFinal = harga; o.catatanNego = catatan
    pushStatus(o, 'menunggu_pembayaran', 'Harga final ditetapkan admin')
  })),
  saveNote: (kode: string, catatan: string) => mockRequest<Order>(() => mutateOrder(kode, (o) => { o.catatanNego = catatan })),

  /** Perubahan status manual oleh admin, mengikuti `manualTransitions`. */
  updateStatus: (kode: string, status: OrderStatus, catatan?: string) => mockRequest<Order>(() => mutateOrder(kode, (o) => {
    if (o.status === status) throw new ApiError('Status sudah sama.')
    if (!manualTransitions[o.status].includes(status)) throw new ApiError(`Tidak bisa mengubah dari "${statusLabel[o.status]}" ke "${statusLabel[status]}".`)
    if (['diproses', 'dikirim', 'selesai'].includes(status) && !o.diverifikasiPada) throw new ApiError('Pembayaran belum diverifikasi.')
    if (status === 'perlu_klarifikasi' && !catatan?.trim()) throw new ApiError('Tulis apa yang perlu diklarifikasi pelanggan.')
    if (status === 'perlu_klarifikasi') o.catatanNego = catatan!.trim()
    pushStatus(o, status, catatan?.trim() || undefined)
  })),

  /** Admin menutup klarifikasi pada pesanan Langsung Bayar: kembali menunggu pembayaran. */
  resolveClarification: (kode: string, catatan?: string) => mockRequest<Order>(() => mutateOrder(kode, (o) => {
    if (o.status !== 'perlu_klarifikasi') throw new ApiError('Pesanan tidak sedang menunggu klarifikasi.')
    if (o.mode === 'mau_nawar' && o.hargaFinal === null) pushStatus(o, 'pending', catatan || 'Klarifikasi selesai')
    else pushStatus(o, 'menunggu_pembayaran', catatan || 'Klarifikasi selesai')
  })),
}
