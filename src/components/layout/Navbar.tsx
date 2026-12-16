'use client'
import { useEffect, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { Menu, Search, ShoppingBag, User, X } from 'lucide-react'
import NavLink from './NavLink'
import Logo from './Logo'
import { useCartStore } from '@/stores/cartStore'
import { useAuthStore } from '@/stores/authStore'
import { homeFor } from '@/utils/nav'

const left = [
  { to: '/katalog', label: 'Shop' },
  { to: '/customizer', label: 'Studio 3D' },
  { to: '/pricelist', label: 'Harga' },
  { to: '/portofolio', label: 'Lookbook' },
]
const right = [
  { to: '/panduan', label: 'Panduan' },
  { to: '/status-order', label: 'Lacak Order' },
  { to: '/kontak', label: 'Kontak' },
]

const ticker = ['Gratis konsultasi desain via WhatsApp', 'Mulai 12 pcs', 'Mockup 3D & estimasi harga langsung', 'Diskon grosir otomatis', 'Bisa nego untuk order besar']

/** Pita pengumuman hitam di paling atas. */
export function Ticker() {
  const row = ticker.join('   ✦   ')
  return (
    <div className="overflow-hidden bg-foreground py-2 text-background" aria-hidden>
      <div className="marquee flex w-max gap-12 whitespace-nowrap text-[11px] font-semibold uppercase tracking-[0.16em]">
        <span>{row}   ✦</span><span>{row}   ✦</span><span>{row}   ✦</span><span>{row}   ✦</span>
      </div>
    </div>
  )
}

export default function Navbar() {
  const [open, setOpen] = useState(false)
  const [cari, setCari] = useState(false)
  const [q, setQ] = useState('')
  const router = useRouter()
  const count = useCartStore((s) => s.items.length)
  const user = useAuthStore((s) => s.user)
  useEffect(() => { document.body.style.overflow = open ? 'hidden' : '' }, [open])

  const linkCls = ({ isActive }: { isActive: boolean }) =>
    `text-xs font-bold uppercase tracking-[0.14em] underline-offset-[6px] decoration-2 hover:underline ${isActive ? 'underline decoration-primary' : ''}`
  const submit = (e: React.FormEvent) => { e.preventDefault(); setCari(false); router.push(`/katalog${q.trim() ? `?q=${encodeURIComponent(q.trim())}` : ''}`) }
  const icon = 'grid h-10 w-10 place-items-center hover:text-primary'

  return (
    <header className="sticky top-0 z-40 bg-background">
      <Ticker />
      <div className="border-b border-border">
        <div className="mx-auto grid h-16 max-w-[1600px] grid-cols-[1fr_auto_1fr] items-center gap-4 px-4 sm:px-6">
          <div className="flex items-center gap-6">
            <button className={`${icon} -ml-2 lg:hidden`} onClick={() => setOpen(true)} aria-label="Buka menu"><Menu className="h-5 w-5" /></button>
            <nav className="hidden items-center gap-6 lg:flex" aria-label="Navigasi utama">
              {left.map((l) => <NavLink key={l.to} href={l.to} className={linkCls}>{l.label}</NavLink>)}
            </nav>
          </div>

          <Logo onClick={() => setOpen(false)} />

          <div className="flex items-center justify-end gap-6">
            <nav className="hidden items-center gap-6 xl:flex" aria-label="Navigasi bantuan">
              {right.map((l) => <NavLink key={l.to} href={l.to} className={linkCls}>{l.label}</NavLink>)}
            </nav>
            <div className="flex items-center">
              <button className={`${icon} hidden sm:grid`} onClick={() => setCari((c) => !c)} aria-label="Cari produk" aria-expanded={cari}><Search className="h-5 w-5" /></button>
              <Link href={user ? homeFor[user.role] : '/login'} className={icon} aria-label={user ? 'Akun saya' : 'Masuk'}><User className="h-5 w-5" /></Link>
              <Link href="/keranjang" className={`${icon} relative`} aria-label={`Keranjang, ${count} item`}>
                <ShoppingBag className="h-5 w-5" />
                {count > 0 && <span className="absolute right-0.5 top-0.5 grid h-[18px] min-w-[18px] place-items-center rounded-full bg-primary px-1 text-[10px] font-bold text-primary-foreground">{count}</span>}
              </Link>
            </div>
          </div>
        </div>
      </div>

      {cari && (
        <form onSubmit={submit} className="border-b border-border bg-background">
          <div className="mx-auto flex max-w-[1600px] items-center gap-3 px-4 py-3 sm:px-6">
            <Search className="h-5 w-5 text-muted-foreground" />
            <input autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder="Cari kaos, hoodie, totebag…" aria-label="Cari produk"
              className="h-10 flex-1 bg-transparent text-lg font-semibold uppercase tracking-wide outline-none placeholder:text-muted-foreground/60" />
            <button type="button" onClick={() => setCari(false)} className={icon} aria-label="Tutup pencarian"><X className="h-5 w-5" /></button>
          </div>
        </form>
      )}

      {/* Menu laci seluler */}
      {open && (
        <div className="fixed inset-0 z-50 lg:hidden" role="dialog" aria-modal="true" aria-label="Menu">
          <button className="absolute inset-0 bg-foreground/40" onClick={() => setOpen(false)} aria-label="Tutup menu" />
          <nav className="absolute inset-y-0 left-0 flex w-[85%] max-w-sm flex-col bg-background">
            <div className="flex h-16 items-center justify-between border-b border-border px-4">
              <Logo onClick={() => setOpen(false)} />
              <button className={icon} onClick={() => setOpen(false)} aria-label="Tutup menu"><X className="h-5 w-5" /></button>
            </div>
            <ul className="flex-1 overflow-y-auto">
              {[...left, ...right].map((l) => (
                <li key={l.to} className="border-b border-border">
                  <Link href={l.to} onClick={() => setOpen(false)} className="flex items-center justify-between px-4 py-4 font-display text-2xl font-extrabold uppercase [font-stretch:78%] hover:text-primary">{l.label}<span aria-hidden>→</span></Link>
                </li>
              ))}
            </ul>
            <div className="grid gap-2 p-4">
              <Link href="/customizer" onClick={() => setOpen(false)} className="btn btn-primary">Mulai desain</Link>
              <Link href={user ? homeFor[user.role] : '/login'} onClick={() => setOpen(false)} className="btn btn-outline">{user ? 'Akun saya' : 'Masuk / Daftar'}</Link>
            </div>
          </nav>
        </div>
      )}
    </header>
  )
}
