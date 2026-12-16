'use client'
import Link from 'next/link'
import { useParams } from 'next/navigation'
import { ArrowLeft, Wand2 } from 'lucide-react'
import AsyncState from '@/components/common/AsyncState'
import ProductPhoto from '@/components/common/ProductPhoto'
import { useAsync } from '@/hooks/useAsync'
import { catalogService } from '@/services/catalog.service'
import { categoryLabel } from '@/utils/labels'
import { formatRupiah } from '@/utils/format'

export default function ProductDetailPage() {
  const { id = '' } = useParams<{ id: string }>() ?? {}
  const { data: p, loading, error, reload } = useAsync(() => catalogService.get(id), [id])
  return (
    <section className="mx-auto max-w-5xl px-5 py-10">
      <Link href="/katalog" className="inline-flex items-center gap-1 text-sm text-primary"><ArrowLeft className="h-4 w-4" /> Katalog</Link>
      <div className="mt-6">
        <AsyncState loading={loading} error={error} onRetry={reload} empty={!p} emptyText="Produk tidak ditemukan.">
          {p && (
            <div className="grid gap-8 md:grid-cols-2">
              <div className="panel relative aspect-[4/5] overflow-hidden bg-muted"><ProductPhoto src={p.gambar} kategori={p.kategori} alt={p.nama} /></div>
              <div>
                <span className="label-tech">{categoryLabel[p.kategori]}</span>
                <h1 className="mt-1 text-4xl font-bold">{p.nama}</h1>
                <p className="mt-4 text-muted-foreground">{p.deskripsi}</p>
                <p className="mt-6 text-2xl font-bold">{formatRupiah(p.hargaDasar)}<span className="text-sm font-normal text-muted-foreground"> /pcs, harga dasar</span></p>
                <ul className="mt-4 space-y-1 font-mono text-sm text-muted-foreground">
                  <li>Minimal order {p.minimalOrder} pcs</li><li>Estimasi produksi {p.estimasiProduksiHari} hari kerja</li>
                </ul>
                <Link href={`/customizer?produk=${p.id}`} className="btn btn-primary mt-8"><Wand2 className="h-4 w-4" /> Mulai Custom</Link>
              </div>
            </div>
          )}
        </AsyncState>
      </div>
    </section>
  )
}
