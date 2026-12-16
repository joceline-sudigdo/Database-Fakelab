import { apiFetch } from './api'
import type { User } from '@/types'

interface ApiUser {
  id: number | string
  nama: string
  email: string
  role: User['role']
  aktif: boolean
}

const toUser = (u: ApiUser): User => ({
  id: String(u.id),
  nama: u.nama,
  email: u.email,
  role: u.role,
  aktif: u.aktif,
})

export const authService = {
  login: async (email: string, password: string): Promise<User> => {
    const u = await apiFetch<ApiUser>('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    })
    return toUser(u)
  },

  register: async (nama: string, email: string, password: string): Promise<User> => {
    const u = await apiFetch<ApiUser>('/auth/register', {
      method: 'POST',
      body: JSON.stringify({ nama, email, password }),
    })
    return toUser(u)
  },

  logout: async (): Promise<void> => {
    await apiFetch('/auth/logout', { method: 'POST' })
  },

  updateProfile: async (_id: string, nama: string): Promise<User> => {
    const u = await apiFetch<ApiUser>('/auth/profile', {
      method: 'PATCH',
      body: JSON.stringify({ nama }),
    })
    return toUser(u)
  },

  listAdmins: async (): Promise<User[]> => {
    const list = await apiFetch<ApiUser[]>('/owner/admins')
    return list.map(toUser)
  },

  createAdmin: async (nama: string, email: string, password: string): Promise<User> => {
    const u = await apiFetch<ApiUser>('/owner/admins', {
      method: 'POST',
      body: JSON.stringify({ nama, email, password }),
    })
    return toUser(u)
  },

  setActive: async (id: string, aktif: boolean): Promise<boolean> => {
    await apiFetch(`/owner/admins/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify({ aktif }),
    })
    return true
  },
}
