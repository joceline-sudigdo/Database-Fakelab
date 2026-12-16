'use client'
import { useEffect, type ReactNode } from 'react'
import { usePathname, useRouter } from 'next/navigation'
import { useAuthStore } from '@/stores/authStore'
import { useStoresHydrated } from '@/stores/hydrationStore'
import type { Role } from '@/types'

// Guard ini hanya untuk navigasi UI. Otorisasi sebenarnya wajib dilakukan backend.
export default function RequireRole({ allow, children }: { allow: Role[]; children: ReactNode }) {
  const user = useAuthStore((s) => s.user)
  const ready = useStoresHydrated()
  const router = useRouter()
  const path = usePathname() ?? ''
  const ok = !!user && allow.includes(user.role)

  useEffect(() => {
    if (!ready || ok) return
    router.replace(user ? '/' : `/login?from=${encodeURIComponent(path)}`)
  }, [ready, ok, user, path, router])

  if (!ready || !ok) return <p className="p-10 text-sm text-muted-foreground" role="status">Memeriksa akses…</p>
  return <>{children}</>
}
