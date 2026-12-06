import { prisma } from '@/lib/prisma'
import { requireRole } from '@/lib/auth'
import { fail, handleApiError, ok } from '@/lib/api-response'
import { serializeOrder } from '@/lib/serializers'

export async function PATCH(req: Request, { params }: { params: { kode: string } }) {
  try {
    await requireRole(['admin', 'owner'])
    const body = await req.json()
    const harga = Number(body?.harga)
    const catatan = String(body?.catatan ?? '')

    const order = await prisma.order.findUnique({ where: { kode: params.kode } })
    if (!order) return fail('Pesanan tidak ditemukan.', 404)
    if (order.mode !== 'mau_nawar') {
      return fail('Harga final hanya diatur untuk pesanan negosiasi.', 400)
    }
    if (!['pending', 'perlu_klarifikasi', 'menunggu_pembayaran'].includes(order.status)) {
      return fail('Harga tidak dapat diubah pada status ini.', 400)
    }
    if (!Number.isInteger(harga) || harga <= 0) {
      return fail('Harga final harus bilangan bulat positif.', 400)
    }

    const updated = await prisma.order.update({
      where: { kode: params.kode },
      data: {
        hargaFinal: harga,
        catatanNego: catatan,
        status: 'menunggu_pembayaran',
        riwayat: {
          create: { status: 'menunggu_pembayaran', catatan: 'Harga final ditetapkan admin' },
        },
      },
      include: { items: true, riwayat: true, bukti: true },
    })
    return ok(serializeOrder(updated))
  } catch (err) {
    return handleApiError(err)
  }
}
