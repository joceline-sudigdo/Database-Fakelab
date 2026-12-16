import { ApiError, mockRequest } from './api'
import { db } from '@/mock/db'
import { USE_API, post } from './http'
import type { User, UserRec } from '@/types'

type ApiUser = { id: number; nama: string; email: string; role: User['role']; aktif: boolean }
const fromApi = (u: ApiUser): User => ({ id: String(u.id), nama: u.nama, email: u.email, role: u.role, aktif: u.aktif })

const pub = (u: UserRec): User => ({ id: u.id, nama: u.nama, email: u.email, role: u.role, aktif: u.aktif })

// MOCK autentikasi — password disimpan di localStorage hanya untuk simulasi. Jangan dipakai di produksi.
export const authService = {
  // Mode API: login/daftar/keluar lewat backend (cookie httpOnly fakelab_token). Lainnya masih mock.
  login: (email: string, password: string): Promise<User> => USE_API
    ? post<ApiUser>('/auth/login', { email, password }).then(fromApi)
    : mockRequest<User>(() => {
    const u = db.users.get().find((x) => x.email.toLowerCase() === email.toLowerCase() && x.password === password)
    if (!u) throw new ApiError('Email atau kata sandi salah.', 401)
    if (!u.aktif) throw new ApiError('Akun dinonaktifkan. Hubungi pemilik.', 403)
    return pub(u)
  }),
  register: (nama: string, email: string, password: string): Promise<User> => USE_API
    ? post<ApiUser>('/auth/register', { nama, email, password }).then(fromApi)
    : mockRequest<User>(() => {
    const l = db.users.get()
    if (l.some((x) => x.email.toLowerCase() === email.toLowerCase())) throw new ApiError('Email sudah terdaftar.', 409)
    const u: UserRec = { id: 'u-' + crypto.randomUUID().slice(0, 8), nama, email, password, role: 'customer', aktif: true }
    db.users.set([...l, u]); return pub(u)
  }),
  logout: () => (USE_API ? post('/auth/logout').catch(() => undefined) : Promise.resolve()),
  updateProfile: (id: string, nama: string) => mockRequest<User>(() => {
    const l = db.users.get(); const u = l.find((x) => x.id === id)
    if (!u) throw new ApiError('Akun tidak ditemukan.', 404)
    u.nama = nama; db.users.set(l); return pub(u)
  }),
  listAdmins: () => mockRequest<User[]>(() => db.users.get().filter((u) => u.role === 'admin').map(pub)),
  createAdmin: (nama: string, email: string, password: string) => mockRequest<User>(() => {
    const l = db.users.get()
    if (l.some((x) => x.email.toLowerCase() === email.toLowerCase())) throw new ApiError('Email sudah terdaftar.', 409)
    const u: UserRec = { id: 'u-' + crypto.randomUUID().slice(0, 8), nama, email, password, role: 'admin', aktif: true }
    db.users.set([...l, u]); return pub(u)
  }),
  setActive: (id: string, aktif: boolean) => mockRequest(() => {
    const l = db.users.get(); const u = l.find((x) => x.id === id && x.role === 'admin')
    if (!u) throw new ApiError('Akun admin tidak ditemukan.', 404)
    u.aktif = aktif; db.users.set(l); return true
  }),
}
