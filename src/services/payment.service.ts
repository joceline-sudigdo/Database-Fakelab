import { ApiError, mockRequest } from './api'
import { mutateOrder, pushStatus } from './order.service'
import type { Order } from '@/types'

const ALLOWED = ['image/jpeg', 'image/png', 'application/pdf']

export const paymentService = {
  /** Pelanggan tidak mengirim nominal; nominal = harga final pesanan. */
  uploadProof: (kode: string, p: { fileName: string; mime: string; size: number; dataUrl?: string }) => mockRequest<Order>(() => mutateOrder(kode, (o) => {
    if (o.status !== 'menunggu_pembayaran') throw new ApiError('Pesanan tidak sedang menunggu pembayaran.')
    if (o.hargaFinal === null) throw new ApiError('Harga final belum ditetapkan.')
    if (!ALLOWED.includes(p.mime)) throw new ApiError('Format harus JPG, PNG, atau PDF.')
    if (p.size > 5 * 1024 * 1024) throw new ApiError('Ukuran maksimal 5 MB.')
    o.bukti = { fileName: p.fileName, mime: p.mime, uploadedAt: new Date().toISOString(), dataUrl: p.dataUrl, status: 'menunggu' }
    pushStatus(o, 'menunggu_verifikasi', 'Bukti pembayaran diunggah')
  })),
  verify: (kode: string) => mockRequest<Order>(() => mutateOrder(kode, (o) => {
    if (o.status !== 'menunggu_verifikasi' || !o.bukti) throw new ApiError('Tidak ada bukti yang perlu diverifikasi.')
    o.bukti.status = 'diterima'; o.diverifikasiPada = new Date().toISOString()
    pushStatus(o, 'diproses', 'Pembayaran diverifikasi')
  })),
  reject: (kode: string, alasan: string) => mockRequest<Order>(() => mutateOrder(kode, (o) => {
    if (o.status !== 'menunggu_verifikasi' || !o.bukti) throw new ApiError('Tidak ada bukti yang perlu ditolak.')
    if (!alasan.trim()) throw new ApiError('Alasan penolakan wajib diisi.')
    o.bukti.status = 'ditolak'; o.bukti.alasan = alasan
    pushStatus(o, 'menunggu_pembayaran', `Bukti ditolak: ${alasan}`)
  })),
}
