import { apiFetch, ApiError } from './api'
import { orderService } from './order.service'
import { paymentService } from './payment.service'
import { catalogService } from './catalog.service'
import { stockApi } from './stock.api'
import { financeApi } from './finance.api'
import { jktDate } from '@/utils/format'
import type { Expense, Order, Product, ProductCategory } from '@/types'

const inRange = (iso: string, from?: string, to?: string) => {
  const d = jktDate(iso)
  return (!from || d >= from) && (!to || d <= to)
}
const count = (l: Order[], ...s: Order['status'][]) => l.filter((o) => s.includes(o.status)).length

export interface Tx {
  id: string
  tanggal: string
  jenis: 'pemasukan' | 'pengeluaran'
  deskripsi: string
  jumlah: number
  refund?: boolean
  /** Pengeluaran dari pembelian bahan: tidak bisa dihapus dari halaman Keuangan. */
  terkunci?: boolean
}

interface ApiExpense {
  id: number
  tanggal: string
  deskripsi: string
  jumlah: number
}

const mapExpense = (e: ApiExpense): Expense => ({
  id: String(e.id),
  tanggal: typeof e.tanggal === 'string' ? e.tanggal.slice(0, 10) : String(e.tanggal),
  deskripsi: e.deskripsi,
  jumlah: e.jumlah,
})

