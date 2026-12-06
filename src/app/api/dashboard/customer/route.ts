import { prisma } from '@/lib/prisma'
import { requireAuth } from '@/lib/auth'
import { handleApiError, ok } from '@/lib/api-response'
import { serializeOrder } from '@/lib/serializers'

export async function GET(req: Request) {
  try {
    const user = await requireAuth()
    const { searchParams } = new URL(req.url)
    const targetUserId =
      user.role === 'customer' ? user.id : searchParams.get('userId')?.trim() || user.id

    const orders = await prisma.order.findMany({
      where: { userId: targetUserId },
      include: { items: true, riwayat: true, bukti: true },
      orderBy: { tanggal: 'desc' },
    })

    const count = (...statuses: string[]) => orders.filter((o) => statuses.includes(o.status)).length

    return ok({
      total: orders.length,
      pending: count('pending', 'perlu_klarifikasi'),
      menungguBayar: count('menunggu_pembayaran'),
      diproses: count('diproses', 'dikirim'),
      terbaru: orders.slice(0, 5).map(serializeOrder),
    })
  } catch (err) {
    return handleApiError(err)
  }
}
