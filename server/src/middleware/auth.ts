import type { NextFunction, Request, Response } from 'express'
import jwt from 'jsonwebtoken'
import type { user_role } from '@prisma/client'
import { prisma } from '../lib/prisma'
import { AppError } from '../lib/errors'

export const SESSION_COOKIE = 'fakelab_token'

export interface AuthUser {
  id: number
  nama: string
  email: string
  telepon: string | null
  role: user_role
  aktif: boolean
}

declare global {
  namespace Express {
    interface Request {
      user?: AuthUser
    }
  }
}

function getJwtSecret(): string {
  return process.env.JWT_SECRET || 'fakelab-dev-jwt-secret-key-at-least-32-chars-long'
}

export function signToken(user: { id: number; role: user_role }): string {
  return jwt.sign({ sub: user.id, role: user.role }, getJwtSecret(), { expiresIn: '7d' })
}

export function setAuthCookie(res: Response, token: string): void {
  res.cookie(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: 7 * 24 * 60 * 60 * 1000,
  })
}

async function resolveUser(req: Request): Promise<AuthUser | null> {
  const token = req.cookies?.[SESSION_COOKIE]
  if (!token || typeof token !== 'string') return null

  try {
    const decoded = jwt.verify(token, getJwtSecret()) as unknown as { sub: number | string }
    const userId = Number(decoded.sub)
    if (!Number.isInteger(userId)) return null

    const user = await prisma.users.findUnique({
      where: { id: userId },
      select: { id: true, nama: true, email: true, telepon: true, role: true, aktif: true },
    })
    if (!user || !user.aktif) return null
    return user
  } catch {
    return null
  }
}

export async function optionalAuth(req: Request, _res: Response, next: NextFunction) {
  try {
    const user = await resolveUser(req)
    if (user) req.user = user
    next()
  } catch (err) {
    next(err)
  }
}

export async function requireAuth(req: Request, _res: Response, next: NextFunction) {
  try {
    const user = await resolveUser(req)
    if (!user) return next(new AppError(401, 'UNAUTHORIZED', 'Silakan masuk terlebih dahulu.'))
    req.user = user
    next()
  } catch (err) {
    next(err)
  }
}

export function requireRole(...roles: user_role[]) {
  return async (req: Request, res: Response, next: NextFunction) => {
    await requireAuth(req, res, (err) => {
      if (err) return next(err)
      if (!req.user || !roles.includes(req.user.role)) {
        return next(new AppError(403, 'FORBIDDEN', 'Anda tidak memiliki izin untuk mengakses fitur ini.'))
      }
      next()
    })
  }
}
