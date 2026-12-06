import { prisma } from '@/lib/prisma'
import { requireRole } from '@/lib/auth'
import { handleApiError, ok } from '@/lib/api-response'

export async function DELETE(_req: Request, { params }: { params: { id: string } }) {
  try {
    await requireRole(['admin', 'owner'])
    await prisma.portfolioItem.delete({ where: { id: params.id } }).catch(() => null)
    return ok({ ok: true })
  } catch (err) {
    return handleApiError(err)
  }
}
