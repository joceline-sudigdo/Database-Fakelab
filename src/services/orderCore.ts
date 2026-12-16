// Operasi inti pesanan yang dipakai bersama order.service dan payment.service.
// Di backend kelak: penerbitan tagihan = INSERT ke tabel invoices di dalam transaksi yang sama
// dengan UPDATE status pesanan; kedaluwarsa = job terjadwal (cron / pg_cron) tiap beberapa menit.
import { ApiError } from './api'
import { db } from '@/mock/db'
import { canDp, dpAmount, isOverdue, PELUNASAN_HARI } from '@/utils/payment'
import type { Order, OrderStatus, PaymentStage, PaymentTerm } from '@/types'

export function mutateOrder(kode: string, fn: (o: Order) => void): Order {
  const l = db.orders.get(); const o = l.find((x) => x.kode === kode)
  if (!o) throw new ApiError('Pesanan tidak ditemukan.', 404)
  fn(o); db.orders.set(l); return o
}

export const pushStatus = (o: Order, status: OrderStatus, catatan?: string) => {
  o.status = status; o.riwayat.push({ status, waktu: new Date().toISOString(), catatan })
}
/** Catatan di riwayat tanpa mengubah status (mis. pelunasan diterima saat produksi). */
export const pushNote = (o: Order, catatan: string) => { o.riwayat.push({ status: o.status, waktu: new Date().toISOString(), catatan }) }

/** Nomor invoice berurutan per bulan: INV-YYMM-0001. */
function newInvoiceNo(): string {
  const d = new Date(); const ym = `${String(d.getFullYear()).slice(2)}${String(d.getMonth() + 1).padStart(2, '0')}`
  const prefix = `INV-${ym}-`
  const used = [...db.orders.get().map((o) => o.tagihan?.no), ...db.payments.get().map((p) => p.noInvoice)]
    .filter((n): n is string => !!n && n.startsWith(prefix)).map((n) => Number(n.slice(prefix.length)))
  return prefix + String(Math.max(0, ...used) + 1).padStart(4, '0')
}

/** Menerbitkan (atau memperbarui) tagihan pesanan. Tanpa `tahap`, dipakai tahap awal sesuai termin. */
export function issueInvoice(o: Order, opt: { tahap?: PaymentStage; termin?: PaymentTerm; keepNo?: boolean } = {}) {
  if (o.hargaFinal === null) throw new ApiError('Harga final belum ditetapkan.')
  const s = db.paymentSettings.get()
  let termin = opt.termin ?? o.tagihan?.termin ?? 'lunas'
  if (termin === 'dp' && !canDp(o.hargaFinal, s)) termin = 'lunas'
  const tahap = opt.tahap ?? (termin === 'dp' ? 'dp' : 'lunas')
  const nominalDasar = tahap === 'lunas' ? o.hargaFinal
    : tahap === 'dp' ? dpAmount(o.hargaFinal, s)
    : o.hargaFinal - (o.tagihan?.tahap === 'dp' ? o.tagihan.nominalDasar : dpAmount(o.hargaFinal, s))
  const now = Date.now()
  const jam = tahap === 'pelunasan' ? PELUNASAN_HARI * 24 : s.batasBayarJam
  // Ganti termin sebelum membayar tetap memakai nomor invoice yang sama.
  const sameStage = !!o.tagihan && (o.tagihan.tahap === tahap || !!opt.keepNo)
  o.tagihan = {
    no: sameStage ? o.tagihan!.no : newInvoiceNo(), termin, tahap, nominalDasar,
    // Kode unik 1–499 memudahkan mencocokkan mutasi rekening dengan tagihan.
    kodeUnik: Math.min(1 + Math.floor(Math.random() * 499), Math.max(nominalDasar - 1, 0)),
    // Ganti termin tidak boleh memperpanjang batas bayar.
    dibuat: opt.keepNo && o.tagihan ? o.tagihan.dibuat : new Date(now).toISOString(),
    jatuhTempo: opt.keepNo && o.tagihan ? o.tagihan.jatuhTempo : new Date(now + jam * 3600000).toISOString(),
    diperpanjang: sameStage ? o.tagihan!.diperpanjang : 0,
  }
}

/** Membatalkan pesanan yang tagihannya lewat jatuh tempo. Dipanggil sebelum membaca data pesanan. */
export function sweepExpired() {
  const l = db.orders.get(); let changed = false
  for (const o of l) {
    if (o.status === 'menunggu_pembayaran' && o.tagihan && isOverdue(o.tagihan)) {
      pushStatus(o, 'dibatalkan', `Tagihan ${o.tagihan.no} kedaluwarsa (dibatalkan otomatis)`); changed = true
    }
  }
  if (changed) db.orders.set(l)
}
