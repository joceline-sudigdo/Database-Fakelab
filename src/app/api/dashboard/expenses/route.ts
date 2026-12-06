import crypto from 'node:crypto'
import { prisma } from '@/lib/prisma'
import { requireRole } from '@/lib/auth'
import { fail, handleApiError, ok } from '@/lib/api-response'

export async function GET() {
  try {
    await requireRole(['owner'])
    const expenses = await prisma.expense.findMany({ orderBy: { tanggal: 'desc' } })
    return ok(expenses)
  } catch (err) {
    return handleApiError(err)
  }
}

export async function POST(req: Request) {
  try {
    await requireRole(['owner'])
    const body = await req.json()
    const tanggal = String(body?.tanggal ?? '').trim()
    const deskripsi = String(body?.deskripsi ?? '').trim()
    const jumlah = Number(body?.jumlah)

    if (!deskripsi || !Number.isInteger(jumlah) || jumlah <= 0 || !tanggal) {
      return fail('Isi tanggal, deskripsi, dan jumlah (bilangan bulat positif).', 400)
    }

    await prisma.expense.create({
      data: { id: crypto.randomUUID(), tanggal, deskripsi, jumlah },
    })
    return ok({ ok: true }, 201)
  } catch (err) {
    return handleApiError(err)
  }
}
