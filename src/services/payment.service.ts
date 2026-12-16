import { apiFetch, ApiError } from './api'
import { mapApiOrder, type ApiOrderRaw } from './order.service'
import type {
  Order,
  OrderStatus,
  Payment,
  PaymentAccount,
  PaymentMethod,
  PaymentSettings,
  PaymentStage,
  PaymentStatus,
  PaymentTerm,
  Refund,
} from '@/types'

export interface PaymentRow extends Payment {
  customerNama: string
  orderStatus: OrderStatus
  akun?: PaymentAccount
}

interface ApiPaymentAccount {
  id: number
  metode: PaymentMethod
  nama: string
  nomor: string | null
  atas_nama: string | null
  gambar_url: string | null
  aktif?: boolean
}

interface ApiPayment {
  id: number
  invoice_id: number
  account_id: number
  bukti_url: string
  bukti_nama: string
  bukti_mime: string
  status: PaymentStatus
  nominal_diterima: number | null
  alasan: string | null
  diajukan_pada: string
  diproses_pada: string | null
  users?: { id: number; nama: string } | null
  payment_accounts?: ApiPaymentAccount
  invoices?: {
    no: string
    tahap: 'penuh' | 'dp' | 'pelunasan'
    nominal_dasar: number
    kode_unik: number
    nominal_tagihan: number | null
    orders?: { kode: string; status: OrderStatus; users?: { nama: string } }
  }
}

interface ApiRefund {
  id: number
  order_id: number
  jumlah: number
  alasan: string
  tujuan: string
  waktu: string
  users?: { nama: string } | null
}

const mapStage = (t: 'penuh' | 'dp' | 'pelunasan'): PaymentStage => (t === 'penuh' ? 'lunas' : t)

const mapAccount = (a: ApiPaymentAccount): PaymentAccount => ({
  id: String(a.id),
  metode: a.metode,
  nama: a.nama,
  nomor: a.nomor ?? '',
  atasNama: a.atas_nama ?? '',
  aktif: a.aktif ?? true,
  gambar: a.gambar_url ?? undefined,
})

const mapPayment = (p: ApiPayment, fallbackKode = '', fallbackInvNo = '', fallbackTahap: PaymentStage = 'lunas', fallbackNominal = 0): Payment => {
  const inv = p.invoices
  const nominal = inv ? (inv.nominal_tagihan ?? inv.nominal_dasar - inv.kode_unik) : fallbackNominal
  return {
    id: String(p.id),
    orderKode: inv?.orders?.kode ?? fallbackKode,
    noInvoice: inv?.no ?? fallbackInvNo,
    tahap: inv ? mapStage(inv.tahap) : fallbackTahap,
    nominal,
    accountId: String(p.account_id),
    bukti: { fileName: p.bukti_nama, mime: p.bukti_mime, dataUrl: p.bukti_url },
    status: p.status,
    dibuat: p.diajukan_pada,
    nominalDiterima: p.nominal_diterima ?? undefined,
    diprosesPada: p.diproses_pada ?? undefined,
    diprosesOleh: p.users?.nama ?? undefined,
    alasan: p.alasan ?? undefined,
  }
}

async function dataUrlToBlob(dataUrl: string, mime: string): Promise<Blob> {
  const res = await fetch(dataUrl)
  const blob = await res.blob()
  return blob.type ? blob : new Blob([blob], { type: mime })
}

