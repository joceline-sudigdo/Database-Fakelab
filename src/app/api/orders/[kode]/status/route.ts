import { prisma } from '@/lib/prisma'
import { requireRole } from '@/lib/auth'
import { fail, handleApiError, ok } from '@/lib/api-response'
import { serializeOrder } from '@/lib/serializers'
import { manualTransitions, statusLabel } from '@/utils/labels'
import type { OrderStatus } from '@/types'

export async function PATCH(req: Request, { params }: { params: { kode: string } }) {
  try {
    await requireRole(['admin', 'owner'])
    const body = await req.json()
    const status = body?.status as OrderStatus
    const catatan = body?.catatan ? String(body.catatan).trim() : undefined

    const order = await prisma.order.findUnique({ where: { kode: params.kode } })
    if (!order) return fail('Pesanan tidak ditemukan.', 404)

    const currentStatus = order.status as OrderStatus
    if (currentStatus === status) return fail('Status sudah sama.', 400)
    if (!manualTransitions[currentStatus]?.includes(status)) {
      return fail(`Tidak bisa mengubah dari "${statusLabel[currentStatus]}" ke "${statusLabel[status] ?? status}".`, 400)
    }
    if (['diproses', 'dikirim', 'selesai'].includes(status) && !order.diverifikasiPada) {
      return fail('Pembayaran belum diverifikasi.', 400)
    }
    if (status === 'perlu_klarifikasi' && !catatan) {
      return fail('Tulis apa yang perlu diklarifikasi pelanggan.', 400)
    }

    const updated = await prisma.order.update({
      where: { kode: params.kode },
      data: {
        status,
        ...(status === 'perlu_klarifikasi' && catatan ? { catatanNego: catatan } : {}),
        riwayat: {
          create: { status, catatan: catatan || null },
        },
      },
      include: { items: true, riwayat: true, bukti: true },
    })
    return ok(serializeOrder(updated))
  } catch (err) {
    return handleApiError(err)
  }
}
