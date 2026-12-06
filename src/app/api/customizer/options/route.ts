import { prisma } from '@/lib/prisma'
import { handleApiError, ok } from '@/lib/api-response'
import { serializeFabric, serializeTechnique } from '@/lib/serializers'

export async function GET() {
  try {
    const [fabrics, techniques, printSizes, tiers, settings] = await Promise.all([
      prisma.fabric.findMany({ orderBy: { id: 'asc' } }),
      prisma.printTechnique.findMany({ orderBy: { id: 'asc' } }),
      prisma.printSizeOption.findMany(),
      prisma.discountTier.findMany({ orderBy: { minQty: 'asc' } }),
      prisma.storeSetting.findUnique({ where: { id: 1 } }),
    ])

    return ok({
      fabrics: fabrics.map(serializeFabric),
      techniques: techniques.map(serializeTechnique),
      printSizes,
      tiers: tiers.map((t) => ({
        minQty: t.minQty,
        persen: t.persen,
        ...(t.catatan ? { catatan: t.catatan } : {}),
      })),
      settings: settings
        ? {
            biayaFilm: settings.biayaFilm,
            gratisFilmMinQty: settings.gratisFilmMinQty,
            minimalOrder: settings.minimalOrder,
          }
        : { biayaFilm: 150000, gratisFilmMinQty: 24, minimalOrder: 12 },
    })
  } catch (err) {
    return handleApiError(err)
  }
}
