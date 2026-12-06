import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import type { User } from '@/types'

interface AuthState {
  user: User | null
  setUser: (u: User | null) => void
  logout: () => void
}

export const useAuthStore = create<AuthState>()(
  persist(
    (set) => ({
      user: null,
      setUser: (user) => set({ user }),
      logout: () => {
        set({ user: null })
        if (typeof window !== 'undefined') {
          fetch('/api/auth/logout', { method: 'POST', credentials: 'include' }).catch(() => null)
        }
      },
    }),
    { name: 'fakelab-session', skipHydration: true },
  ),
)
