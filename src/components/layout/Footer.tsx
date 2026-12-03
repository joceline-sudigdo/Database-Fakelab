import Link from 'next/link'
import { MessageCircle, Palette, Ruler, Truck } from 'lucide-react'
import Logo from './Logo'
import { categories, categoryLabel } from '@/utils/labels'

const head = 'mb-4 inline-block border-b-2 border-primary pb-1 font-display text-lg uppercase'
const item = 'font-mono text-[11px] font-bold uppercase tracking-widest text-foreground/75 hover:text-primary'

const perks = [
  { i: Palette, t: 'Desain sendiri di studio 3D' },
  { i: Ruler, t: 'Ukuran cetak akurat dalam cm' },
  { i: MessageCircle, t: 'Konsultasi gratis via WhatsApp' },
  { i: Truck, t: 'Dikirim atau ambil di workshop' },
]

export default function Footer() {
  return (
    <footer className="mt-24">
      <div className="border-y-2 border-primary bg-card">
        <ul className="mx-auto grid max-w-7xl gap-4 px-5 py-4 sm:grid-cols-2 lg:grid-cols-4">
          {perks.map(({ i: Icon, t }) => (
            <li key={t} className="flex items-center gap-2 font-mono text-[10px] font-bold uppercase tracking-widest"><Icon className="h-4 w-4 text-primary" /> {t}</li>
          ))}
        </ul>
      </div>
      <div className="mx-auto grid max-w-7xl gap-10 px-5 py-14 sm:grid-cols-2 lg:grid-cols-4">
        <div>
          <Logo sub={false} />
          <p className="mt-5 max-w-xs text-sm text-muted-foreground">Workshop sablon & produksi apparel custom untuk brand, komunitas, dan event. Rancang, cek 3D, tahu harganya, baru pesan.</p>
        </div>
        <div>
          <p className={head}>Workshop</p>
          <p className="font-display text-xl uppercase">FAKELAB Studio</p>
          <p className="mt-1 text-sm text-muted-foreground">Gresik, Jawa Timur</p>
          <p className="label-tech mt-4">Jam operasional</p>
          <p className="mt-1 font-mono text-xs">Senin – Sabtu · 09.00 – 17.00 WIB</p>
          <p className="font-mono text-xs text-primary">Minggu libur</p>
        </div>
        <div>
          <p className={head}>Produk</p>
          <ul className="grid grid-cols-2 gap-2 lg:grid-cols-1">
            {categories.map((c) => <li key={c}><Link className={item} href={`/katalog?kategori=${c}`}>{categoryLabel[c]}</Link></li>)}
          </ul>
        </div>
        <div>
          <p className={head}>Bantuan</p>
          <ul className="space-y-2">
            {[['/panduan', 'Panduan sablon & tinta'], ['/pricelist', 'Pricelist & simulasi'], ['/status-order', 'Lacak status order'], ['/portofolio', 'Portofolio'], ['/kontak', 'Hubungi kami']].map(([h, l]) => (
              <li key={h}><Link className={item} href={h}>{l}</Link></li>
            ))}
          </ul>
        </div>
      </div>
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 border-t border-border px-5 py-6">
        <p className="font-mono text-[10px] uppercase tracking-widest text-muted-foreground">© {new Date().getFullYear()} FAKELAB. Semua hak dilindungi.</p>
        <span className="rotate-1 border-2 border-border bg-card px-3 py-1.5 font-mono text-[10px] font-bold uppercase tracking-widest shadow-hard">Dicetak tangan · Gresik</span>
      </div>
    </footer>
  )
}
