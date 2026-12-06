import crypto from 'node:crypto'
import { prisma } from '@/lib/prisma'
import { requireRole } from '@/lib/auth'
import { fail, handleApiError, ok } from '@/lib/api-response'
import { serializeProduct } from '@/lib/serializers'

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url)
    const kategori = searchParams.get('kategori')?.trim() || undefined
    const cari = searchParams.get('cari')?.trim().toLowerCase() || undefined

    const rows = await prisma.product.findMany({
      where: kategori ? { kategori } : undefined,
      orderBy: { id: 'asc' },
    })

    const filtered = cari
      ? rows.filter((p) => p.nama.toLowerCase().includes(cari))
      : rows

    return ok(filtered.map(serializeProduct))
  } catch (err) {
    return handleApiError(err)
  }
}

export async function POST(req: Request) {
  try {
    await requireRole(['admin', 'owner'])
    const p = await req.json()
    const nama = String(p?.nama ?? '').trim()
    if (!nama) return fail('Nama produk wajib diisi.', 400)

    const hargaDasar = Number(p.hargaDasar)
    const stok = Number(p.stok)
    const stokMinimum = Number(p.stokMinimum)
    const minimalOrder = Number(p.minimalOrder)
    const estimasiProduksiHari = Number(p.estimasiProduksiHari ?? 14)

    if (
      hargaDasar < 0 ||
      stok < 0 ||
      stokMinimum < 0 ||
      minimalOrder < 1 ||
      !Number.isFinite(hargaDasar) ||
      !Number.isFinite(stok) ||
      !Number.isFinite(stokMinimum) ||
      !Number.isFinite(minimalOrder)
    ) {
      return fail('Angka tidak boleh negatif dan minimal order minimal 1.', 400)
    }

    const id = String(p.id ?? '').trim() || 'p-' + crypto.randomUUID().slice(0, 8)
    const data = {
      nama,
      kategori: String(p.kategori ?? 'tshirt'),
      deskripsi: String(p.deskripsi ?? ''),
      hargaDasar: Math.round(hargaDasar),
      minimalOrder: Math.round(minimalOrder),
      estimasiProduksiHari: Math.max(1, Math.round(estimasiProduksiHari)),
      gambar: String(p.gambar ?? ''),
      modelUrl: String(p.modelUrl ?? ''),
      stok: Math.round(stok),
      stokMinimum: Math.round(stokMinimum),
    }

    const saved = await prisma.product.upsert({
      where: { id },
      update: data,
      create: { id, ...data },
    })
    return ok(serializeProduct(saved))
  } catch (err) {
    return handleApiError(err)
  }
}
