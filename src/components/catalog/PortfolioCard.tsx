'use client'
import GarmentArt from '@/components/common/GarmentArt'
import type { PortfolioItem } from '@/types'

/** Kartu lookbook: foto besar + keterangan ringkas. */
export default function PortfolioCard({ item }: { item: PortfolioItem }) {
  return (
    <article className="group">
      <div className="relative aspect-[4/5] overflow-hidden bg-muted">
        {item.gambar
          ? <img src={item.gambar} alt={item.judul} className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105" loading="lazy" />
          : <GarmentArt kategori={item.kategori} warna={item.warna} className="absolute inset-[15%] h-[70%] w-[70%]" />}
        <span className="tag absolute left-3 top-3">{item.jumlah} pcs</span>
      </div>
      <h3 className="mt-3 text-2xl">{item.judul}</h3>
      <p className="mt-1 text-xs uppercase tracking-[0.12em] text-muted-foreground">{item.teknik} · {item.bahan}</p>
    </article>
  )
}
