import crypto from 'node:crypto'
import { prisma } from '@/lib/prisma'
import { requireAuth } from '@/lib/auth'
import { fail, handleApiError, ok } from '@/lib/api-response'
import { serializeFabric, serializeOrder, serializeProduct, serializeTechnique } from '@/lib/serializers'
import { estimatePrice } from '@/utils/pricing'
import type { Address, CartItem, OrderMode, PrintSize } from '@/types'

function newKode() {
  const d = new Date()
  const p = (n: number) => String(n).padStart(2, '0')
  return `FL-${String(d.getFullYear()).slice(2)}${p(d.getMonth() + 1)}${p(d.getDate())}-${Math.floor(1000 + Math.random() * 9000)}`
}

export async function GET(req: Request) {
  try {
    const user = await requireAuth()
    const { searchParams } = new URL(req.url)
    const userIdParam = searchParams.get('userId')?.trim() || undefined

    const where =
      user.role === 'customer'
        ? { userId: user.id }
        : userIdParam
          ? { userId: userIdParam }
          : undefined

    const orders = await prisma.order.findMany({
      where,
      include: { items: true, riwayat: true, bukti: true },
      orderBy: { tanggal: 'desc' },
    })

    return ok(orders.map(serializeOrder))
  } catch (err) {
    return handleApiError(err)
  }
}

export async function POST(req: Request) {
  try {
    const user = await requireAuth()
    const body = await req.json()
    const items = (body?.items ?? []) as CartItem[]
    const mode = body?.mode as OrderMode
    const alamat = body?.alamat as Address
    const catatan = String(body?.catatan ?? '')

    if (!Array.isArray(items) || items.length === 0) {
      return fail('Keranjang kosong.', 400)
    }
    if (mode !== 'langsung_bayar' && mode !== 'mau_nawar') {
      return fail('Mode pesanan tidak valid.', 400)
    }
    if (!alamat?.nama?.trim() || !alamat?.telepon?.trim() || !alamat?.alamat?.trim()) {
      return fail('Data alamat pengiriman wajib dilengkapi.', 400)
    }

    const [products, fabrics, techniques, printSizes, tiers, settingRow] = await Promise.all([
      prisma.product.findMany(),
      prisma.fabric.findMany(),
      prisma.printTechnique.findMany(),
      prisma.printSizeOption.findMany(),
      prisma.discountTier.findMany(),
      prisma.storeSetting.findUnique({ where: { id: 1 } }),
    ])

    const settings = settingRow
      ? {
          biayaFilm: settingRow.biayaFilm,
          gratisFilmMinQty: settingRow.gratisFilmMinQty,
          minimalOrder: settingRow.minimalOrder,
        }
      : { biayaFilm: 150000, gratisFilmMinQty: 24, minimalOrder: 12 }

    const verifiedItems: CartItem[] = []
    for (const item of items) {
      const cfg = item?.config
      const product = products.find((p) => p.id === cfg?.productId)
      const fabric = fabrics.find((f) => f.id === cfg?.fabricId)
      const technique = techniques.find((t) => t.id === cfg?.techniqueId)
      const printSize = printSizes.find((s) => s.id === cfg?.printSize)

      if (!product || !fabric || !technique || !printSize) {
        return fail('Konfigurasi produk, bahan, teknik, atau ukuran sablon tidak ditemukan.', 400)
      }

      const estimate = estimatePrice({
        config: cfg,
        product: serializeProduct(product),
        fabric: serializeFabric(fabric),
        technique: serializeTechnique(technique),
        printSize: { ...printSize, id: printSize.id as PrintSize },
        tiers: tiers.map((t) => ({ minQty: t.minQty, persen: t.persen, catatan: t.catatan ?? undefined })),
        settings,
      })

      if (estimate.belowMinimum) {
        return fail('Ada item di bawah minimal order.', 400)
      }

      verifiedItems.push({
        id: item.id || crypto.randomUUID(),
        config: cfg,
        estimate,
      })
    }

    const est = Math.round(verifiedItems.reduce((s, x) => s + x.estimate.estimatedTotal, 0))
    if (mode === 'langsung_bayar' && verifiedItems.some((x) => x.estimate.vendorPabrik)) {
      return fail('Pesanan Vendor Pabrik harus melalui negosiasi.', 400)
    }

    const direct = mode === 'langsung_bayar'
    const initialStatus = direct ? 'menunggu_pembayaran' : 'pending'
    const kode = newKode()

    const created = await prisma.order.create({
      data: {
        kode,
        userId: user.id,
        customerNama: user.nama,
        mode,
        status: initialStatus,
        alamatNama: alamat.nama.trim(),
        alamatTelepon: alamat.telepon.trim(),
        alamatJalan: alamat.alamat.trim(),
        alamatKota: String(alamat.kota ?? '').trim(),
        alamatKodePos: String(alamat.kodePos ?? '').trim(),
        catatan,
        estimasiTotal: est,
        hargaFinal: direct ? est : null,
        catatanNego: '',
        items: {
          create: verifiedItems.map((it) => ({
            id: `${kode}-${it.id}`,
            configJson: JSON.stringify(it.config),
            estimateJson: JSON.stringify(it.estimate),
          })),
        },
        riwayat: {
          create: [{ status: initialStatus }],
        },
      },
      include: { items: true, riwayat: true, bukti: true },
    })

    return ok(serializeOrder(created), 201)
  } catch (err) {
    return handleApiError(err)
  }
}
