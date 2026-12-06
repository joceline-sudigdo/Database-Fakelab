import { prisma } from '@/lib/prisma'
import { requireRole } from '@/lib/auth'
import { fail, handleApiError, ok } from '@/lib/api-response'
import type { Fabric } from '@/types'

export async function PUT(req: Request) {
  try {
    await requireRole(['admin', 'owner'])
    const list = (await req.json()) as Fabric[]
    if (!Array.isArray(list)) return fail('Format data tidak valid.', 400)

    await prisma.$transaction([
      prisma.fabric.deleteMany(),
      ...list.map((f) =>
        prisma.fabric.create({
          data: {
            id: f.id,
            nama: f.nama,
            tambahan: Math.round(Number(f.tambahan)),
            deskripsi: f.deskripsi ?? '',
            kategoriJson: f.kategori?.length ? JSON.stringify(f.kategori) : null,
          },
        }),
      ),
    ])
    return ok({ ok: true })
  } catch (err) {
    return handleApiError(err)
  }
}
