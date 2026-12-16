'use client'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import {
  BookOpen, Boxes, ChevronRight, CreditCard, FolderOpen, History, LayoutDashboard, ListChecks, LogOut, type LucideIcon,
  ClipboardList, Menu, PieChart, ReceiptText, Shirt, ShoppingBag, Store, Table2, Users, Wallet, X,
} from 'lucide-react'
import NavLink from './NavLink'
import Logo from './Logo'
import { Ticker } from './Navbar'
import { useAuthStore } from '@/stores/authStore'
import { authService } from '@/services/auth.service'
import { useStackedTables } from '@/hooks/useStackedTables'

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
  const mainRef = useRef<HTMLElement>(null)
  useStackedTables(mainRef)
  const groups: { title: string; items: Nav }[] = [
    { title: 'Operasional', items: operasionalNav }, { title: 'Manajemen', items: manajemenNav },
    ...(owner ? [{ title: 'Owner', items: ownerNav }] : []),
  ]
  const all = groups.flatMap((g) => g.items)
  const current = all.find((n) => pathname === n.to || pathname.startsWith(n.to + '/'))
  const detail = current && pathname !== current.to ? decodeURIComponent(pathname.slice(current.to.length + 1)) : null
  // Di bawah lg sidebar jadi drawer: tertutup saat pindah halaman, tombol Esc, atau ketuk latar.
  const [open, setOpen] = useState(false)
  useEffect(() => { setOpen(false) }, [pathname])
  // Drawer tertutup di layar kecil tidak boleh terjangkau Tab/pembaca layar.
  const [desktop, setDesktop] = useState(true)
  useEffect(() => {
    const mq = window.matchMedia('(min-width: 1024px)')
    const sync = () => { setDesktop(mq.matches); if (mq.matches) setOpen(false) }
    sync(); mq.addEventListener('change', sync)
    return () => mq.removeEventListener('change', sync)
  }, [])
  const hidden = !desktop && !open
  useEffect(() => {
    if (!open) return
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false) }
    document.addEventListener('keydown', esc)
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => { document.removeEventListener('keydown', esc); document.body.style.overflow = prev }
  }, [open])
  const link = ({ isActive }: { isActive: boolean }) =>
    `flex items-center gap-3 whitespace-nowrap px-6 py-2.5 font-code text-[13px] tracking-[0.08em] transition-colors ${isActive ? 'bg-brand font-bold text-white' : 'text-white/80 hover:bg-white/5 hover:text-white'}`

  return (
    <div className="admin-ui min-h-screen lg:grid lg:grid-cols-[16.5rem_1fr] print:block">
      {open && <div className="fixed inset-0 z-40 bg-black/50 lg:hidden" onClick={() => setOpen(false)} aria-hidden />}
      <aside id="admin-nav" ref={(el) => { el?.toggleAttribute('inert', hidden) }} aria-hidden={hidden || undefined}
        className={`fixed inset-y-0 left-0 z-50 flex w-[17rem] max-w-[85vw] flex-col bg-[#0a0a0a] text-white transition-transform duration-200 print:hidden lg:sticky lg:top-0 lg:z-auto lg:h-screen lg:w-auto lg:max-w-none lg:translate-x-0 ${open ? 'translate-x-0 shadow-2xl' : '-translate-x-full'}`}>
        <button type="button" className="absolute right-3 top-5 flex h-9 w-9 items-center justify-center rounded-field text-white/70 hover:bg-white/10 hover:text-white lg:hidden" onClick={() => setOpen(false)} aria-label="Tutup menu">
          <X className="h-5 w-5" />
        </button>
        <Link href="/" className="flex items-center gap-3 px-6 pb-4 pt-6" aria-label="FAKELAB, beranda">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/logo-f.png" alt="" width={44} height={44} className="h-11 w-11 shrink-0" />
          <span className="font-gothic text-[1.55rem] leading-[0.95]">Fakelab<br />Website</span>
        </Link>
        <nav className="flex flex-1 flex-col overflow-y-auto pb-3" aria-label="Navigasi panel">
          {groups.map((g) => (
            <div key={g.title} className="flex flex-col">
              <p className="px-6 pb-2 pt-5 font-code text-[10px] uppercase tracking-[0.22em] text-white/45">{g.title}</p>
              {g.items.map((n) => {
                const Icon = n.icon
                return <NavLink key={n.to} href={n.to} className={link}>{Icon && <Icon className="h-[18px] w-[18px] shrink-0" aria-hidden />}{n.label}</NavLink>
              })}
            </div>
          ))}
        </nav>
        <div className="space-y-3 p-5">
          <div className="flex items-center gap-3 rounded-field bg-white/[0.08] p-3">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-field bg-brand font-code text-xs font-bold">{initials(user?.nama)}</span>
            <span className="min-w-0"><span className="block truncate text-sm font-semibold">{user?.nama}</span>
              <span className="block font-code text-[10px] uppercase tracking-[0.16em] text-white/50">{user?.role}</span></span>
          </div>
          <button className="btn btn-primary w-full rounded-field normal-case tracking-[0.12em]" onClick={out}><LogOut className="h-4 w-4" /> Keluar</button>
        </div>
      </aside>

      <div className="min-w-0">
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-3 border-b border-border bg-card px-4 print:hidden sm:px-5 lg:static lg:px-9">
          <button type="button" className="btn btn-outline h-9 shrink-0 px-2.5 lg:hidden" onClick={() => setOpen(true)}
            aria-label="Buka menu panel" aria-expanded={open} aria-controls="admin-nav"><Menu className="h-5 w-5" /></button>
          <nav aria-label="Breadcrumb" className="flex min-w-0 flex-1 items-center gap-2 text-sm">
            <span className="hidden text-muted-foreground sm:inline">{owner ? 'Owner' : 'Admin'}</span>
            <ChevronRight className="hidden h-3.5 w-3.5 text-muted-foreground sm:block" aria-hidden />
            {detail ? (<>
              <Link href={current!.to} className="shrink-0 text-muted-foreground hover:text-foreground">{current!.label}</Link>
              <ChevronRight className="h-3.5 w-3.5 text-muted-foreground" aria-hidden />
              <span className="truncate font-code font-semibold">{detail}</span>
            </>) : <span className="font-semibold">{current?.label ?? 'Panel'}</span>}
          </nav>
                    <span className="hidden items-center gap-2 font-code text-[11px] uppercase tracking-[0.16em] text-muted-foreground lg:flex">
            <ReceiptText className="h-4 w-4" aria-hidden /> Panel {owner ? 'owner' : 'admin'}
          </span>
        </header>
        <main ref={mainRef} className="stack-tables mx-auto max-w-[1400px] px-4 py-6 sm:px-5 sm:py-8 lg:px-9 lg:py-10">{children}</main>
      </div>
    </div>
  )
}

