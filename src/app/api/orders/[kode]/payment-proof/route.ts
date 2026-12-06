import { prisma } from '@/lib/prisma'
import { requireAuth } from '@/lib/auth'
import { fail, handleApiError, ok } from '@/lib/api-response'
import { serializeOrder } from '@/lib/serializers'

const ALLOWED = ['image/jpeg', 'image/png', 'application/pdf']

export async function POST(req: Request, { params }: { params: { kode: string } }) {
  try {
    const user = await requireAuth()
    const body = await req.json()
    const fileName = String(body?.fileName ?? '')
    const mime = String(body?.mime ?? '')
    const size = Number(body?.size ?? 0)
    const dataUrl = body?.dataUrl ? String(body.dataUrl) : null

    const order = await prisma.order.findUnique({ where: { kode: params.kode } })
    if (!order) return fail('Pesanan tidak ditemukan.', 404)
    if (user.role === 'customer' && order.userId !== user.id) {
      return fail('Anda tidak memiliki izin mengunggah bukti untuk pesanan ini.', 403)
    }
    if (order.status !== 'menunggu_pembayaran') {
      return fail('Pesanan tidak sedang menunggu pembayaran.', 400)
    }
    if (order.hargaFinal === null) {
      return fail('Harga final belum ditetapkan.', 400)
    }
    if (!ALLOWED.includes(mime)) {
      return fail('Format harus JPG, PNG, atau PDF.', 400)
    }
    if (size > 5 * 1024 * 1024) {
      return fail('Ukuran maksimal 5 MB.', 400)
    }

    const updated = await prisma.order.update({
      where: { kode: params.kode },
      data: {
        status: 'menunggu_verifikasi',
        bukti: {
          upsert: {
            create: {
              fileName,
              mime,
              dataUrl,
              status: 'menunggu',
              alasan: null,
            },
            update: {
              fileName,
              mime,
              uploadedAt: new Date(),
              dataUrl,
              status: 'menunggu',
              alasan: null,
            },
          },
        },
        riwayat: {
          create: { status: 'menunggu_verifikasi', catatan: 'Bukti pembayaran diunggah' },
        },
      },
      include: { items: true, riwayat: true, bukti: true },
    })

    return ok(serializeOrder(updated))
  } catch (err) {
    return handleApiError(err)
  }
}
