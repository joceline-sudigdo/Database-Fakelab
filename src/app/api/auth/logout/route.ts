import { SESSION_COOKIE } from '@/lib/auth'
import { ok } from '@/lib/api-response'

export async function POST() {
  const res = ok({ ok: true })
  res.cookies.delete(SESSION_COOKIE)
  return res
}