export const paymentService = {
  // ── Pelanggan ──────────────────────────────────────────────────────────────
  forOrder: async (kode: string) => {
    const [summaryData, accountsData] = await Promise.all([
      apiFetch<{
        invoices: Array<{
          no: string
          tahap: 'penuh' | 'dp' | 'pelunasan'
          nominal_dasar: number
          kode_unik: number
          nominal_tagihan: number | null
          payments: ApiPayment[]
        }>
        refunds: ApiRefund[]
        accounts: ApiPaymentAccount[]
      }>(`/orders/${encodeURIComponent(kode)}/payment-summary`),
      apiFetch<{ accounts: ApiPaymentAccount[]; settings: { batas_bayar_jam: number; dp_persen: number; minimal_dp: number } }>(
        '/payment-accounts',
      ),
    ])

    const payments: Payment[] = []
    for (const inv of summaryData.invoices ?? []) {
      const nom = inv.nominal_tagihan ?? inv.nominal_dasar - inv.kode_unik
      for (const p of inv.payments ?? []) {
        payments.push(mapPayment(p, kode, inv.no, mapStage(inv.tahap), nom))
      }
    }
    payments.sort((a, b) => b.dibuat.localeCompare(a.dibuat))

    const refunds: Refund[] = (summaryData.refunds ?? []).map((r) => ({
      id: String(r.id),
      orderKode: kode,
      jumlah: r.jumlah,
      alasan: r.alasan,
      waktu: r.waktu,
      oleh: r.users?.nama ?? 'Admin',
    }))

    return {
      payments,
      refunds,
      accounts: (accountsData.accounts ?? []).map(mapAccount),
      settings: {
        batasBayarJam: accountsData.settings.batas_bayar_jam,
        dpPersen: accountsData.settings.dp_persen,
        minimalDp: accountsData.settings.minimal_dp,
      } satisfies PaymentSettings,
    }
  },

  setTerm: async (kode: string, termin: PaymentTerm): Promise<Order> => {
    const updated = await apiFetch<ApiOrderRaw>(`/orders/${encodeURIComponent(kode)}/payment-term`, {
      method: 'PATCH',
      body: JSON.stringify({ termin: termin === 'lunas' ? 'penuh' : 'dp' }),
    })
    return mapApiOrder(updated)
  },

  submit: async (
    kode: string,
    p: { accountId: string; fileName: string; mime: string; size: number; dataUrl?: string },
  ): Promise<Payment> => {
    const form = new FormData()
    const blob = p.dataUrl
      ? await dataUrlToBlob(p.dataUrl, p.mime)
      : new Blob(['bukti'], { type: p.mime || 'image/png' })
    form.append('file', blob, p.fileName || 'bukti.png')
    if (p.accountId) form.append('account_id', p.accountId)

    const res = await apiFetch<{ payment: ApiPayment; order: ApiOrderRaw }>(
      `/orders/${encodeURIComponent(kode)}/payment-proof`,
      { method: 'POST', body: form },
    )
    const inv = res.order.invoices?.find((i) => i.status === 'terbuka') ?? res.order.invoices?.[0]
    const nom = inv ? (inv.nominal_tagihan ?? inv.nominal_dasar - inv.kode_unik) : 0
    return mapPayment(res.payment, kode, inv?.no ?? '', inv ? mapStage(inv.tahap) : 'lunas', nom)
  },

  // ── Admin ──────────────────────────────────────────────────────────────────
  list: async (): Promise<PaymentRow[]> => {
    const rows = await apiFetch<ApiPayment[]>('/admin/payments')
    return rows.map((p) => ({
      ...mapPayment(p),
      customerNama: p.invoices?.orders?.users?.nama ?? '-',
      orderStatus: p.invoices?.orders?.status ?? 'dibatalkan',
      akun: p.payment_accounts ? mapAccount(p.payment_accounts) : undefined,
    }))
  },

  summary: async () => {
    const [payments, receivables, orders] = await Promise.all([
      paymentService.list(),
      apiFetch<Array<{ sisa: number }>>('/admin/payments/receivables'),
      apiFetch<ApiOrderRaw[]>('/admin/orders?status=menunggu_pembayaran'),
    ])
    const month = new Date().toISOString().slice(0, 7)
    const now = Date.now()
    const diterimaBulanIni = payments
      .filter((p) => p.status === 'diterima' && p.diprosesPada?.startsWith(month))
      .reduce((s, p) => s + (p.nominalDiterima ?? p.nominal), 0)
    const piutang = receivables.reduce((s, r) => s + Number(r.sisa), 0)
    const segeraJatuhTempo = orders
      .map((o) => {
        const inv = o.invoices?.find((i) => i.status === 'terbuka')
        return inv ? { kode: o.kode, customerNama: o.users?.nama ?? '-', jatuhTempo: inv.jatuh_tempo } : null
      })
      .filter((x): x is { kode: string; customerNama: string; jatuhTempo: string } =>
        Boolean(x && new Date(x.jatuhTempo).getTime() - now < 6 * 3600000),
      )

    return {
      menunggu: payments.filter((p) => p.status === 'menunggu').length,
      diterimaBulanIni,
      piutang,
      segeraJatuhTempo,
    }
  },

  verify: async (id: string, nominalDiterima: number, _oleh: string, paksa = false): Promise<Payment> => {
    await apiFetch(`/admin/payments/${encodeURIComponent(id)}/verify`, {
      method: 'PATCH',
      body: JSON.stringify({
        status: 'diterima',
        nominal_diterima: nominalDiterima,
        paksa,
        catatan: paksa ? 'Diterima dengan selisih nominal' : undefined,
      }),
    })
    const all = await paymentService.list()
    const updated = all.find((x) => x.id === id)
    if (!updated) throw new ApiError('Pembayaran tidak ditemukan.', 404)
    return updated
  },

  reject: async (id: string, alasan: string, _oleh: string): Promise<Payment> => {
    await apiFetch(`/admin/payments/${encodeURIComponent(id)}/verify`, {
      method: 'PATCH',
      body: JSON.stringify({ status: 'ditolak', alasan: alasan.trim() }),
    })
    const all = await paymentService.list()
    const updated = all.find((x) => x.id === id)
    if (!updated) throw new ApiError('Pembayaran tidak ditemukan.', 404)
    return updated
  },

  extendDue: async (kode: string, jam: number): Promise<Order> => {
    const orderRaw = await apiFetch<ApiOrderRaw>(`/orders/${encodeURIComponent(kode)}`)
    const openInv = orderRaw.invoices?.find((i) => i.status === 'terbuka')
    if (!openInv) throw new ApiError('Tidak ada tagihan terbuka untuk diperpanjang.')
    await apiFetch(`/admin/invoices/${encodeURIComponent(openInv.no)}/extend`, {
      method: 'POST',
      body: JSON.stringify({ jam }),
    })
    const updated = await apiFetch<ApiOrderRaw>(`/orders/${encodeURIComponent(kode)}`)
    return mapApiOrder(updated)
  },

  // ── Refund ─────────────────────────────────────────────────────────────────
  refunds: async (): Promise<Refund[]> => {
    const orders = await apiFetch<Array<ApiOrderRaw & { refunds?: ApiRefund[] }>>('/admin/orders')
    const out: Refund[] = []
    for (const o of orders) {
      for (const r of o.refunds ?? []) {
        out.push({
          id: String(r.id),
          orderKode: o.kode,
          jumlah: r.jumlah,
          alasan: r.alasan,
          waktu: r.waktu,
          oleh: r.users?.nama ?? 'Admin',
        })
      }
    }
    return out.sort((a, b) => b.waktu.localeCompare(a.waktu))
  },

  refundable: async (kode: string): Promise<number> => {
    const data = await apiFetch<{ summary: { total_diterima: number; total_refund: number } | null }>(
      `/orders/${encodeURIComponent(kode)}/payment-summary`,
    )
    if (!data.summary) return 0
    return Math.max(0, data.summary.total_diterima - data.summary.total_refund)
  },

  addRefund: async (kode: string, jumlah: number, alasan: string, _oleh: string): Promise<Refund> => {
    const created = await apiFetch<ApiRefund>(`/admin/orders/${encodeURIComponent(kode)}/refunds`, {
      method: 'POST',
      body: JSON.stringify({ jumlah, alasan: alasan.trim(), tujuan: 'Rekening pelanggan' }),
    })
    return {
      id: String(created.id),
      orderKode: kode,
      jumlah: created.jumlah,
      alasan: created.alasan,
      waktu: created.waktu,
      oleh: 'Admin',
    }
  },

  // ── Pengaturan (owner) ─────────────────────────────────────────────────────
  accounts: async (): Promise<PaymentAccount[]> => {
    try {
      const rows = await apiFetch<ApiPaymentAccount[]>('/admin/payment-accounts')
      return rows.map(mapAccount)
    } catch {
      const pub = await apiFetch<{ accounts: ApiPaymentAccount[] }>('/payment-accounts')
      return pub.accounts.map(mapAccount)
    }
  },

  saveAccount: async (a: PaymentAccount): Promise<PaymentAccount> => {
    const payload = {
      metode: a.metode,
      nama: a.nama.trim(),
      nomor: a.nomor.trim() || null,
      atas_nama: a.atasNama.trim() || null,
      gambar_url: a.gambar || null,
      aktif: a.aktif,
    }
    const numId = Number(a.id)
    const saved =
      a.id && Number.isInteger(numId) && numId > 0
        ? await apiFetch<ApiPaymentAccount>(`/admin/payment-accounts/${numId}`, {
            method: 'PATCH',
            body: JSON.stringify(payload),
          })
        : await apiFetch<ApiPaymentAccount>('/admin/payment-accounts', {
            method: 'POST',
            body: JSON.stringify(payload),
          })
    return mapAccount(saved)
  },

  removeAccount: async (id: string): Promise<boolean> => {
    await apiFetch(`/admin/payment-accounts/${encodeURIComponent(id)}`, { method: 'DELETE' })
    return true
  },

  settings: async (): Promise<PaymentSettings> => {
    const data = await apiFetch<{ settings: { batas_bayar_jam: number; dp_persen: number; minimal_dp: number } }>(
      '/payment-accounts',
    )
    return {
      batasBayarJam: data.settings.batas_bayar_jam,
      dpPersen: data.settings.dp_persen,
      minimalDp: data.settings.minimal_dp,
    }
  },

  saveSettings: async (s: PaymentSettings): Promise<boolean> => {
    await apiFetch('/admin/settings', {
      method: 'PATCH',
      body: JSON.stringify({
        batas_bayar_jam: String(s.batasBayarJam),
        dp_persen: String(s.dpPersen),
        minimal_dp: String(s.minimalDp),
      }),
    })
    return true
  },
}
