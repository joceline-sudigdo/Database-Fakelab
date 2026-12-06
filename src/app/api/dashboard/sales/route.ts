import { prisma } from '@/lib/prisma'
import { requireRole } from '@/lib/auth'
import { handleApiError, ok } from '@/lib/api-response'
import { serializeOrder } from '@/lib/serializers'
import { jktDate } from '@/utils/format'
import type { ProductCategory } from '@/types'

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

    const [orderRows, prods] = await Promise.all([
      prisma.order.findMany({
        where: { diverifikasiPada: { not: null }, status: { not: 'dibatalkan' } },
        include: { items: true, riwayat: true, bukti: true },
      }),
      prisma.product.findMany(),
    ])

    const orders = orderRows
      .filter((o) => o.diverifikasiPada && inRange(o.diverifikasiPada.toISOString(), from, to))
      .map(serializeOrder)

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
        if (p) add(byCat, p.kategori as ProductCategory, i.estimate.quantity, share)
        mc.qty += i.estimate.quantity
        mc.total += share
      })
      byMonth.set(mk, mc)
    })

    const arr = <K,>(m: Map<K, { qty: number; total: number }>) =>
      [...m.entries()].map(([key, v]) => ({ key, ...v })).sort((a, b) => b.total - a.total)

    return ok({
      totalOrders: orders.length,
      byProduct: arr(byProduct),
      byCategory: arr(byCat),
      byMonth: [...byMonth.entries()]
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([key, v]) => ({ key, ...v })),
    })
  } catch (err) {
    return handleApiError(err)
  }
}
