'use client'
import ProductPhoto from '@/components/common/ProductPhoto'
import type { PortfolioItem } from '@/types'

/** Kartu lookbook: foto besar + keterangan ringkas. */
export default function PortfolioCard({ item }: { item: PortfolioItem }) {
  return (
    <article className="group">
      <div className="relative aspect-[4/5] overflow-hidden bg-muted">
        {/* Tanpa foto hasil produksi: tampilkan foto contoh kategori (ganti lewat Admin › Portofolio). */}
        <ProductPhoto src={item.gambar} kategori={item.kategori} alt={item.judul} warna={item.warna} className="transition-transform duration-500 group-hover:scale-105" />
        <span className="tag absolute left-2 top-2 sm:left-3 sm:top-3">{item.jumlah} pcs</span>
      </div>
      <h3 className="mt-3 text-lg leading-tight sm:text-2xl">{item.judul}</h3>
      {(item.teknik || item.bahan) && <p className="mt-1 text-[11px] uppercase tracking-[0.12em] text-muted-foreground sm:text-xs">{[item.teknik, item.bahan].filter(Boolean).join(' · ')}</p>}
    </article>
  )
}
