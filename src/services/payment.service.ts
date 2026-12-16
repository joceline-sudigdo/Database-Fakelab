// Modul pembayaran internal: pengganti payment gateway yang bisa dijalankan mitra sendiri.
// Alur: tagihan (kode unik + jatuh tempo) → pelanggan transfer & unggah bukti → admin mencocokkan
// nominal dengan mutasi rekening → pesanan lanjut. Mendukung termin DP + pelunasan dan refund.
import { ApiError, mockRequest } from './api'
import { USE_API } from './http'
import { paymentApi } from './payment.api'
import { db } from '@/mock/db'
import { issueInvoice, mutateOrder, pushNote, pushStatus, sweepExpired } from './orderCore'
import { amountDue, canDp, openStage, received } from '@/utils/payment'
import type { Order, OrderStatus, Payment, PaymentAccount, PaymentSettings, PaymentTerm, Refund } from '@/types'

const ALLOWED = ['image/jpeg', 'image/png', 'application/pdf']

export interface PaymentRow extends Payment { customerNama: string; orderStatus: OrderStatus; akun?: PaymentAccount }

const findPayment = (id: string) => {
  const l = db.payments.get(); const p = l.find((x) => x.id === id)
  if (!p) throw new ApiError('Data pembayaran tidak ditemukan.', 404)
  return { l, p }
}
const refundedFor = (kode: string) => db.refunds.get().filter((r) => r.orderKode === kode).reduce((s, r) => s + r.jumlah, 0)

