import crypto from 'node:crypto'
import { prisma } from '@/lib/prisma'
import { requireRole } from '@/lib/auth'
import { fail, handleApiError, ok } from '@/lib/api-response'
import { serializePortfolio } from '@/lib/serializers'

export async function GET() {
  try {
    const items = await prisma.portfolioItem.findMany({ orderBy: { id: 'asc' } })
    return ok(items.map(serializePortfolio))
  } catch (err) {
    return handleApiError(err)
  }
}

export async function POST(req: Request) {
  try {
    await requireRole(['admin', 'owner'])
    const p = await req.json()
    const judul = String(p?.judul ?? '').trim()
    if (!judul) return fail('Judul wajib diisi.', 400)

    const id = String(p.id ?? '').trim() || 'pf-' + crypto.randomUUID().slice(0, 8)
    const data = {
      judul,
      teknik: String(p.teknik ?? ''),
      bahan: String(p.bahan ?? ''),
      jumlah: Math.max(0, Math.round(Number(p.jumlah ?? 0))),
      kategori: String(p.kategori ?? 'tshirt'),
      warna: String(p.warna ?? '#1d1f24'),
      gambar: p.gambar ? String(p.gambar) : null,
    }

    const saved = await prisma.portfolioItem.upsert({
      where: { id },
      update: data,
      create: { id, ...data },
    })
    return ok(serializePortfolio(saved))
  } catch (err) {
    return handleApiError(err)
  }
}
