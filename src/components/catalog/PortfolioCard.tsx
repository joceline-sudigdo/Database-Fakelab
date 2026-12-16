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
        <span className="tag absolute left-3 top-3">{item.jumlah} pcs</span>
      </div>
      <h3 className="mt-3 text-2xl">{item.judul}</h3>
      <p className="mt-1 text-xs uppercase tracking-[0.12em] text-muted-foreground">{item.teknik} · {item.bahan}</p>
    </article>
  )
}
