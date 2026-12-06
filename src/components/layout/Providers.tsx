'use client'
import { useEffect, type ReactNode } from 'react'
import { ThemeProvider } from 'next-themes'
import { useAuthStore } from '@/stores/authStore'
import { useCartStore } from '@/stores/cartStore'
import { useHydrated } from '@/stores/hydrationStore'
import { authService } from '@/services/auth.service'

export default function Providers({ children }: { children: ReactNode }) {
  const done = useHydrated((s) => s.set)
  useEffect(() => {
    Promise.all([useAuthStore.persist.rehydrate(), useCartStore.persist.rehydrate()])
      .then(() =>
        authService
          .me()
          .then(({ user }) => useAuthStore.getState().setUser(user))
          .catch(() => null),
      )
      .finally(done)
  }, [done])
  return (
    <ThemeProvider attribute="class" defaultTheme="dark" enableSystem={false} disableTransitionOnChange>
      {children}
    </ThemeProvider>
  )
}
