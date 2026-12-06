import { prisma } from '@/lib/prisma'
import { requireRole } from '@/lib/auth'
import { fail, handleApiError, ok } from '@/lib/api-response'
import type { PrintSizeOption } from '@/types'

export async function PUT(req: Request) {
  try {
    await requireRole(['admin', 'owner'])
    const list = (await req.json()) as PrintSizeOption[]
    if (!Array.isArray(list)) return fail('Format data tidak valid.', 400)

    await prisma.$transaction([
      prisma.printSizeOption.deleteMany(),
      ...list.map((s) =>
        prisma.printSizeOption.create({
          data: {
            id: s.id,
            label: s.label,
            cm: s.cm,
            tambahan: Math.round(Number(s.tambahan)),
          },
        }),
      ),
    ])
    return ok({ ok: true })
  } catch (err) {
    return handleApiError(err)
  }
}
