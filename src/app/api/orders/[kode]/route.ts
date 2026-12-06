import { prisma } from '@/lib/prisma'
import { getSessionUser } from '@/lib/auth'
import { fail, handleApiError, ok } from '@/lib/api-response'
import { serializeOrder } from '@/lib/serializers'

export async function GET(_req: Request, { params }: { params: { kode: string } }) {
  try {
    const order = await prisma.order.findUnique({
      where: { kode: params.kode },
      include: { items: true, riwayat: true, bukti: true },
    })
    if (!order) return fail('Pesanan tidak ditemukan.', 404)

    const session = await getSessionUser()
    const isPrivileged =
      session && (session.role === 'admin' || session.role === 'owner' || session.id === order.userId)

    const serialized = serializeOrder(order)
    if (!isPrivileged) {
      // Public tracking lookup: sembunyikan data alamat rinci & dataUrl bukti bayar
      serialized.alamat = { nama: '***', telepon: '***', alamat: '***', kota: serialized.alamat.kota, kodePos: '' }
      if (serialized.bukti) serialized.bukti.dataUrl = undefined
    }

    return ok(serialized)
  } catch (err) {
    return handleApiError(err)
  }
}
