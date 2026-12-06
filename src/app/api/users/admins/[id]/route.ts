import { prisma } from '@/lib/prisma'
import { requireRole } from '@/lib/auth'
import { fail, handleApiError, ok } from '@/lib/api-response'

export async function PATCH(req: Request, { params }: { params: { id: string } }) {
  try {
    await requireRole(['owner'])
    const body = await req.json()
    const aktif = Boolean(body?.aktif)

    const target = await prisma.user.findUnique({ where: { id: params.id } })
    if (!target || target.role !== 'admin') {
      return fail('Akun admin tidak ditemukan.', 404)
    }

    await prisma.user.update({
      where: { id: params.id },
      data: { aktif },
    })
    return ok({ ok: true })
  } catch (err) {
    return handleApiError(err)
  }
}
