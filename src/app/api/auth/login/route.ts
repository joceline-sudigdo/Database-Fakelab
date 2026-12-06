import bcrypt from 'bcryptjs'
import crypto from 'node:crypto'
import { prisma } from '@/lib/prisma'
import { SESSION_COOKIE, signSessionToken } from '@/lib/auth'
import { fail, handleApiError, ok } from '@/lib/api-response'
import type { Role } from '@/types'

export async function POST(req: Request) {
  try {
    const body = await req.json()
    const email = String(body?.email ?? '').trim().toLowerCase()
    const password = String(body?.password ?? '')

    if (!email || !password) {
      return fail('Email dan kata sandi wajib diisi.', 400)
    }

    const user = await prisma.user.findUnique({ where: { email } })
    if (!user) return fail('Email atau kata sandi salah.', 401)

    const valid = await bcrypt.compare(password, user.passwordHash)
    if (!valid) return fail('Email atau kata sandi salah.', 401)
    if (!user.aktif) return fail('Akun dinonaktifkan. Hubungi pemilik.', 403)

    const role = user.role as Role
    const token = await signSessionToken({ sub: user.id, role })
    const res = ok({ id: user.id, nama: user.nama, email: user.email, role, aktif: user.aktif })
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

export async function DELETE() {
  const res = ok({ ok: true, id: crypto.randomUUID() })
  res.cookies.delete(SESSION_COOKIE)
  return res
}
