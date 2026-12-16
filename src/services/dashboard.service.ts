import { ApiError, mockRequest } from './api'
import { db } from '@/mock/db'
import { jktDate } from '@/utils/format'
import { sweepExpired } from './orderCore'
import { USE_API } from './http'
import { financeApi } from './finance.api'
import type { Expense, Order, ProductCategory } from '@/types'

const inRange = (iso: string, from?: string, to?: string) => { const d = jktDate(iso); return (!from || d >= from) && (!to || d <= to) }
const paid = (from?: string, to?: string) => db.orders.get().filter((o) => o.diverifikasiPada && o.status !== 'dibatalkan' && inRange(o.diverifikasiPada, from, to))
const count = (l: Order[], ...s: Order['status'][]) => l.filter((o) => s.includes(o.status)).length

export interface Tx { id: string; tanggal: string; jenis: 'pemasukan' | 'pengeluaran'; deskripsi: string; jumlah: number; refund?: boolean; terkunci?: boolean }

const mockDashboardService = {
  customer: (userId: string) => mockRequest(() => {
    sweepExpired()
    const l = db.orders.get().filter((o) => o.userId === userId)
    return { total: l.length, pending: count(l, 'pending', 'perlu_klarifikasi'), menungguBayar: count(l, 'menunggu_pembayaran'), diproses: count(l, 'diproses', 'dikirim'),
      terbaru: [...l].sort((a, b) => b.tanggal.localeCompare(a.tanggal)).slice(0, 5) }
  }),
  admin: () => mockRequest(() => {
    sweepExpired()
    const l = db.orders.get()
    // Termasuk bukti pelunasan (pesanan tetap berstatus Diproses).
    const verifikasi = db.payments.get().filter((p) => p.status === 'menunggu').length
    return { pending: count(l, 'pending'), klarifikasi: count(l, 'perlu_klarifikasi'), verifikasi, diproses: count(l, 'diproses'), dikirim: count(l, 'dikirim'),
      stokRendah: db.products.get().filter((p) => p.stok <= p.stokMinimum) }
  }),

  finance: (from?: string, to?: string, by: 'hari' | 'bulan' = 'bulan') => mockRequest(() => {
    // Kas masuk = uang yang benar-benar diterima (per pembayaran, termasuk DP & pelunasan).
    const tahap = { lunas: 'Pembayaran', dp: 'DP', pelunasan: 'Pelunasan' } as const
    const income: Tx[] = db.payments.get().filter((p) => p.status === 'diterima' && p.diprosesPada && inRange(p.diprosesPada, from, to))
      .map((p) => ({ id: p.id, tanggal: p.diprosesPada!, jenis: 'pemasukan', deskripsi: `${tahap[p.tahap]} ${p.orderKode} (${p.noInvoice})`, jumlah: p.nominalDiterima ?? p.nominal }))
    const exp: Tx[] = [
      ...db.expenses.get().filter((e) => inRange(e.tanggal, from, to)).map((e): Tx => ({ id: e.id, tanggal: e.tanggal, jenis: 'pengeluaran', deskripsi: e.deskripsi, jumlah: e.jumlah })),
      ...db.refunds.get().filter((r) => inRange(r.waktu, from, to)).map((r): Tx => ({ id: r.id, tanggal: r.waktu, jenis: 'pengeluaran', deskripsi: `Refund ${r.orderKode}`, jumlah: r.jumlah, refund: true })),
    ]
    const tx = [...income, ...exp].sort((a, b) => b.tanggal.localeCompare(a.tanggal))
    const series = new Map<string, { in: number; out: number }>()
    tx.forEach((t) => { const k = jktDate(t.tanggal).slice(0, by === 'bulan' ? 7 : 10); const s = series.get(k) ?? { in: 0, out: 0 }; t.jenis === 'pemasukan' ? (s.in += t.jumlah) : (s.out += t.jumlah); series.set(k, s) })
    const sumIn = income.reduce((a, b) => a + b.jumlah, 0), sumOut = exp.reduce((a, b) => a + b.jumlah, 0)
    return { income: sumIn, expense: sumOut, profit: sumIn - sumOut, tx, series: [...series.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([k, v]) => ({ key: k, ...v })) }
  }),
  expenses: () => mockRequest<Expense[]>(() => db.expenses.get()),
  addExpense: (e: Omit<Expense, 'id'>) => mockRequest(() => {
    if (!e.deskripsi.trim() || !Number.isInteger(e.jumlah) || e.jumlah <= 0 || !e.tanggal) throw new ApiError('Isi tanggal, deskripsi, dan jumlah (bilangan bulat positif).')
    db.expenses.set([{ ...e, id: crypto.randomUUID() }, ...db.expenses.get()]); return true
  }),
  removeExpense: (id: string) => mockRequest(() => { db.expenses.set(db.expenses.get().filter((e) => e.id !== id)); return true }),

  /** Penjualan = pesanan terverifikasi; pendapatan dibagi ke item secara proporsional terhadap estimasi. */
  sales: (from?: string, to?: string) => mockRequest(() => {
    const prods = db.products.get()
    const byProduct = new Map<string, { qty: number; total: number }>(), byCat = new Map<ProductCategory, { qty: number; total: number }>(), byMonth = new Map<string, { qty: number; total: number; orders: number }>()
    const add = <K,>(m: Map<K, { qty: number; total: number }>, k: K, q: number, t: number) => { const c = m.get(k) ?? { qty: 0, total: 0 }; c.qty += q; c.total += t; m.set(k, c) }
    const orders = paid(from, to)
    orders.forEach((o) => {
      const sum = o.items.reduce((s, i) => s + i.estimate.estimatedTotal, 0) || 1
      const mk = jktDate(o.diverifikasiPada!).slice(0, 7); const mc = byMonth.get(mk) ?? { qty: 0, total: 0, orders: 0 }; mc.orders++
      o.items.forEach((i) => {
        const share = ((o.hargaFinal ?? 0) * i.estimate.estimatedTotal) / sum
        const p = prods.find((x) => x.id === i.config.productId)
        add(byProduct, p?.nama ?? i.config.productId, i.estimate.quantity, share)
        if (p) add(byCat, p.kategori, i.estimate.quantity, share)
        mc.qty += i.estimate.quantity; mc.total += share
      })
      byMonth.set(mk, mc)
    })
    const arr = <K,>(m: Map<K, { qty: number; total: number }>) => [...m.entries()].map(([k, v]) => ({ key: k, ...v })).sort((a, b) => b.total - a.total)
    return { totalOrders: orders.length, byProduct: arr(byProduct), byCategory: arr(byCat), byMonth: [...byMonth.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([k, v]) => ({ key: k, ...v })) }
  }),
}

/** Mode API: keuangan owner dari database (v_cash_daily); fitur dashboard lain masih memakai mock. */
export const dashboardService = USE_API ? { ...mockDashboardService, ...financeApi } : mockDashboardService
