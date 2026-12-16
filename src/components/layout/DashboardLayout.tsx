'use client'
import type { ReactNode } from 'react'
import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import {
  BookOpen, Boxes, ChevronRight, CreditCard, FolderOpen, History, LayoutDashboard, ListChecks, LogOut, type LucideIcon,
  ClipboardList, PieChart, ReceiptText, Shirt, Table2, Users, Wallet,
} from 'lucide-react'
import NavLink from './NavLink'
import Logo from './Logo'
import { Ticker } from './Navbar'
import { useAuthStore } from '@/stores/authStore'
import { authService } from '@/services/auth.service'

type Nav = { to: string; label: string; icon?: LucideIcon }[]
const customerNav: Nav = [
  { to: '/customer/dashboard', label: 'Dashboard' }, { to: '/customer/orders', label: 'Pesanan Saya' },
  { to: '/customer/history', label: 'Riwayat' }, { to: '/customer/profile', label: 'Profil' },
]
const operasionalNav: Nav = [
  { to: '/admin/dashboard', label: 'Dashboard', icon: LayoutDashboard }, { to: '/admin/orders', label: 'Pesanan Masuk', icon: ClipboardList },
  { to: '/admin/pembayaran', label: 'Pembayaran', icon: CreditCard }, { to: '/admin/history', label: 'Riwayat Pesanan', icon: History },
]
const manajemenNav: Nav = [
  { to: '/admin/katalog', label: 'Katalog', icon: BookOpen }, { to: '/admin/barang', label: 'Barang', icon: Shirt },
  { to: '/admin/stok', label: 'Stok', icon: Boxes }, { to: '/admin/master', label: 'Master Opsi', icon: ListChecks },
  { to: '/admin/portofolio', label: 'Portofolio', icon: FolderOpen },
]
/** Menu khusus role owner di dalam panel admin. */
const ownerNav: Nav = [
  { to: '/admin/keuangan', label: 'Keuangan', icon: Wallet }, { to: '/admin/laporan', label: 'Laporan Penjualan', icon: PieChart },
  { to: '/admin/rekap-penjualan', label: 'Rekap Penjualan', icon: Table2 }, { to: '/admin/akun-admin', label: 'Akun Admin', icon: Users },
]

const initials = (nama?: string) => (nama ?? '?').split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join('').toUpperCase()

export default function DashboardLayout({ children }: { children: ReactNode }) {
  const pathname = usePathname() ?? ''
  return pathname.startsWith('/customer') ? <CustomerShell>{children}</CustomerShell> : <AdminShell>{children}</AdminShell>
}

function useLogout() {
  const logout = useAuthStore((s) => s.logout)
  const router = useRouter()
  return () => { void authService.logout(); logout(); router.push('/') }
}

