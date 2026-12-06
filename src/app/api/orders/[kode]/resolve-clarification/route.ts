import { prisma } from '@/lib/prisma'
import { requireRole } from '@/lib/auth'
import { fail, handleApiError, ok } from '@/lib/api-response'
import { serializeOrder } from '@/lib/serializers'

export async function POST(req: Request, { params }: { params: { kode: string } }) {
  try {
    await requireRole(['admin', 'owner'])
    const body = await req.json().catch(() => ({}))
    const catatan = body?.catatan ? String(body.catatan).trim() : 'Klarifikasi selesai'

    const order = await prisma.order.findUnique({ where: { kode: params.kode } })
    if (!order) return fail('Pesanan tidak ditemukan.', 404)
    if (order.status !== 'perlu_klarifikasi') {
      return fail('Pesanan tidak sedang menunggu klarifikasi.', 400)
    }

    const nextStatus = order.mode === 'mau_nawar' && order.hargaFinal === null ? 'pending' : 'menunggu_pembayaran'
    const updated = await prisma.order.update({
      where: { kode: params.kode },
      data: {
        status: nextStatus,
        riwayat: {
          create: { status: nextStatus, catatan },
        },
      },
      include: { items: true, riwayat: true, bukti: true },
    })
    return ok(serializeOrder(updated))
  } catch (err) {
    return handleApiError(err)
  }
}
