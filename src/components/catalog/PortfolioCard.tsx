'use client'
import GarmentArt from '@/components/common/GarmentArt'
import type { PortfolioItem } from '@/types'

export default function PortfolioCard({ item }: { item: PortfolioItem }) {
  return (
    <article className="panel overflow-hidden">
      <div className="bg-muted p-6">
        {item.gambar
          ? <img src={item.gambar} alt={item.judul} className="mx-auto h-44 w-full object-cover" loading="lazy" />
          : <GarmentArt kategori={item.kategori} warna={item.warna} className="mx-auto h-44 w-44" />}
      </div>
      <div className="space-y-2 p-4">
        <h3 className="font-bold">{item.judul}</h3>
        <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-sm">
          <dt className="label-tech">Teknik</dt><dd>{item.teknik}</dd>
          <dt className="label-tech">Bahan</dt><dd>{item.bahan}</dd>
          <dt className="label-tech">Batch</dt><dd>{item.jumlah} pcs</dd>
        </dl>
      </div>
    </article>
  )
}
