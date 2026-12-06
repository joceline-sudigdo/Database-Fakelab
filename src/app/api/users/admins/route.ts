import bcrypt from 'bcryptjs'
import crypto from 'node:crypto'
import { prisma } from '@/lib/prisma'
import { requireRole } from '@/lib/auth'
import { fail, handleApiError, ok } from '@/lib/api-response'

export async function GET() {
  try {
    await requireRole(['owner'])
    const admins = await prisma.user.findMany({
      where: { role: 'admin' },
      select: { id: true, nama: true, email: true, role: true, aktif: true },
      orderBy: { createdAt: 'asc' },
    })
    return ok(admins)
  } catch (err) {
    return handleApiError(err)
  }
}

export async function POST(req: Request) {
  try {
    await requireRole(['owner'])
    const body = await req.json()
    const nama = String(body?.nama ?? '').trim()
    const email = String(body?.email ?? '').trim().toLowerCase()
    const password = String(body?.password ?? '')

    if (!nama || !email || password.length < 6) {
      return fail('Nama, email, dan kata sandi minimal 6 karakter wajib diisi.', 400)
    }

    const existing = await prisma.user.findUnique({ where: { email } })
    if (existing) return fail('Email sudah terdaftar.', 409)

    const passwordHash = await bcrypt.hash(password, 10)
    const admin = await prisma.user.create({
      data: {
        id: 'u-' + crypto.randomUUID().slice(0, 8),
        nama,
        email,
        passwordHash,
        role: 'admin',
        aktif: true,
      },
      select: { id: true, nama: true, email: true, role: true, aktif: true },
    })
    return ok(admin, 201)
  } catch (err) {
    return handleApiError(err)
  }
}
