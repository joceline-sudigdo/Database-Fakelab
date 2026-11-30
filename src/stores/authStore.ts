import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import type { User } from '@/types'

interface AuthState { user: User | null; setUser: (u: User | null) => void; logout: () => void }

// MOCK sesi di localStorage. Guard rute hanya untuk navigasi, bukan otorisasi.
// skipHydration: dimuat ulang dari localStorage oleh <Providers> setelah mount agar HTML server & klien sama.
export const useAuthStore = create<AuthState>()(
  persist((set) => ({ user: null, setUser: (user) => set({ user }), logout: () => set({ user: null }) }), { name: 'fakelab-session', skipHydration: true }),
)
