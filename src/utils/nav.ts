import type { Role } from '@/types'

/** Halaman awal setelah login. Owner memakai panel admin (dengan menu khusus owner). */
export const homeFor: Record<Role, string> = { customer: '/customer/dashboard', admin: '/admin/dashboard', owner: '/admin/dashboard' }