const baseDashboardService = {
  customer: async (userId: string) => {
    const l = await orderService.list({ userId })
    return {
      total: l.length,
      pending: count(l, 'pending', 'perlu_klarifikasi'),
      menungguBayar: count(l, 'menunggu_pembayaran'),
      diproses: count(l, 'diproses', 'dikirim'),
      terbaru: [...l].sort((a, b) => b.tanggal.localeCompare(a.tanggal)).slice(0, 5),
    }
  },

  admin: async () => {
    const [l, payments, menipis, habis] = await Promise.all([
      orderService.list(),
      paymentService.list().catch(() => []),
      stockApi.materials({ status: 'menipis' }).catch(() => []),
      stockApi.materials({ status: 'habis' }).catch(() => []),
    ])
    const stokRendah: Product[] = [...habis, ...menipis].map((m) => ({
        id: String(m.id),
        nama: m.nama,
        kategori: 'tshirt',
        deskripsi: '',
        hargaDasar: 0,
        minimalOrder: 1,
        estimasiProduksiHari: 0,
        gambar: '',
        modelUrl: '',
        stok: m.available,
        stokMinimum: m.stokMinimum,
      }))
    return {
      pending: count(l, 'pending'),
      klarifikasi: count(l, 'perlu_klarifikasi'),
      verifikasi: payments.filter((p) => p.status === 'menunggu').length,
      diproses: count(l, 'diproses'),
      dikirim: count(l, 'dikirim'),
      stokRendah,
    }
  },

  finance: async (from?: string, to?: string, by: 'hari' | 'bulan' = 'bulan') => {
    const [payments, expensesRaw, refunds] = await Promise.all([
      paymentService.list(),
      apiFetch<ApiExpense[]>('/owner/expenses'),
      paymentService.refunds(),
    ])
    const tahap = { lunas: 'Pembayaran', dp: 'DP', pelunasan: 'Pelunasan' } as const
    const income: Tx[] = payments
      .filter((p) => p.status === 'diterima' && p.diprosesPada && inRange(p.diprosesPada, from, to))
      .map((p) => ({
        id: p.id,
        tanggal: p.diprosesPada!,
        jenis: 'pemasukan',
        deskripsi: `${tahap[p.tahap]} ${p.orderKode} (${p.noInvoice})`,
        jumlah: p.nominalDiterima ?? p.nominal,
      }))
    const exp: Tx[] = [
      ...expensesRaw
        .map(mapExpense)
        .filter((e) => inRange(e.tanggal, from, to))
        .map((e): Tx => ({ id: e.id, tanggal: e.tanggal, jenis: 'pengeluaran', deskripsi: e.deskripsi, jumlah: e.jumlah })),
      ...refunds
        .filter((r) => inRange(r.waktu, from, to))
        .map((r): Tx => ({ id: r.id, tanggal: r.waktu, jenis: 'pengeluaran', deskripsi: `Refund ${r.orderKode}`, jumlah: r.jumlah, refund: true })),
    ]
    const tx = [...income, ...exp].sort((a, b) => b.tanggal.localeCompare(a.tanggal))
    const series = new Map<string, { in: number; out: number }>()
    tx.forEach((t) => {
      const k = jktDate(t.tanggal).slice(0, by === 'bulan' ? 7 : 10)
      const s = series.get(k) ?? { in: 0, out: 0 }
      if (t.jenis === 'pemasukan') s.in += t.jumlah
      else s.out += t.jumlah
      series.set(k, s)
    })
    const sumIn = income.reduce((a, b) => a + b.jumlah, 0)
    const sumOut = exp.reduce((a, b) => a + b.jumlah, 0)
    return {
      income: sumIn,
      expense: sumOut,
      profit: sumIn - sumOut,
      tx,
      series: [...series.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([k, v]) => ({ key: k, ...v })),
    }
  },

  expenses: async (): Promise<Expense[]> => {
    const rows = await apiFetch<ApiExpense[]>('/owner/expenses')
    return rows.map(mapExpense)
  },

  addExpense: async (e: Omit<Expense, 'id'>): Promise<boolean> => {
    if (!e.deskripsi.trim() || !Number.isInteger(e.jumlah) || e.jumlah <= 0 || !e.tanggal) {
      throw new ApiError('Isi tanggal, deskripsi, dan jumlah (bilangan bulat positif).')
    }
    await apiFetch('/owner/expenses', {
      method: 'POST',
      body: JSON.stringify({ tanggal: e.tanggal.slice(0, 10), deskripsi: e.deskripsi.trim(), jumlah: e.jumlah }),
    })
    return true
  },

  removeExpense: async (id: string): Promise<boolean> => {
    await apiFetch(`/owner/expenses/${encodeURIComponent(id)}`, { method: 'DELETE' })
    return true
  },

  sales: async (from?: string, to?: string) => {
    const [allOrders, prods] = await Promise.all([orderService.list(), catalogService.list()])
    const orders = allOrders.filter(
      (o) => o.diverifikasiPada && o.status !== 'dibatalkan' && inRange(o.diverifikasiPada, from, to),
    )
    const byProduct = new Map<string, { qty: number; total: number }>()
    const byCat = new Map<ProductCategory, { qty: number; total: number }>()
    const byMonth = new Map<string, { qty: number; total: number; orders: number }>()
    const add = <K,>(m: Map<K, { qty: number; total: number }>, k: K, q: number, t: number) => {
      const c = m.get(k) ?? { qty: 0, total: 0 }
      c.qty += q
      c.total += t
      m.set(k, c)
    }
    orders.forEach((o) => {
      const sum = o.items.reduce((s, i) => s + i.estimate.estimatedTotal, 0) || 1
      const mk = jktDate(o.diverifikasiPada!).slice(0, 7)
      const mc = byMonth.get(mk) ?? { qty: 0, total: 0, orders: 0 }
      mc.orders++
      o.items.forEach((i) => {
        const share = ((o.hargaFinal ?? 0) * i.estimate.estimatedTotal) / sum
        const p = prods.find((x) => x.id === i.config.productId)
        add(byProduct, p?.nama ?? i.config.productId, i.estimate.quantity, share)
        if (p) add(byCat, p.kategori, i.estimate.quantity, share)
        mc.qty += i.estimate.quantity
        mc.total += share
      })
      byMonth.set(mk, mc)
    })
    const arr = <K,>(m: Map<K, { qty: number; total: number }>) =>
      [...m.entries()].map(([k, v]) => ({ key: k, ...v })).sort((a, b) => b.total - a.total)
    return {
      totalOrders: orders.length,
      byProduct: arr(byProduct),
      byCategory: arr(byCat),
      byMonth: [...byMonth.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([k, v]) => ({ key: k, ...v })),
    }
  },
}

/**
 * Keuangan owner memakai laporan kas dari database (/owner/reports/cash, view v_cash_daily):
 * kas masuk terverifikasi, refund, pengeluaran manual, dan pembelian bahan dalam satu sumber.
 */
export const dashboardService = { ...baseDashboardService, ...financeApi }
