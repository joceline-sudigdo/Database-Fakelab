import { prisma } from '@/lib/prisma'
import { requireRole } from '@/lib/auth'
import { handleApiError, ok } from '@/lib/api-response'
import { jktDate } from '@/utils/format'

const inRange = (iso: string, from?: string, to?: string) => {
  const d = jktDate(iso)
  return (!from || d >= from) && (!to || d <= to)
}

export async function GET(req: Request) {
  try {
    await requireRole(['owner'])
    const { searchParams } = new URL(req.url)
    const from = searchParams.get('from') || undefined
    const to = searchParams.get('to') || undefined
    const by = (searchParams.get('by') === 'hari' ? 'hari' : 'bulan') as 'hari' | 'bulan'

    const [orders, expenses] = await Promise.all([
      prisma.order.findMany({
        where: { diverifikasiPada: { not: null }, status: { not: 'dibatalkan' } },
      }),
      prisma.expense.findMany({ orderBy: { tanggal: 'desc' } }),
    ])

    const income = orders
      .filter((o) => o.diverifikasiPada && inRange(o.diverifikasiPada.toISOString(), from, to))
      .map((o) => ({
        id: o.kode,
        tanggal: o.diverifikasiPada!.toISOString(),
        jenis: 'pemasukan' as const,
        deskripsi: `Pembayaran ${o.kode}`,
        jumlah: o.hargaFinal ?? 0,
      }))

    const exp = expenses
      .filter((e) => inRange(e.tanggal, from, to))
      .map((e) => ({
        id: e.id,
        tanggal: e.tanggal,
        jenis: 'pengeluaran' as const,
        deskripsi: e.deskripsi,
        jumlah: e.jumlah,
      }))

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

    return ok({
      income: sumIn,
      expense: sumOut,
      profit: sumIn - sumOut,
      tx,
      series: [...series.entries()]
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([key, v]) => ({ key, ...v })),
    })
  } catch (err) {
    return handleApiError(err)
  }
}
