'use client'
import Link from 'next/link'
import { ArrowRight } from 'lucide-react'
import GarmentArt from '@/components/common/GarmentArt'
import { categoryLabel } from '@/utils/labels'
import { formatRupiah } from '@/utils/format'
import type { Product } from '@/types'

export default function ProductCard({ p, badge }: { p: Product; badge?: string }) {
  return (
    <article className="panel group relative flex flex-col transition-colors hover:border-primary">
      {badge && <span className="tag absolute -top-2 right-3 z-10 rotate-2 shadow-hard-sm">★ {badge}</span>}
      <Link href={`/katalog/${p.id}`} className="relative block border-b border-border bg-background bg-grid p-6" aria-label={`Detail ${p.nama}`}>
        <GarmentArt kategori={p.kategori} className="mx-auto h-40 w-40 transition-transform group-hover:scale-105" />
        <span className="absolute bottom-2 left-2 bg-foreground px-1.5 py-0.5 font-mono text-[9px] font-bold uppercase tracking-widest text-background">{categoryLabel[p.kategori]}</span>
      </Link>
      <div className="flex flex-1 flex-col gap-2 p-4">
        <h3 className="text-2xl">{p.nama}</h3>
        <p className="font-mono text-xs">Mulai <strong className="text-primary">{formatRupiah(p.hargaDasar)}</strong>/pcs</p>
        <p className="tag-outline w-fit">MOQ {p.minimalOrder} pcs</p>
        <div className="mt-auto flex gap-2 pt-3">
          <Link href={`/katalog/${p.id}`} className="btn btn-outline h-9 flex-1">Detail</Link>
          <Link href={`/customizer?produk=${p.id}`} className="btn btn-primary h-9 flex-[1.4]">Desain <ArrowRight className="h-4 w-4" /></Link>
        </div>
      </div>
    </article>
  )
}
