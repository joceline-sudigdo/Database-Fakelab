import { prisma } from '@/lib/prisma'
import { requireRole } from '@/lib/auth'
import { fail, handleApiError, ok } from '@/lib/api-response'
import type { PrintTechnique } from '@/types'

export async function PUT(req: Request) {
  try {
    await requireRole(['admin', 'owner'])
    const list = (await req.json()) as PrintTechnique[]
    if (!Array.isArray(list)) return fail('Format data tidak valid.', 400)

    await prisma.$transaction([
      prisma.printTechnique.deleteMany(),
      ...list.map((t) =>
        prisma.printTechnique.create({
          data: {
            id: t.id,
            nama: t.nama,
            tambahan: Math.round(Number(t.tambahan)),
            deskripsi: t.deskripsi ?? '',
            kategoriJson: t.kategori?.length ? JSON.stringify(t.kategori) : null,
          },
        }),
      ),
    ])
    return ok({ ok: true })
  } catch (err) {
    return handleApiError(err)
  }
}