function CustomerShell({ children }: { children: ReactNode }) {
  const user = useAuthStore((s) => s.user)
  const out = useLogout()
  const mainRef = useRef<HTMLElement>(null)
  useStackedTables(mainRef)
  const link = ({ isActive }: { isActive: boolean }) =>
    `block truncate border-l-4 px-3 py-2.5 font-mono text-[11px] font-bold uppercase tracking-widest transition-colors ${isActive ? 'border-primary bg-primary/10 text-foreground' : 'border-transparent text-muted-foreground hover:border-border hover:text-foreground'}`
  return (
    <div className="min-h-screen">
      <div className="print:hidden"><Ticker /></div>
      <div className="lg:grid lg:grid-cols-[16rem_1fr] print:block">
      <aside className="print:hidden border-b-2 bg-card lg:min-h-[calc(100vh-1.75rem)] lg:border-b-0 lg:border-r-2">
        <div className="p-4">
          <div className="flex items-center justify-between gap-3">
            <Logo sub={false} />
            {/* HP/tablet: jalan pintas kembali ke toko */}
            <div className="flex items-center gap-1 lg:hidden">
              <Link href="/katalog" className="flex h-10 items-center gap-1.5 px-2 font-mono text-[11px] font-bold uppercase tracking-widest hover:text-primary"><Store className="h-4 w-4" aria-hidden /> Belanja</Link>
              <Link href="/keranjang" className="flex h-10 w-10 items-center justify-center hover:text-primary" aria-label="Keranjang"><ShoppingBag className="h-5 w-5" /></Link>
            </div>
          </div>
          <p className="mt-4 truncate border border-border px-2 py-1.5 font-mono text-[10px] uppercase tracking-widest text-muted-foreground"><span className="text-primary">●</span> {user?.nama} · {user?.role}</p>
        </div>
        <nav className="grid grid-cols-2 gap-1 px-3 pb-3 sm:flex sm:overflow-x-auto lg:flex-col lg:overflow-visible" aria-label="Navigasi dashboard">
          {customerNav.map((n) => <NavLink key={n.to} href={n.to} className={link}>{n.label}</NavLink>)}
          <button className="btn btn-outline mt-2 hidden lg:flex" onClick={out}><LogOut className="h-4 w-4" /> Keluar</button>
        </nav>
      </aside>
      <main ref={mainRef} className="stack-tables min-w-0 px-4 py-5 sm:p-5 lg:p-8">
        {children}
        <button className="btn btn-outline mt-8 lg:hidden print:hidden" onClick={out}><LogOut className="h-4 w-4" /> Keluar</button>
      </main>
      </div>
    </div>
  )
}
