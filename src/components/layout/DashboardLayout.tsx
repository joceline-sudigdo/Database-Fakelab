'use client'
import type { ReactNode } from 'react'
import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { LogOut } from 'lucide-react'
import NavLink from './NavLink'
import ThemeToggle from './ThemeToggle'
import { useAuthStore } from '@/stores/authStore'

type Nav = { to: string; label: string }[]
const customerNav: Nav = [
  { to: '/customer/dashboard', label: 'Dashboard' }, { to: '/customer/orders', label: 'Pesanan Saya' },
  { to: '/customer/history', label: 'Riwayat' }, { to: '/customer/profile', label: 'Profil' },
]
const adminNav: Nav = [
  { to: '/admin/dashboard', label: 'Dashboard' }, { to: '/admin/orders', label: 'Pesanan Masuk' }, { to: '/admin/history', label: 'Riwayat Pesanan' },
  { to: '/admin/katalog', label: 'Katalog' }, { to: '/admin/barang', label: 'Barang' }, { to: '/admin/stok', label: 'Stok' },
  { to: '/admin/master', label: 'Master Opsi' }, { to: '/admin/portofolio', label: 'Portofolio' },
]
/** Menu khusus role owner di dalam panel admin. */
const ownerNav: Nav = [
  { to: '/admin/keuangan', label: 'Keuangan' }, { to: '/admin/laporan', label: 'Laporan Penjualan' },
  { to: '/admin/rekap-penjualan', label: 'Rekap Penjualan' }, { to: '/admin/akun-admin', label: 'Akun Admin' },
]

export default function DashboardLayout({ children }: { children: ReactNode }) {
  const user = useAuthStore((s) => s.user)
  const logout = useAuthStore((s) => s.logout)
  const router = useRouter()
  const pathname = usePathname()
  const customer = pathname.startsWith('/customer')
  const groups: { title?: string; items: Nav }[] = customer ? [{ items: customerNav }]
    : user?.role === 'owner' ? [{ title: 'Operasional', items: adminNav }, { title: 'Owner', items: ownerNav }] : [{ items: adminNav }]
  const link = ({ isActive }: { isActive: boolean }) =>
    `block whitespace-nowrap rounded-md px-3 py-2 text-sm transition-colors ${isActive ? 'bg-accent font-medium text-accent-foreground' : 'text-muted-foreground hover:bg-accent/60 hover:text-foreground'}`
  const out = () => { logout(); router.push('/') }

  return (
    <div className="min-h-screen lg:grid lg:grid-cols-[15rem_1fr]">
      <aside className="border-b bg-muted/40 lg:border-b-0 lg:border-r">
        <div className="p-4">
          <div className="flex items-center justify-between"><Link href="/" className="text-xl font-bold">FAKELAB</Link><ThemeToggle /></div>
          <p className="label-tech mt-1">{user?.nama} · {user?.role}</p>
        </div>
        <nav className="flex gap-1 overflow-x-auto px-3 pb-3 lg:flex-col lg:overflow-visible" aria-label="Navigasi dashboard">
          {groups.map((g, gi) => (
            <div key={gi} className="flex gap-1 lg:flex-col">
              {g.title && <p className="label-tech hidden px-3 pt-3 lg:block">{g.title}</p>}
              {g.items.map((n) => <NavLink key={n.to} href={n.to} className={link}>{n.label}</NavLink>)}
            </div>
          ))}
          <button className="btn btn-outline mt-2 hidden lg:flex" onClick={out}><LogOut className="h-4 w-4" /> Keluar</button>
        </nav>
      </aside>
      <main className="min-w-0 p-5 lg:p-8">
        {children}
        <button className="btn btn-outline mt-8 lg:hidden" onClick={out}><LogOut className="h-4 w-4" /> Keluar</button>
      </main>
    </div>
  )
}
