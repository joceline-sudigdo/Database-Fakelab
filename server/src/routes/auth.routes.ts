import { Router } from 'express'
import bcrypt from 'bcryptjs'
import { z } from 'zod'
import { prisma } from '../lib/prisma'
import { AppError } from '../lib/errors'
import { requireAuth, SESSION_COOKIE, setAuthCookie, signToken } from '../middleware/auth'

const router = Router()

const registerSchema = z.object({
  nama: z.string().trim().min(1, 'Nama wajib diisi').max(100),
  email: z.string().trim().email('Email tidak valid').max(150),
  telepon: z.string().trim().max(20).optional().nullable(),
  password: z.string().min(6, 'Kata sandi minimal 6 karakter'),
})

const loginSchema = z.object({
  email: z.string().trim().email(),
  password: z.string().min(1),
})

const profileSchema = z.object({
  nama: z.string().trim().min(1).max(100),
  telepon: z.string().trim().max(20).optional().nullable(),
})

router.post('/register', async (req, res, next) => {
  try {
    const body = registerSchema.parse(req.body)
    const email = body.email.toLowerCase()

    const existing = await prisma.users.findUnique({ where: { email } })
    if (existing) throw new AppError(409, 'EMAIL_EXISTS', 'Email sudah terdaftar.')

    const password_hash = await bcrypt.hash(body.password, 10)
    const user = await prisma.users.create({
      data: {
        nama: body.nama,
        email,
        telepon: body.telepon ?? null,
        password_hash,
        role: 'customer',
        aktif: true,
      },
      select: { id: true, nama: true, email: true, telepon: true, role: true, aktif: true, created_at: true },
    })

    const token = signToken(user)
    setAuthCookie(res, token)
    res.status(201).json({ data: user })
  } catch (err) {
    next(err)
  }
})

router.post('/login', async (req, res, next) => {
  try {
    const body = loginSchema.parse(req.body)
    const email = body.email.toLowerCase()

    const user = await prisma.users.findUnique({ where: { email } })
    if (!user) throw new AppError(401, 'INVALID_CREDENTIALS', 'Email atau kata sandi salah.')

    const valid = await bcrypt.compare(body.password, user.password_hash)
    if (!valid) throw new AppError(401, 'INVALID_CREDENTIALS', 'Email atau kata sandi salah.')
    if (!user.aktif) throw new AppError(403, 'ACCOUNT_INACTIVE', 'Akun dinonaktifkan. Hubungi pemilik.')

    const token = signToken(user)
    setAuthCookie(res, token)
    res.json({
      data: {
        id: user.id,
        nama: user.nama,
        email: user.email,
        telepon: user.telepon,
        role: user.role,
        aktif: user.aktif,
        created_at: user.created_at,
      },
    })
  } catch (err) {
    next(err)
  }
})

router.post('/logout', (_req, res) => {
  res.clearCookie(SESSION_COOKIE, { path: '/' })
  res.json({ data: { ok: true } })
})

router.get('/me', requireAuth, (req, res) => {
  res.json({ data: req.user })
})

router.patch('/profile', requireAuth, async (req, res, next) => {
  try {
    const body = profileSchema.parse(req.body)
    const updated = await prisma.users.update({
      where: { id: req.user!.id },
      data: { nama: body.nama, ...(body.telepon !== undefined ? { telepon: body.telepon } : {}) },
      select: { id: true, nama: true, email: true, telepon: true, role: true, aktif: true, created_at: true },
    })
    res.json({ data: updated })
  } catch (err) {
    next(err)
  }
})

export default router
