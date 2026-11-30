'use client'
import { useState } from 'react'
import Link from 'next/link'
import { Menu, MessageCircle, ShoppingCart, User, X } from 'lucide-react'
import NavLink from './NavLink'
import ThemeToggle from './ThemeToggle'
import { useCartStore } from '@/stores/cartStore'
import { useAuthStore } from '@/stores/authStore'
import { waLink } from '@/utils/format'
import { homeFor } from '@/utils/nav'

const links = [
  { to: '/katalog', label: 'Katalog Produk' },
  { to: '/customizer', label: 'Studio Customizer' },
  { to: '/panduan', label: 'Panduan Sablon & Tinta' },
  { to: '/pricelist', label: 'Pricelist & Simulasi' },
  { to: '/status-order', label: 'Status Order' },
  { to: '/kontak', label: 'Hubungi Kami' },
]

export default function Navbar() {
  const [open, setOpen] = useState(false)
  const count = useCartStore((s) => s.items.length)
  const user = useAuthStore((s) => s.user)
  const linkCls = ({ isActive }: { isActive: boolean }) =>
    `text-sm transition-colors hover:text-foreground ${isActive ? 'font-medium text-foreground' : 'text-muted-foreground'}`

  return (
    <header className="sticky top-0 z-40 border-b bg-background/95 backdrop-blur">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-5">
        <Link href="/" className="text-xl font-bold tracking-tight" onClick={() => setOpen(false)}>FAKELAB</Link>

        <nav className="hidden items-center gap-6 xl:flex" aria-label="Navigasi utama">
          {links.map((l) => <NavLink key={l.to} href={l.to} className={linkCls}>{l.label}</NavLink>)}
        </nav>

        <div className="flex items-center gap-1">
          <a className="btn btn-outline mr-1 hidden md:inline-flex" target="_blank" rel="noreferrer" href={waLink('Halo FAKELAB, saya ingin konsultasi.')}>
            <MessageCircle className="h-4 w-4" /> Konsultasi
          </a>
          <ThemeToggle />
          <Link href="/keranjang" className="relative rounded-md p-2 hover:bg-accent" aria-label={`Keranjang, ${count} item`}>
            <ShoppingCart className="h-5 w-5" />
            {count > 0 && <span className="absolute -right-0.5 -top-0.5 grid h-5 min-w-5 place-items-center rounded-full bg-primary px-1 text-[10px] font-bold text-primary-foreground">{count}</span>}
          </Link>
          <Link href={user ? homeFor[user.role] : '/login'} className="rounded-md p-2 hover:bg-accent" aria-label={user ? 'Dashboard' : 'Masuk'}>
            <User className="h-5 w-5" />
          </Link>
          <button className="rounded-md p-2 hover:bg-accent xl:hidden" onClick={() => setOpen((o) => !o)} aria-expanded={open} aria-label="Menu">
            {open ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      {open && (
        <nav className="border-t bg-background px-5 py-4 xl:hidden" aria-label="Navigasi seluler">
          <ul className="flex flex-col gap-3">
            {links.map((l) => <li key={l.to}><NavLink href={l.to} className={linkCls} onClick={() => setOpen(false)}>{l.label}</NavLink></li>)}
            <li>
              <a className="btn btn-primary w-full" target="_blank" rel="noreferrer" href={waLink('Halo FAKELAB, saya ingin konsultasi.')}>
                <MessageCircle className="h-4 w-4" /> Konsultasi via WhatsApp
              </a>
            </li>
          </ul>
        </nav>
      )}
    </header>
  )
}