/** Panel admin & owner: sidebar hitam, latar krem, topbar breadcrumb (lihat .admin-ui di globals.css). */
function AdminShell({ children }: { children: ReactNode }) {
  const user = useAuthStore((s) => s.user)
  const pathname = usePathname() ?? ''
  const out = useLogout()
  const owner = user?.role === 'owner'
  const groups: { title: string; items: Nav }[] = [
    { title: 'Operasional', items: operasionalNav }, { title: 'Manajemen', items: manajemenNav },
    ...(owner ? [{ title: 'Owner', items: ownerNav }] : []),
  ]
  const all = groups.flatMap((g) => g.items)
  const current = all.find((n) => pathname === n.to || pathname.startsWith(n.to + '/'))
  const detail = current && pathname !== current.to ? decodeURIComponent(pathname.slice(current.to.length + 1)) : null
  const link = ({ isActive }: { isActive: boolean }) =>
    `flex items-center gap-3 whitespace-nowrap px-6 py-2.5 font-code text-[13px] tracking-[0.08em] transition-colors ${isActive ? 'bg-brand font-bold text-white' : 'text-white/80 hover:bg-white/5 hover:text-white'}`

  return (
    <div className="admin-ui min-h-screen lg:grid lg:grid-cols-[16.5rem_1fr] print:block">
      <aside className="flex flex-col bg-[#0a0a0a] text-white print:hidden lg:sticky lg:top-0 lg:h-screen">
        <Link href="/" className="flex items-center gap-3 px-6 pb-4 pt-6" aria-label="FAKELAB, beranda">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/logo-f.png" alt="" width={44} height={44} className="h-11 w-11 shrink-0" />
          <span className="font-gothic text-[1.55rem] leading-[0.95]">Fakelab<br />Website</span>
        </Link>
        <nav className="flex gap-1 overflow-x-auto pb-3 lg:flex-1 lg:flex-col lg:gap-0 lg:overflow-y-auto" aria-label="Navigasi panel">
          {groups.map((g) => (
            <div key={g.title} className="flex lg:flex-col">
              <p className="hidden px-6 pb-2 pt-5 font-code text-[10px] uppercase tracking-[0.22em] text-white/45 lg:block">{g.title}</p>
              {g.items.map((n) => {
                const Icon = n.icon
                return <NavLink key={n.to} href={n.to} className={link}>{Icon && <Icon className="h-[18px] w-[18px] shrink-0" aria-hidden />}{n.label}</NavLink>
              })}
            </div>
          ))}
        </nav>
        <div className="hidden space-y-3 p-5 lg:block">
          <div className="flex items-center gap-3 rounded-field bg-white/[0.08] p-3">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-field bg-brand font-code text-xs font-bold">{initials(user?.nama)}</span>
            <span className="min-w-0"><span className="block truncate text-sm font-semibold">{user?.nama}</span>
              <span className="block font-code text-[10px] uppercase tracking-[0.16em] text-white/50">{user?.role}</span></span>
          </div>
          <button className="btn btn-primary w-full rounded-field normal-case tracking-[0.12em]" onClick={out}><LogOut className="h-4 w-4" /> Keluar</button>
        </div>
      </aside>

      <div className="min-w-0">
        <header className="flex h-16 items-center justify-between gap-4 border-b border-border bg-card px-5 print:hidden lg:px-9">
          <nav aria-label="Breadcrumb" className="flex min-w-0 items-center gap-2 text-sm">
            <span className="text-muted-foreground">{owner ? 'Owner' : 'Admin'}</span>
            <ChevronRight className="h-3.5 w-3.5 text-muted-foreground" aria-hidden />
            {detail ? (<>
              <Link href={current!.to} className="text-muted-foreground hover:text-foreground">{current!.label}</Link>
              <ChevronRight className="h-3.5 w-3.5 text-muted-foreground" aria-hidden />
              <span className="truncate font-code font-semibold">{detail}</span>
            </>) : <span className="font-semibold">{current?.label ?? 'Panel'}</span>}
          </nav>
          <button className="btn btn-outline h-9 px-3 lg:hidden" onClick={out} aria-label="Keluar"><LogOut className="h-4 w-4" /></button>
          <span className="hidden items-center gap-2 font-code text-[11px] uppercase tracking-[0.16em] text-muted-foreground lg:flex">
            <ReceiptText className="h-4 w-4" aria-hidden /> Panel {owner ? 'owner' : 'admin'}
          </span>
        </header>
        <main className="mx-auto max-w-[1400px] px-5 py-8 lg:px-9 lg:py-10">{children}</main>
      </div>
    </div>
  )
}

function CustomerShell({ children }: { children: ReactNode }) {
  const user = useAuthStore((s) => s.user)
  const out = useLogout()
  const link = ({ isActive }: { isActive: boolean }) =>
    `block whitespace-nowrap border-l-4 px-3 py-2 font-mono text-[11px] font-bold uppercase tracking-widest transition-colors ${isActive ? 'border-primary bg-primary/10 text-foreground' : 'border-transparent text-muted-foreground hover:border-border hover:text-foreground'}`
  return (
    <div className="min-h-screen">
      <div className="print:hidden"><Ticker /></div>
      <div className="lg:grid lg:grid-cols-[16rem_1fr] print:block">
      <aside className="print:hidden border-b-2 bg-card lg:min-h-[calc(100vh-1.75rem)] lg:border-b-0 lg:border-r-2">
        <div className="p-4">
          <Logo sub={false} />
          <p className="mt-4 border border-border px-2 py-1.5 font-mono text-[10px] uppercase tracking-widest text-muted-foreground"><span className="text-primary">●</span> {user?.nama} · {user?.role}</p>
        </div>
        <nav className="flex gap-1 overflow-x-auto px-3 pb-3 lg:flex-col lg:overflow-visible" aria-label="Navigasi dashboard">
          {customerNav.map((n) => <NavLink key={n.to} href={n.to} className={link}>{n.label}</NavLink>)}
          <button className="btn btn-outline mt-2 hidden lg:flex" onClick={out}><LogOut className="h-4 w-4" /> Keluar</button>
        </nav>
      </aside>
      <main className="min-w-0 p-5 lg:p-8">
        {children}
        <button className="btn btn-outline mt-8 lg:hidden print:hidden" onClick={out}><LogOut className="h-4 w-4" /> Keluar</button>
      </main>
      </div>
    </div>
  )
}
