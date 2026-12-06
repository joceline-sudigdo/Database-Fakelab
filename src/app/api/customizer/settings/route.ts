import { prisma } from '@/lib/prisma'
import { requireRole } from '@/lib/auth'
import { handleApiError, ok } from '@/lib/api-response'

export async function PUT(req: Request) {
  try {
    await requireRole(['admin', 'owner'])
    const body = await req.json()
    const biayaFilm = Math.max(0, Math.round(Number(body?.biayaFilm ?? 0)))
    const gratisFilmMinQty = Math.max(1, Math.round(Number(body?.gratisFilmMinQty ?? 24)))
    const minimalOrder = Math.max(1, Math.round(Number(body?.minimalOrder ?? 12)))

    await prisma.storeSetting.upsert({
      where: { id: 1 },
      update: { biayaFilm, gratisFilmMinQty, minimalOrder },
      create: { id: 1, biayaFilm, gratisFilmMinQty, minimalOrder },
    })
    return ok({ ok: true })
  } catch (err) {
    return handleApiError(err)
  }
}