const mockPaymentService = {
  // ── Pelanggan ──────────────────────────────────────────────────────────────
  forOrder: (kode: string) => mockRequest(() => {
    sweepExpired()
    const payments = db.payments.get().filter((p) => p.orderKode === kode).sort((a, b) => b.dibuat.localeCompare(a.dibuat))
    return { orderDb: undefined as Partial<Order> | undefined, payments, refunds: db.refunds.get().filter((r) => r.orderKode === kode), accounts: db.paymentAccounts.get() as (PaymentAccount & { punyaQrisDinamis?: boolean })[], settings: db.paymentSettings.get() }
  }),

  /** Pelanggan memilih bayar penuh atau DP, selama belum ada pembayaran untuk tagihan ini. */
  setTerm: (kode: string, termin: PaymentTerm) => mockRequest<Order>(() => mutateOrder(kode, (o) => {
    if (o.status !== 'menunggu_pembayaran' || !o.tagihan) throw new ApiError('Termin hanya bisa diubah saat menunggu pembayaran.')
    if (termin === 'dp' && !canDp(o.hargaFinal ?? 0, db.paymentSettings.get())) throw new ApiError('Pesanan ini belum memenuhi minimal untuk pembayaran DP.')
    if (o.tagihan.termin === termin) return
    issueInvoice(o, { termin, tahap: termin === 'dp' ? 'dp' : 'lunas', keepNo: true })
  })),

  /** Pelanggan mengirim bukti. Nominal tidak diterima dari pelanggan: diambil dari tagihan aktif. */
  submit: (kode: string, p: { accountId: string; fileName: string; mime: string; size: number; dataUrl?: string; file?: File }) => mockRequest<Payment>(() => {
    sweepExpired()
    let created!: Payment
    mutateOrder(kode, (o) => {
      const tahap = openStage(o)
      if (!tahap || !o.tagihan) throw new ApiError(o.status === 'dibatalkan' ? 'Pesanan sudah dibatalkan.' : 'Tidak ada tagihan yang perlu dibayar.')
      if (db.payments.get().some((x) => x.orderKode === kode && x.status === 'menunggu')) throw new ApiError('Masih ada bukti yang sedang dicek admin.')
      const akun = db.paymentAccounts.get().find((a) => a.id === p.accountId && a.aktif)
      if (!akun) throw new ApiError('Pilih rekening tujuan yang tersedia.')
      if (!ALLOWED.includes(p.mime)) throw new ApiError('Format harus JPG, PNG, atau PDF.')
      if (p.size > 5 * 1024 * 1024) throw new ApiError('Ukuran maksimal 5 MB.')
      created = {
        id: crypto.randomUUID(), orderKode: kode, noInvoice: o.tagihan.no, tahap, nominal: amountDue(o.tagihan), accountId: akun.id,
        bukti: { fileName: p.fileName, mime: p.mime, dataUrl: p.dataUrl }, status: 'menunggu', dibuat: new Date().toISOString(),
      }
      db.payments.set([created, ...db.payments.get()])
      if (tahap === 'pelunasan') pushNote(o, `Bukti pelunasan diunggah (${o.tagihan.no})`)
      else pushStatus(o, 'menunggu_verifikasi', `Bukti ${tahap === 'dp' ? 'DP' : 'pembayaran'} diunggah (${o.tagihan.no})`)
    })
    return created
  }),

  // ── Admin ──────────────────────────────────────────────────────────────────
  list: () => mockRequest<PaymentRow[]>(() => {
    sweepExpired()
    const orders = db.orders.get(); const acc = db.paymentAccounts.get()
    return db.payments.get().map((p) => {
      const o = orders.find((x) => x.kode === p.orderKode)
      return { ...p, customerNama: o?.customerNama ?? '-', orderStatus: o?.status ?? 'dibatalkan', akun: acc.find((a) => a.id === p.accountId) }
    }).sort((a, b) => b.dibuat.localeCompare(a.dibuat))
  }),

  /** Ringkasan untuk kartu statistik halaman Pembayaran. */
  summary: () => mockRequest(() => {
    sweepExpired()
    const pays = db.payments.get(); const orders = db.orders.get(); const now = Date.now()
    const month = new Date().toISOString().slice(0, 7)
    const piutang = orders.filter((o) => openStage(o) === 'pelunasan').reduce((s, o) => s + amountDue(o.tagihan!), 0)
    const segera = orders.filter((o) => o.status === 'menunggu_pembayaran' && o.tagihan && new Date(o.tagihan.jatuhTempo).getTime() - now < 6 * 3600000)
    return {
      menunggu: pays.filter((p) => p.status === 'menunggu').length,
      diterimaBulanIni: received(pays.filter((p) => p.diprosesPada?.startsWith(month))),
      piutang, segeraJatuhTempo: segera.map((o) => ({ kode: o.kode, customerNama: o.customerNama, jatuhTempo: o.tagihan!.jatuhTempo })),
    }
  }),

  /** Verifikasi: admin mengisi nominal yang benar-benar masuk di mutasi rekening. */
  verify: (id: string, nominalDiterima: number, oleh: string, paksa = false) => mockRequest<Payment>(() => {
    const { l, p } = findPayment(id)
    if (p.status !== 'menunggu') throw new ApiError('Pembayaran ini sudah diproses.')
    if (!Number.isInteger(nominalDiterima) || nominalDiterima <= 0) throw new ApiError('Nominal diterima harus bilangan bulat positif.')
    if (nominalDiterima !== p.nominal && !paksa) throw new ApiError(`Nominal tidak cocok dengan tagihan (${p.nominal.toLocaleString('id-ID')}). Centang "terima walau beda nominal" jika sudah dicek.`)
    const now = new Date().toISOString()
    mutateOrder(p.orderKode, (o) => {
      if (o.status === 'dibatalkan') throw new ApiError('Pesanan sudah dibatalkan. Tolak bukti ini lalu catat refund bila perlu.')
      const beda = nominalDiterima !== p.nominal ? ` (nominal masuk ${nominalDiterima.toLocaleString('id-ID')})` : ''
      if (p.tahap === 'pelunasan') { o.lunasPada = now; pushNote(o, `Pelunasan diverifikasi${beda}`) }
      else {
        o.diverifikasiPada = now
        if (p.tahap === 'lunas') o.lunasPada = now
        pushStatus(o, 'diproses', `${p.tahap === 'dp' ? 'DP' : 'Pembayaran'} diverifikasi${beda}`)
        if (p.tahap === 'dp') issueInvoice(o, { tahap: 'pelunasan' })
      }
    })
    Object.assign(p, { status: 'diterima', nominalDiterima, diprosesPada: now, diprosesOleh: oleh }); db.payments.set(l)
    return p
  }),

  reject: (id: string, alasan: string, oleh: string) => mockRequest<Payment>(() => {
    const { l, p } = findPayment(id)
    if (p.status !== 'menunggu') throw new ApiError('Pembayaran ini sudah diproses.')
    if (!alasan.trim()) throw new ApiError('Alasan penolakan wajib diisi.')
    mutateOrder(p.orderKode, (o) => {
      if (p.tahap === 'pelunasan') pushNote(o, `Bukti pelunasan ditolak: ${alasan.trim()}`)
      else if (o.status === 'menunggu_verifikasi') {
        pushStatus(o, 'menunggu_pembayaran', `Bukti ditolak: ${alasan.trim()}`)
        issueInvoice(o) // jatuh tempo baru agar pelanggan sempat mengunggah ulang
      }
    })
    Object.assign(p, { status: 'ditolak', alasan: alasan.trim(), diprosesPada: new Date().toISOString(), diprosesOleh: oleh }); db.payments.set(l)
    return p
  }),

  extendDue: (kode: string, jam: number) => mockRequest<Order>(() => mutateOrder(kode, (o) => {
    if (o.status !== 'menunggu_pembayaran' || !o.tagihan) throw new ApiError('Hanya tagihan yang menunggu pembayaran yang bisa diperpanjang.')
    if (![6, 24, 48].includes(jam)) throw new ApiError('Pilihan perpanjangan tidak valid.')
    const base = Math.max(Date.now(), new Date(o.tagihan.jatuhTempo).getTime())
    o.tagihan.jatuhTempo = new Date(base + jam * 3600000).toISOString(); o.tagihan.diperpanjang++
    pushNote(o, `Jatuh tempo ${o.tagihan.no} diperpanjang ${jam} jam`)
  })),

  // ── Refund (pesanan batal setelah ada pembayaran masuk) ─────────────────────
  refunds: () => mockRequest<Refund[]>(() => [...db.refunds.get()].sort((a, b) => b.waktu.localeCompare(a.waktu))),
  refundable: (kode: string) => mockRequest(() => received(db.payments.get().filter((p) => p.orderKode === kode)) - refundedFor(kode)),
  addRefund: (kode: string, jumlah: number, alasan: string, oleh: string) => mockRequest<Refund>(() => {
    const o = db.orders.get().find((x) => x.kode === kode)
    if (!o) throw new ApiError('Pesanan tidak ditemukan.', 404)
    if (o.status !== 'dibatalkan') throw new ApiError('Refund hanya untuk pesanan yang dibatalkan.')
    const sisa = received(db.payments.get().filter((p) => p.orderKode === kode)) - refundedFor(kode)
    if (!Number.isInteger(jumlah) || jumlah <= 0) throw new ApiError('Jumlah refund harus bilangan bulat positif.')
    if (jumlah > sisa) throw new ApiError(`Refund melebihi dana yang bisa dikembalikan (${sisa.toLocaleString('id-ID')}).`)
    if (!alasan.trim()) throw new ApiError('Tulis alasan atau keterangan refund.')
    const r: Refund = { id: crypto.randomUUID(), orderKode: kode, jumlah, alasan: alasan.trim(), waktu: new Date().toISOString(), oleh }
    db.refunds.set([r, ...db.refunds.get()])
    mutateOrder(kode, (x) => pushNote(x, `Refund ${jumlah.toLocaleString('id-ID')} dicatat`))
    return r
  }),

  // ── Pengaturan (owner) ─────────────────────────────────────────────────────
  accounts: () => mockRequest<PaymentAccount[]>(() => db.paymentAccounts.get()),
  saveAccount: (a: PaymentAccount) => mockRequest(() => {
    if (!a.nama.trim() || !a.nomor.trim() || !a.atasNama.trim()) throw new ApiError('Nama kanal, nomor, dan atas nama wajib diisi.')
    if (a.metode === 'bank' && !/^\d{6,20}$/.test(a.nomor.trim())) throw new ApiError('Nomor rekening hanya angka (6–20 digit).')
    const l = db.paymentAccounts.get(); const i = l.findIndex((x) => x.id === a.id)
    const rec = { ...a, nama: a.nama.trim(), nomor: a.nomor.trim(), atasNama: a.atasNama.trim(), id: a.id || crypto.randomUUID() }
    if (i >= 0) l[i] = rec; else l.push(rec)
    if (!l.some((x) => x.aktif)) throw new ApiError('Minimal satu kanal pembayaran harus aktif.')
    db.paymentAccounts.set(l); return rec
  }),
  /** Kanal yang sudah pernah dipakai tidak dihapus (riwayat tetap utuh), hanya dinonaktifkan. */
  removeAccount: (id: string) => mockRequest(() => {
    const l = db.paymentAccounts.get()
    if (db.payments.get().some((p) => p.accountId === id)) throw new ApiError('Kanal ini sudah punya riwayat pembayaran. Nonaktifkan saja.')
    const rest = l.filter((a) => a.id !== id)
    if (!rest.some((a) => a.aktif)) throw new ApiError('Minimal satu kanal pembayaran harus aktif.')
    db.paymentAccounts.set(rest); return true
  }),
  settings: () => mockRequest<PaymentSettings>(() => db.paymentSettings.get()),
  saveSettings: (s: PaymentSettings) => mockRequest(() => {
    if (!Number.isInteger(s.batasBayarJam) || s.batasBayarJam < 1 || s.batasBayarJam > 168) throw new ApiError('Batas bayar 1–168 jam.')
    if (!Number.isInteger(s.dpPersen) || s.dpPersen < 10 || s.dpPersen > 90) throw new ApiError('Persentase DP 10–90%.')
    if (!Number.isInteger(s.minimalDp) || s.minimalDp < 0) throw new ApiError('Minimal pesanan untuk DP harus bilangan bulat ≥ 0.')
    db.paymentSettings.set(s); return true
  }),
}

// Mode mock tidak punya QRIS dinamis dan bukti disimpan sebagai data URL di localStorage.
const mockExtras = {
  qris: async (_kode: string, _accountId: string) => ({ payload: null as string | null, gambarUrl: null as string | null, nominalTagihan: 0, invoiceNo: '' }),
  proofUrl: async (id: string) => db.payments.get().find((p) => p.id === id)?.bukti.dataUrl ?? '',
}

/** Pilih implementasi: NEXT_PUBLIC_USE_API=true → backend + Supabase, selain itu mock localStorage. */
export const paymentService = USE_API ? paymentApi : { ...mockPaymentService, ...mockExtras }
