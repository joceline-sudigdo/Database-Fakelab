// Implementasi paymentService versi API (backend Express + Supabase). Bentuk data dipetakan ke tipe FE
// agar komponen yang sama dipakai di mode mock dan mode API. Perbedaan nama: DB memakai tahap 'penuh',
// FE memakai 'lunas'; id numerik di DB menjadi string di FE.
import { ApiError } from './api'
import { del, get, patch, post, put, uploadToSignedUrl } from './http'
import type { Invoice, Order, OrderStatus, Payment, PaymentAccount, PaymentSettings, PaymentStage, PaymentTerm, Refund } from '@/types'

type Row = Record<string, any>

const stage = (t: string): PaymentStage => (t === 'penuh' ? 'lunas' : (t as PaymentStage))

const toInvoice = (i: Row): Invoice => ({
  no: i.no,
  termin: i.tahap === 'penuh' ? 'lunas' : 'dp',
  tahap: stage(i.tahap),
  nominalDasar: i.nominalDasar,
  kodeUnik: i.kodeUnik,
  dibuat: i.dibuatPada,
  jatuhTempo: i.jatuhTempo,
  diperpanjang: i.diperpanjang,
})

const toPayment = (p: Row, orderKode: string): Payment => ({
  id: String(p.id),
  orderKode,
  noInvoice: p.invoiceNo,
  tahap: stage(p.tahap),
  nominal: p.nominalTagihan,
  accountId: String(p.accountId),
  bukti: { fileName: p.buktiNama, mime: p.buktiMime },
  status: p.status,
  dibuat: p.diajukanPada,
  nominalDiterima: p.nominalDiterima ?? undefined,
  diprosesPada: p.diprosesPada ?? undefined,
  diprosesOleh: p.diprosesOlehNama ?? undefined,
  alasan: p.alasan ?? undefined,
})

const toAccount = (a: Row): PaymentAccount & { punyaQrisDinamis?: boolean; qrisPayload?: string | null } => ({
  id: String(a.id),
  metode: a.metode,
  nama: a.nama,
  nomor: a.nomor ?? '',
  atasNama: a.atasNama ?? '',
  aktif: a.aktif ?? true,
  gambar: a.gambarUrl ?? undefined,
  punyaQrisDinamis: a.punyaQrisDinamis ?? Boolean(a.qrisPayload),
  qrisPayload: a.qrisPayload,
})

const toRefund = (r: Row, orderKode: string): Refund => ({
  id: String(r.id), orderKode: r.orderKode ?? orderKode, jumlah: r.jumlah, alasan: r.alasan, waktu: r.waktu, oleh: r.dibuatOlehNama ?? '-',
})

const enc = encodeURIComponent

/** Data pembayaran satu pesanan + potongan Order dari DB (status, total, tagihan aktif, lunas). */
async function forOrder(kode: string) {
  const d = await get<Row>(`/orders/${enc(kode)}/invoice`)
  const accounts = (await get<Row[]>('/payment-accounts')).map(toAccount)
  // Tagihan yang ditampilkan: yang terbuka; bila tidak ada, yang terakhir (untuk kwitansi).
  const inv: Row | undefined = d.tagihanTerbuka ?? d.tagihan[d.tagihan.length - 1]
  const invoice = inv ? toInvoice(inv) : undefined
  // Termin pesanan ditentukan tahap pertama (penuh/dp), bukan tagihan pelunasan.
  if (invoice) invoice.termin = d.tagihan.some((i: Row) => i.tahap === 'dp') ? 'dp' : 'lunas'
  const order: Partial<Order> = {
    status: d.order.status as OrderStatus,
    hargaFinal: d.order.total,
    tagihan: invoice,
    lunasPada: d.order.lunasPada ?? undefined,
  }
  const s = d.pengaturan
  return {
    orderDb: order,
    payments: (d.pembayaran as Row[]).map((p) => toPayment(p, kode)),
    refunds: (d.refund as Row[]).map((r) => toRefund(r, kode)),
    accounts,
    settings: { batasBayarJam: s.batasBayarJam, dpPersen: s.dpPersen, minimalDp: s.minimalDp } as PaymentSettings,
  }
}

