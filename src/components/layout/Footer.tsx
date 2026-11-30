import Link from 'next/link'

export default function Footer() {
  return (
    <footer className="mt-24 border-t bg-muted/40">
      <div className="mx-auto grid max-w-7xl gap-8 px-5 py-12 md:grid-cols-3">
        <div>
          <p className="text-lg font-bold">FAKELAB</p>
          <p className="mt-2 max-w-xs text-sm text-muted-foreground">Produksi apparel custom, merchandise, dan sablon untuk brand, komunitas, dan event.</p>
        </div>
        <ul className="space-y-2 text-sm">
          <li><Link className="hover:underline" href="/katalog">Katalog Produk</Link></li>
          <li><Link className="hover:underline" href="/portofolio">Portofolio</Link></li>
          <li><Link className="hover:underline" href="/panduan">Panduan Sablon & Tinta</Link></li>
          <li><Link className="hover:underline" href="/pricelist">Pricelist & Simulasi</Link></li>
        </ul>
        <p className="label-tech self-end md:text-right">© {new Date().getFullYear()} FAKELAB</p>
      </div>
    </footer>
  )
}
