import { prisma } from '@/lib/prisma'
import { requireRole } from '@/lib/auth'
import { fail, handleApiError, ok } from '@/lib/api-response'
import { serializeProduct } from '@/lib/serializers'

export async function GET(_req: Request, { params }: { params: { id: string } }) {
  try {
    const product = await prisma.product.findUnique({ where: { id: params.id } })
    if (!product) return fail('Produk tidak ditemukan.', 404)
    return ok(serializeProduct(product))
  } catch (err) {
    return handleApiError(err)
  }
}

export async function DELETE(_req: Request, { params }: { params: { id: string } }) {
  try {
    await requireRole(['admin', 'owner'])
    await prisma.product.delete({ where: { id: params.id } }).catch(() => null)
    return ok({ ok: true })
  } catch (err) {
    return handleApiError(err)
  }
}
