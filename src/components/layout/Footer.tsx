import Link from 'next/link'
import Logo from './Logo'
import { categories, categoryLabel } from '@/utils/labels'

const head = 'mb-4 text-xs font-bold uppercase tracking-[0.16em]'
const item = 'inline-block py-1.5 text-sm text-background/70 sm:py-0.5 hover:text-background hover:underline underline-offset-4'

export default function Footer() {
  return (
    <footer className="mt-24 bg-foreground text-background">
      {/* Wordmark besar */}
      <div className="overflow-hidden border-b border-background/15">
        <p className="mx-auto max-w-[1600px] select-none px-4 pt-10 font-display text-[19vw] font-extrabold uppercase leading-[0.8] tracking-tight text-primary [font-variation-settings:'wdth'_78] sm:px-6 lg:text-[15rem]" aria-hidden>Fakelab</p>
      </div>

      <div className="mx-auto grid max-w-[1600px] gap-10 px-4 py-14 sm:grid-cols-2 sm:px-6 lg:grid-cols-[1.4fr_1fr_1fr_1fr]">
        <div>
          <Logo invert />
          <p className="mt-5 max-w-sm text-sm text-background/70">Sablon & apparel custom untuk brand, komunitas, dan event. Rancang sendiri, lihat 3D-nya, tahu harganya, baru pesan.</p>
          <Link href="/customizer" className="btn btn-primary mt-6 hover:border-background hover:bg-background hover:text-foreground">Mulai desain →</Link>
        </div>
        <div>
          <p className={head}>Shop</p>
          <ul className="grid grid-cols-2 gap-2 sm:grid-cols-1">
            {categories.map((c) => <li key={c}><Link className={item} href={`/katalog?kategori=${c}`}>{categoryLabel[c]}</Link></li>)}
          </ul>
        </div>
        <div>
          <p className={head}>Bantuan</p>
          <ul className="space-y-2">
            {[['/panduan', 'Panduan sablon & tinta'], ['/pricelist', 'Pricelist & simulasi'], ['/status-order', 'Lacak pesanan'], ['/portofolio', 'Lookbook'], ['/kontak', 'Hubungi kami']].map(([h, l]) => (
              <li key={h}><Link className={item} href={h}>{l}</Link></li>
            ))}
          </ul>
        </div>
        <div>
          <p className={head}>Workshop</p>
          <p className="text-sm text-background/70">FAKELAB Studio<br />Gresik, Jawa Timur</p>
          <p className="mt-4 text-sm text-background/70">Senin – Sabtu<br />09.00 – 17.00 WIB</p>
        </div>
      </div>

      <div className="border-t border-background/15">
        <div className="mx-auto flex max-w-[1600px] flex-wrap items-center justify-between gap-3 px-4 py-5 text-[11px] uppercase tracking-[0.14em] text-background/60 sm:px-6">
          <p>© {new Date().getFullYear()} FAKELAB. Semua hak dilindungi.</p>
          <p className="flex gap-4"><Link href="/kredit-foto" className="hover:text-background hover:underline">Kredit foto</Link><span>Indonesia · IDR Rp</span></p>
        </div>
      </div>
    </footer>
  )
}
