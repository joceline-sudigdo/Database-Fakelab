import type { Invoice, Order, Payment, PaymentMethod, PaymentSettings, PaymentStage, PaymentStatus } from '@/types'

export const methodLabel: Record<PaymentMethod, string> = { bank: 'Transfer bank', qris: 'QRIS', ewallet: 'E-wallet' }
export const stageLabel: Record<PaymentStage, string> = { lunas: 'Bayar penuh', dp: 'Uang muka (DP)', pelunasan: 'Pelunasan sisa' }
export const paymentStatusLabel: Record<PaymentStatus, string> = { menunggu: 'Menunggu verifikasi', diterima: 'Diterima', ditolak: 'Ditolak' }

/** Batas jatuh tempo pelunasan (pesanan sudah diproses, jadi tidak dibatalkan otomatis). */
export const PELUNASAN_HARI = 7

export const canDp = (harga: number, s: PaymentSettings) => harga >= s.minimalDp
/** DP dibulatkan ke ribuan terdekat. */
export const dpAmount = (harga: number, s: PaymentSettings) => Math.round((harga * s.dpPersen) / 100 / 1000) * 1000

/** Nominal yang harus ditransfer untuk tagihan aktif. Kode unik ditanggung toko (mengurangi nominal). */
export const amountDue = (inv: Invoice) => inv.nominalDasar - inv.kodeUnik

export const received = (pays: Payment[]) => pays.filter((p) => p.status === 'diterima').reduce((s, p) => s + (p.nominalDiterima ?? p.nominal), 0)

/** Tahap yang masih harus dibayar pelanggan, atau null bila tidak ada tagihan terbuka. */
export function openStage(o: Order): PaymentStage | null {
  if (!o.tagihan || o.hargaFinal === null || o.lunasPada || o.status === 'dibatalkan') return null
  if (o.tagihan.tahap === 'pelunasan') return ['diproses', 'dikirim'].includes(o.status) ? 'pelunasan' : null
  return o.status === 'menunggu_pembayaran' ? o.tagihan.tahap : null
}

export const isOverdue = (inv: Invoice, now = Date.now()) => new Date(inv.jatuhTempo).getTime() < now

export function remaining(iso: string, now = Date.now()) {
  const ms = new Date(iso).getTime() - now
  if (ms <= 0) return 'lewat jatuh tempo'
  const h = Math.floor(ms / 3600000), m = Math.floor((ms % 3600000) / 60000)
  return h >= 48 ? `${Math.floor(h / 24)} hari lagi` : `${h} jam ${m} menit lagi`
}