export const paymentApi = {
  forOrder,

  setTerm: async (kode: string, termin: PaymentTerm) => {
    await patch(`/orders/${enc(kode)}/invoice/term`, { termin: termin === 'lunas' ? 'penuh' : 'dp' })
    return (await forOrder(kode)).orderDb as Order
  },

  /** QRIS dinamis untuk tagihan terbuka (null = kanal hanya punya gambar statis). */
  qris: (kode: string, accountId: string) =>
    get<{ payload: string | null; gambarUrl: string | null; nominalTagihan: number; invoiceNo: string }>(
      `/orders/${enc(kode)}/invoice/qris?account_id=${enc(accountId)}`),

  /** Unggah bukti: minta signed URL → unggah langsung ke Supabase Storage → catat pembayaran. */
  submit: async (kode: string, p: { accountId: string; fileName: string; mime: string; size: number; dataUrl?: string; file?: File }) => {
    if (!p.file) throw new ApiError('File bukti tidak terbaca. Pilih ulang file.')
    const up = await post<{ path: string; signedUrl: string }>(`/orders/${enc(kode)}/payments/upload-url`,
      { fileName: p.fileName, mime: p.mime, size: p.size })
    await uploadToSignedUrl(up.signedUrl, p.file)
    await post(`/orders/${enc(kode)}/payments`, { accountId: Number(p.accountId), path: up.path, fileName: p.fileName, mime: p.mime })
    return (await forOrder(kode)).payments[0]
  },

  /** Tautan baca bukti (berlaku 5 menit). */
  proofUrl: (paymentId: string) => get<{ url: string }>(`/payments/${enc(paymentId)}/proof`).then((r) => r.url),

  // ── Admin ──────────────────────────────────────────────────────────────────
  list: async () => {
    const rows = await get<Row[]>('/admin/payments')
    return rows.map((r) => ({
      ...toPayment(r, r.orderKode),
      customerNama: r.pelanggan as string,
      orderStatus: r.orderStatus as OrderStatus,
      akun: { id: String(r.accountId), metode: r.kanalMetode, nama: r.kanal, nomor: '', atasNama: '', aktif: true } as PaymentAccount,
    }))
  },

  summary: async () => {
    const s = await get<Row>('/admin/payments/summary')
    return {
      menunggu: s.antrean as number,
      diterimaBulanIni: s.diterimaBulanIni as number,
      piutang: s.piutang as number,
      segeraJatuhTempo: s.segeraJatuhTempo as { kode: string; customerNama: string; jatuhTempo: string }[],
    }
  },

  verify: async (id: string, nominalDiterima: number, _oleh: string, paksa = false) => {
    await patch(`/admin/payments/${enc(id)}/verify`, {
      nominalDiterima, paksa, catatan: paksa ? 'Diterima walau beda nominal (sudah dicek admin)' : undefined,
    })
    return { id } as unknown as Payment
  },

  reject: async (id: string, alasan: string) => {
    await patch(`/admin/payments/${enc(id)}/reject`, { alasan })
    return { id } as unknown as Payment
  },

  extendDue: async (kode: string, jam: number) => {
    const d = await get<Row>(`/orders/${enc(kode)}/invoice`)
    if (!d.tagihanTerbuka) throw new ApiError('Tidak ada tagihan terbuka untuk diperpanjang.')
    await patch(`/admin/invoices/${enc(d.tagihanTerbuka.no)}/extend`, { jam })
    return (await forOrder(kode)).orderDb as Order
  },

  // ── Refund (owner) ─────────────────────────────────────────────────────────
  refunds: async () => (await get<Row[]>('/owner/refunds')).map((r) => toRefund(r, r.orderKode)),
  refundable: async (kode: string) => {
    const d = await get<Row>(`/orders/${enc(kode)}/invoice`)
    return (d.ringkasan?.totalDiterima ?? 0) - (d.ringkasan?.totalRefund ?? 0)
  },
  addRefund: async (kode: string, jumlah: number, alasan: string) => {
    const r = await post<Row>('/owner/refunds', { orderKode: kode, jumlah, alasan })
    return { id: String(r.id), orderKode: kode, jumlah, alasan, waktu: r.waktu, oleh: '' } as Refund
  },

  // ── Pengaturan (owner) ─────────────────────────────────────────────────────
  accounts: async () => (await get<Row[]>('/owner/payment-accounts')).map(toAccount),
  saveAccount: async (a: PaymentAccount) => {
    let gambarUrl = a.gambar
    // Gambar QRIS baru (data URL dari form) diunggah ke bucket publik payment-qris
    if (a.gambar?.startsWith('data:')) {
      if (!a.id) throw new ApiError('Simpan kanal dulu, lalu unggah gambar QRIS.')
      const blob = await (await fetch(a.gambar)).blob()
      const up = await post<{ signedUrl: string; publicUrl: string }>(`/owner/payment-accounts/${enc(a.id)}/image-upload-url`,
        { mime: blob.type === 'image/png' ? 'image/png' : 'image/jpeg' })
      await uploadToSignedUrl(up.signedUrl, blob)
      gambarUrl = up.publicUrl
    }
    const body = { metode: a.metode, nama: a.nama.trim(), nomor: a.nomor.trim() || null, atasNama: a.atasNama.trim() || null,
                   gambarUrl: gambarUrl ?? null, aktif: a.aktif }
    return toAccount(a.id ? await patch<Row>(`/owner/payment-accounts/${enc(a.id)}`, body) : await post<Row>('/owner/payment-accounts', body))
  },
  removeAccount: async (id: string) => { await del(`/owner/payment-accounts/${enc(id)}`); return true },
  settings: async () => {
    const s = await get<Row>('/owner/payment-settings')
    return { batasBayarJam: s.batasBayarJam, dpPersen: s.dpPersen, minimalDp: s.minimalDp } as PaymentSettings
  },
  saveSettings: async (s: PaymentSettings) => { await put('/owner/payment-settings', s); return true },
}
