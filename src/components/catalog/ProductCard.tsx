'use client'
import Link from 'next/link'
import { Wand2 } from 'lucide-react'
import GarmentArt from '@/components/common/GarmentArt'
import { categoryLabel } from '@/utils/labels'
import { formatRupiah } from '@/utils/format'
import type { Product } from '@/types'

export default function ProductCard({ p }: { p: Product }) {
  return (
    <article className="panel flex flex-col overflow-hidden transition-colors hover:border-primary/50">
      <Link href={`/katalog/${p.id}`} className="block bg-muted p-6" aria-label={`Detail ${p.nama}`}>
        <GarmentArt kategori={p.kategori} className="mx-auto h-40 w-40" />
      </Link>
      <div className="flex flex-1 flex-col gap-2 p-4">
        <span className="label-tech">{categoryLabel[p.kategori]}</span>
        <h3 className="text-lg font-bold">{p.nama}</h3>
        <p className="text-sm text-muted-foreground">Mulai dari <strong className="text-foreground">{formatRupiah(p.hargaDasar)}</strong>/pcs</p>
        <p className="font-mono text-xs text-muted-foreground">Min. order {p.minimalOrder} pcs</p>
        <div className="mt-auto flex gap-2 pt-3">
          <Link href={`/katalog/${p.id}`} className="btn btn-outline flex-1">Detail</Link>
          <Link href={`/customizer?produk=${p.id}`} className="btn btn-primary flex-1"><Wand2 className="h-4 w-4" /> Custom</Link>
        </div>
      </div>
    </article>
  )
}
