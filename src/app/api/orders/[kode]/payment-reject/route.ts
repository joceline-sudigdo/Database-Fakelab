import { prisma } from '@/lib/prisma'
import { requireRole } from '@/lib/auth'
import { fail, handleApiError, ok } from '@/lib/api-response'
import { serializeOrder } from '@/lib/serializers'

export async function POST(req: Request, { params }: { params: { kode: string } }) {
  try {
    await requireRole(['admin', 'owner'])
    const body = await req.json()
    const alasan = String(body?.alasan ?? '').trim()
    if (!alasan) return fail('Alasan penolakan wajib diisi.', 400)

    const order = await prisma.order.findUnique({
      where: { kode: params.kode },
      include: { bukti: true },
    })
    if (!order) return fail('Pesanan tidak ditemukan.', 404)
    if (order.status !== 'menunggu_verifikasi' || !order.bukti) {
      return fail('Tidak ada bukti yang perlu ditolak.', 400)
    }

    const updated = await prisma.order.update({
      where: { kode: params.kode },
      data: {
        status: 'menunggu_pembayaran',
        bukti: {
          update: { status: 'ditolak', alasan },
        },
        riwayat: {
          create: { status: 'menunggu_pembayaran', catatan: `Bukti ditolak: ${alasan}` },
        },
      },
      include: { items: true, riwayat: true, bukti: true },
    })
    return ok(serializeOrder(updated))
  } catch (err) {
    return handleApiError(err)
  }
}
