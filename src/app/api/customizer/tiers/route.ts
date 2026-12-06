import { prisma } from '@/lib/prisma'
import { requireRole } from '@/lib/auth'
import { fail, handleApiError, ok } from '@/lib/api-response'
import type { DiscountTier } from '@/types'

export async function PUT(req: Request) {
  try {
    await requireRole(['admin', 'owner'])
    const list = (await req.json()) as DiscountTier[]
    if (!Array.isArray(list)) return fail('Format data tidak valid.', 400)

    await prisma.$transaction([
      prisma.discountTier.deleteMany(),
      ...list.map((t) =>
        prisma.discountTier.create({
          data: {
            minQty: Math.round(Number(t.minQty)),
            persen: t.persen === null ? null : Math.round(Number(t.persen)),
            catatan: t.catatan ?? null,
          },
        }),
      ),
    ])
    return ok({ ok: true })
  } catch (err) {
    return handleApiError(err)
  }
}
