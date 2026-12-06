import { SignJWT, jwtVerify } from 'jose'
import { cookies } from 'next/headers'
import { prisma } from './prisma'
import type { Role, User } from '@/types'

export const SESSION_COOKIE = 'fakelab_token'

function getSecret(): Uint8Array {
  const secret = process.env.JWT_SECRET || 'fakelab-dev-secret-change-in-production'
  return new TextEncoder().encode(secret)
}

export interface SessionPayload {
  sub: string
  role: Role
}

export async function signSessionToken(payload: SessionPayload): Promise<string> {
  return new SignJWT({ role: payload.role })
    .setProtectedHeader({ alg: 'HS256' })
    .setSubject(payload.sub)
    .setIssuedAt()
    .setExpirationTime('7d')
    .sign(getSecret())
}

export async function verifySessionToken(token: string): Promise<SessionPayload | null> {
  try {
    const { payload } = await jwtVerify(token, getSecret())
    if (!payload.sub || typeof payload.role !== 'string') return null
    return { sub: payload.sub, role: payload.role as Role }
  } catch {
    return null
  }
}

export async function getSessionUser(): Promise<User | null> {
  const cookieStore = await cookies()
  const token = cookieStore.get(SESSION_COOKIE)?.value
  if (!token) return null

  const payload = await verifySessionToken(token)
  if (!payload) return null

  const user = await prisma.user.findUnique({
    where: { id: payload.sub },
    select: { id: true, nama: true, email: true, role: true, aktif: true },
  })
  if (!user || !user.aktif) return null
  return { ...user, role: user.role as Role }
}

export class HttpError extends Error {
  constructor(
    message: string,
    public status = 400,
  ) {
    super(message)
  }
}

export async function requireAuth(): Promise<User> {
  const user = await getSessionUser()
  if (!user) throw new HttpError('Silakan masuk terlebih dahulu.', 401)
  return user
}

export async function requireRole(allowed: Role[]): Promise<User> {
  const user = await requireAuth()
  if (!allowed.includes(user.role)) {
    throw new HttpError('Anda tidak memiliki izin untuk mengakses fitur ini.', 403)
  }
  return user
}
