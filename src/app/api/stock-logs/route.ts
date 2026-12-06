import { prisma } from '@/lib/prisma'
import { requireRole } from '@/lib/auth'
import { handleApiError, ok } from '@/lib/api-response'
import { serializeStockLog } from '@/lib/serializers'

export async function GET() {
  try {
    await requireRole(['admin', 'owner'])
    const logs = await prisma.stockLog.findMany({
      orderBy: { waktu: 'desc' },
      take: 100,
    })
    return ok(logs.map(serializeStockLog))
  } catch (err) {
    return handleApiError(err)
  }
}
