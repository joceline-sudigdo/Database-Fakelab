import bcrypt from 'bcryptjs'
import crypto from 'node:crypto'
import { prisma } from '@/lib/prisma'
import { SESSION_COOKIE, signSessionToken } from '@/lib/auth'
import { fail, handleApiError, ok } from '@/lib/api-response'

export async function POST(req: Request) {
  try {
    const body = await req.json()
    const nama = String(body?.nama ?? '').trim()
    const email = String(body?.email ?? '').trim().toLowerCase()
    const password = String(body?.password ?? '')

    if (!nama || !email || password.length < 6) {
      return fail('Nama, email valid, dan kata sandi minimal 6 karakter wajib diisi.', 400)
    }

    const existing = await prisma.user.findUnique({ where: { email } })
    if (existing) return fail('Email sudah terdaftar.', 409)

    const passwordHash = await bcrypt.hash(password, 10)
    const user = await prisma.user.create({
      data: {
        id: 'u-' + crypto.randomUUID().slice(0, 8),
        nama,
        email,
        passwordHash,
        role: 'customer',
        aktif: true,
      },
      select: { id: true, nama: true, email: true, role: true, aktif: true },
    })

    const token = await signSessionToken({ sub: user.id, role: 'customer' })
    const res = ok(user, 201)
    res.cookies.set(SESSION_COOKIE, token, {
      httpOnly: true,
      sameSite: 'lax',
      path: '/',
      maxAge: 60 * 60 * 24 * 7,
    })
    return res
  } catch (err) {
    return handleApiError(err)
  }
}
