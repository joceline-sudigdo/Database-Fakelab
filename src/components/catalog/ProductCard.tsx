'use client'
import Link from 'next/link'
import GarmentArt from '@/components/common/GarmentArt'
import { categoryLabel } from '@/utils/labels'
import { formatRupiah } from '@/utils/format'
import type { Product } from '@/types'

/** Kartu produk gaya toko streetwear: foto besar, nama & harga ringkas di bawah. */
export default function ProductCard({ p, badge }: { p: Product; badge?: string }) {
  return (
    <article className="group">
      <div className="relative aspect-[4/5] overflow-hidden bg-muted">
        <Link href={`/katalog/${p.id}`} className="absolute inset-0" aria-label={`Detail ${p.nama}`}>
          {/* Slot foto: ganti GarmentArt dengan <img> produk asli bila tersedia */}
          <GarmentArt kategori={p.kategori} warna="#ffffff" className="absolute inset-[14%] h-[72%] w-[72%] transition-transform duration-500 group-hover:scale-105" />
        </Link>
        {badge && <span className="tag pointer-events-none absolute left-3 top-3 bg-primary text-primary-foreground">{badge}</span>}
        <span className="pointer-events-none absolute right-3 top-3 text-[10px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">MOQ {p.minimalOrder}</span>
        {/* Tombol cepat: muncul saat hover di desktop, selalu tampil di layar kecil */}
        <Link href={`/customizer?produk=${p.id}`}
          className="btn btn-cream absolute inset-x-3 bottom-3 h-10 transition-all md:translate-y-2 md:opacity-0 md:group-hover:translate-y-0 md:group-hover:opacity-100 md:focus-visible:translate-y-0 md:focus-visible:opacity-100">
          Desain sekarang
        </Link>
      </div>
      <div className="mt-3 flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="truncate font-sans text-sm font-bold normal-case tracking-normal [font-stretch:100%]"><Link href={`/katalog/${p.id}`} className="underline-offset-4 hover:underline">{p.nama}</Link></h3>
          <p className="text-xs text-muted-foreground">{categoryLabel[p.kategori]}</p>
        </div>
        <p className="shrink-0 text-sm font-semibold">{formatRupiah(p.hargaDasar)}</p>
      </div>
    </article>
  )
}
