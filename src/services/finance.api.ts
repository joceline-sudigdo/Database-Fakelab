// Keuangan owner (mode API): ringkasan kas dari view v_cash_daily lewat /owner/reports/cash.
// Kas masuk = pembayaran yang sudah diverifikasi; pengeluaran = refund + pengeluaran manual + pembelian bahan.
import { ApiError } from './api'
import { del, get, post } from './http'
import type { Tx } from './dashboard.service'
import type { Expense } from '@/types'

interface CashReport {
  harian: { tanggal: string; kasMasuk: number; refund: number; pengeluaran: number }[]
  total: { kasMasuk: number; refund: number; pengeluaran: number; labaKotor: number }
  transaksi: { id: string; refId: number; tanggal: string; waktu: string; jenis: Tx['jenis']; deskripsi: string; jumlah: number; sumber: string }[]
}

const qs = (o: Record<string, string | undefined>) => {
  const p = Object.entries(o).filter(([, v]) => v).map(([k, v]) => `${k}=${encodeURIComponent(v!)}`)
  return p.length ? `?${p.join('&')}` : ''
}

export const financeApi = {
  finance: async (from?: string, to?: string, by: 'hari' | 'bulan' = 'bulan') => {
    const r = await get<CashReport>(`/owner/reports/cash${qs({ from, to })}`)
    const series = new Map<string, { in: number; out: number }>()
    for (const h of r.harian) {
      const k = h.tanggal.slice(0, by === 'bulan' ? 7 : 10)
      const s = series.get(k) ?? { in: 0, out: 0 }
      s.in += h.kasMasuk; s.out += h.refund + h.pengeluaran
      series.set(k, s)
    }
    const tx: Tx[] = r.transaksi.map((t) => ({
      id: t.id, tanggal: t.sumber === 'pengeluaran' || t.sumber === 'pembelian_bahan' ? t.tanggal : t.waktu, jenis: t.jenis, deskripsi: t.deskripsi, jumlah: t.jumlah,
      refund: t.sumber === 'refund' || undefined,
      // pengeluaran dari pembelian bahan terikat ke stok: dihapus lewat koreksi stok, bukan dari sini
      terkunci: t.sumber === 'pembelian_bahan' || undefined,
    }))
    const expense = r.total.refund + r.total.pengeluaran
    return {
      income: r.total.kasMasuk, expense, profit: r.total.labaKotor, tx,
      series: [...series.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([key, v]) => ({ key, ...v })),
    }
  },
  addExpense: (e: Omit<Expense, 'id'>) => {
    if (!e.deskripsi.trim() || !Number.isInteger(e.jumlah) || e.jumlah <= 0 || !e.tanggal) {
      return Promise.reject(new ApiError('Isi tanggal, deskripsi, dan jumlah (bilangan bulat positif).'))
    }
    return post('/owner/expenses', { tanggal: e.tanggal, deskripsi: e.deskripsi.trim(), jumlah: e.jumlah }).then(() => true)
  },
  /** id dari daftar transaksi berbentuk "exp-<id>". */
  removeExpense: (id: string) => del(`/owner/expenses/${id.replace(/^exp-/, '')}`).then(() => true),
}
