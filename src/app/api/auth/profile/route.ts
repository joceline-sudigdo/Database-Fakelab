import { prisma } from '@/lib/prisma'
import { requireAuth } from '@/lib/auth'
import { fail, handleApiError, ok } from '@/lib/api-response'

export async function PATCH(req: Request) {
  try {
    const session = await requireAuth()
    const body = await req.json()
    const nama = String(body?.nama ?? '').trim()
    if (!nama) return fail('Nama wajib diisi.', 400)

    const updated = await prisma.user.update({
      where: { id: session.id },
      data: { nama },
      select: { id: true, nama: true, email: true, role: true, aktif: true },
    })
    return ok(updated)
  } catch (err) {
    return handleApiError(err)
  }
}
