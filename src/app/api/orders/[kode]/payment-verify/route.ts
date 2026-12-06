import { prisma } from '@/lib/prisma'
import { requireRole } from '@/lib/auth'
import { fail, handleApiError, ok } from '@/lib/api-response'
import { serializeOrder } from '@/lib/serializers'

export async function POST(_req: Request, { params }: { params: { kode: string } }) {
  try {
    await requireRole(['admin', 'owner'])
    const order = await prisma.order.findUnique({
      where: { kode: params.kode },
      include: { bukti: true },
    })
    if (!order) return fail('Pesanan tidak ditemukan.', 404)
    if (order.status !== 'menunggu_verifikasi' || !order.bukti) {
      return fail('Tidak ada bukti yang perlu diverifikasi.', 400)
    }

    const updated = await prisma.order.update({
      where: { kode: params.kode },
      data: {
        status: 'diproses',
        diverifikasiPada: new Date(),
        bukti: {
          update: { status: 'diterima', alasan: null },
        },
        riwayat: {
          create: { status: 'diproses', catatan: 'Pembayaran diverifikasi' },
        },
      },
      include: { items: true, riwayat: true, bukti: true },
    })
    return ok(serializeOrder(updated))
  } catch (err) {
    return handleApiError(err)
  }
}
