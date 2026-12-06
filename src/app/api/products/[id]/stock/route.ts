import crypto from 'node:crypto'
import { prisma } from '@/lib/prisma'
import { requireRole } from '@/lib/auth'
import { fail, handleApiError, ok } from '@/lib/api-response'

export async function POST(req: Request, { params }: { params: { id: string } }) {
  try {
    await requireRole(['admin', 'owner'])
    const body = await req.json()
    const delta = Number(body?.delta)
    const catatan = String(body?.catatan ?? '')

    if (!Number.isInteger(delta)) {
      return fail('Perubahan stok harus berupa bilangan bulat.', 400)
    }

    const product = await prisma.product.findUnique({ where: { id: params.id } })
    if (!product) return fail('Produk tidak ditemukan.', 404)
    if (product.stok + delta < 0) return fail('Stok tidak boleh kurang dari 0.', 400)

    await prisma.$transaction([
      prisma.product.update({
        where: { id: params.id },
        data: { stok: product.stok + delta },
      }),
      prisma.stockLog.create({
        data: {
          id: crypto.randomUUID(),
          productId: params.id,
          delta,
          catatan,
        },
      }),
    ])

    return ok({ ok: true })
  } catch (err) {
    return handleApiError(err)
  }
}
