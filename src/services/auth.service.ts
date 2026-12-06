import { apiRequest } from './api'
import type { User } from '@/types'

export const authService = {
  login: (email: string, password: string) =>
    apiRequest<User>('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    }),
  register: (nama: string, email: string, password: string) =>
    apiRequest<User>('/auth/register', {
      method: 'POST',
      body: JSON.stringify({ nama, email, password }),
    }),
  logout: () => apiRequest<{ ok: boolean }>('/auth/logout', { method: 'POST' }),
  me: () => apiRequest<{ user: User | null }>('/auth/me'),
  updateProfile: (_id: string, nama: string) =>
    apiRequest<User>('/auth/profile', {
      method: 'PATCH',
      body: JSON.stringify({ nama }),
    }),
  listAdmins: () => apiRequest<User[]>('/users/admins'),
  createAdmin: (nama: string, email: string, password: string) =>
    apiRequest<User>('/users/admins', {
      method: 'POST',
      body: JSON.stringify({ nama, email, password }),
    }),
  setActive: (id: string, aktif: boolean) =>
    apiRequest<{ ok: boolean }>(`/users/admins/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify({ aktif }),
    }).then(() => true),
}
