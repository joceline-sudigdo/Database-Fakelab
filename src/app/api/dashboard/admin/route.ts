import { prisma } from '@/lib/prisma'
import { requireRole } from '@/lib/auth'
import { handleApiError, ok } from '@/lib/api-response'
import { serializeProduct } from '@/lib/serializers'

export async function GET() {
  try {
    await requireRole(['admin', 'owner'])
    const [orders, products] = await Promise.all([
      prisma.order.findMany({ select: { status: true } }),
      prisma.product.findMany(),
    ])

    const count = (status: string) => orders.filter((o) => o.status === status).length

    return ok({
      pending: count('pending'),
      klarifikasi: count('perlu_klarifikasi'),
      verifikasi: count('menunggu_verifikasi'),
      diproses: count('diproses'),
      dikirim: count('dikirim'),
      stokRendah: products.filter((p) => p.stok <= p.stokMinimum).map(serializeProduct),
    })
  } catch (err) {
    return handleApiError(err)
  }
}
