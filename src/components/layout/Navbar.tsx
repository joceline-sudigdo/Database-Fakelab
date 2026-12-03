'use client'
import { useState } from 'react'
import Link from 'next/link'
import { Menu, MessageCircle, Radar, ShoppingCart, User, X } from 'lucide-react'
import NavLink from './NavLink'
import ThemeToggle from './ThemeToggle'
import Logo from './Logo'
import { useCartStore } from '@/stores/cartStore'
import { useAuthStore } from '@/stores/authStore'
import { waLink } from '@/utils/format'
import { homeFor } from '@/utils/nav'

const links = [
  { to: '/katalog', label: 'Katalog' },
  { to: '/pricelist', label: 'Harga & Simulasi' },
  { to: '/panduan', label: 'Panduan' },
  { to: '/portofolio', label: 'Portofolio' },
  { to: '/kontak', label: 'Kontak' },
]

const ticker = ['Desain sendiri', 'Lihat mockup 3D', 'Harga langsung keluar', 'Checkout langsung atau nego', 'Konsultasi WhatsApp', 'Tanpa biaya tersembunyi']

/** Pita merah berjalan di paling atas, seperti label produksi. */
export function Ticker() {
  const row = ticker.map((t) => `${t} ▌`).join('  ')
  return (
    <div className="overflow-hidden bg-primary py-1.5 text-primary-foreground" aria-hidden>
      <div className="marquee flex w-max gap-8 whitespace-nowrap font-mono text-[10px] font-bold uppercase tracking-[0.18em]">
        <span>{row}</span><span>{row}</span><span>{row}</span><span>{row}</span>
      </div>
    </div>
  )
}

export default function Navbar() {
  const [open, setOpen] = useState(false)
  const count = useCartStore((s) => s.items.length)
  const user = useAuthStore((s) => s.user)
  const linkCls = ({ isActive }: { isActive: boolean }) =>
    `px-2.5 py-1.5 font-mono text-[11px] font-bold uppercase tracking-widest transition-colors ${isActive ? 'bg-primary text-primary-foreground' : 'text-foreground/80 hover:text-primary'}`

  return (
    <header className="sticky top-0 z-40 border-b-2 border-border bg-background/95 backdrop-blur">
      <Ticker />
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4 sm:px-5">
        <Logo onClick={() => setOpen(false)} />

        <nav className="hidden items-center gap-1 xl:flex" aria-label="Navigasi utama">
          {links.map((l) => <NavLink key={l.to} href={l.to} className={linkCls}>{l.label}</NavLink>)}
          <NavLink href="/status-order" className={linkCls}><span className="inline-flex items-center gap-1.5"><Radar className="h-3.5 w-3.5" /> Lacak Order</span></NavLink>
        </nav>

        <div className="flex items-center gap-1.5">
          <Link href="/customizer" className="btn btn-cream mr-2 hidden h-9 md:inline-flex">Mulai Desain</Link>
          <ThemeToggle />
          <Link href="/keranjang" className="relative p-2 hover:text-primary" aria-label={`Keranjang, ${count} item`}>
            <ShoppingCart className="h-5 w-5" />
            {count > 0 && <span className="absolute -right-0.5 -top-0.5 grid h-5 min-w-5 place-items-center bg-primary px-1 font-mono text-[10px] font-bold text-primary-foreground">{count}</span>}
          </Link>
          <Link href={user ? homeFor[user.role] : '/login'} className="grid h-9 w-9 place-items-center rounded-full border-2 border-primary bg-primary/15 text-primary hover:bg-primary hover:text-primary-foreground" aria-label={user ? 'Dashboard' : 'Masuk'}>
            <User className="h-4 w-4" />
          </Link>
          <button className="p-2 hover:text-primary xl:hidden" onClick={() => setOpen((o) => !o)} aria-expanded={open} aria-label="Menu">
            {open ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      {open && (
        <nav className="border-t-2 border-border bg-background px-5 py-4 xl:hidden" aria-label="Navigasi seluler">
          <ul className="flex flex-col gap-2">
            {[...links, { to: '/status-order', label: 'Lacak Order' }].map((l) => <li key={l.to}><NavLink href={l.to} className={linkCls} onClick={() => setOpen(false)}>{l.label}</NavLink></li>)}
            <li className="grid gap-2 pt-2 sm:grid-cols-2">
              <Link href="/customizer" className="btn btn-cream" onClick={() => setOpen(false)}>Mulai Desain</Link>
              <a className="btn btn-primary" target="_blank" rel="noreferrer" href={waLink('Halo FAKELAB, saya ingin konsultasi.')}>
                <MessageCircle className="h-4 w-4" /> Konsultasi WA
              </a>
            </li>
          </ul>
        </nav>
      )}
    </header>
  )
}
