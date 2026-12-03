'use client'
import { usePathname, useRouter, useSearchParams } from 'next/navigation'
import { Search } from 'lucide-react'
import PageHeader from '@/components/common/PageHeader'
import AsyncState from '@/components/common/AsyncState'
import ProductCard from '@/components/catalog/ProductCard'
import { useAsync } from '@/hooks/useAsync'
import { catalogService } from '@/services/catalog.service'
import { categories, categoryLabel } from '@/utils/labels'
import type { ProductCategory } from '@/types'

export default function CatalogPage() {
  const params = useSearchParams()
  const router = useRouter()
  const pathname = usePathname()
  const kat = params.get('kategori') as ProductCategory | null
  const cari = params.get('q') ?? ''
  const valid = kat && categories.includes(kat) ? kat : undefined
  const { data, loading, error, reload } = useAsync(() => catalogService.list({ kategori: valid, cari }), [valid, cari])

  const set = (k: string, v: string) => { const n = new URLSearchParams(params); v ? n.set(k, v) : n.delete(k); router.replace(`${pathname}${n.size ? '?' + n.toString() : ''}`, { scroll: false }) }
  const chip = (on: boolean) => `btn h-8 px-3 ${on ? 'btn-primary' : 'btn-outline'}`

  return (
    <>
      <PageHeader judul="Katalog Produk" tag="Arsip blank" deskripsi="// Pilih produk dasar, lalu kustomisasi sablon, bahan, dan ukuran di studio 3D.">
        <div className="panel min-w-[14rem] p-4">
          <p className="flex justify-between label-tech"><span>Artikel aktif</span><span className="text-primary">● Live</span></p>
          <p className="mt-1 font-display text-4xl">{String(data?.length ?? 0).padStart(2, '0')}</p>
          <p className="text-xs text-muted-foreground">{valid ? categoryLabel[valid] : 'Semua kategori'}</p>
        </div>
      </PageHeader>
      <section className="mx-auto max-w-7xl px-5 py-10">
        <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <div className="flex flex-wrap gap-2" role="group" aria-label="Filter kategori">
            <button className={chip(!valid)} onClick={() => set('kategori', '')}>Semua</button>
            {categories.map((c) => <button key={c} className={chip(valid === c)} onClick={() => set('kategori', c)}>{categoryLabel[c]}</button>)}
          </div>
          <label className="relative block md:w-72"><span className="sr-only">Cari produk</span>
            <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
            <input value={cari} onChange={(e) => set('q', e.target.value)} placeholder="[ Cari produk… ]" className="h-10 w-full border-2 border-border bg-card pl-9 pr-3 font-mono text-xs uppercase tracking-wider placeholder:text-muted-foreground focus-visible:border-primary focus-visible:outline-none" />
          </label>
        </div>
        <div className="mt-8">
          <AsyncState loading={loading} error={error} onRetry={reload} empty={!data?.length} emptyText="Tidak ada produk yang cocok. Ubah kata kunci atau kategori.">
            <p className="label-tech mb-4">Grid view // {data?.length ?? 0} artikel</p>
            <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">{data?.map((p) => <ProductCard key={p.id} p={p} />)}</div>
          </AsyncState>
        </div>
      </section>
    </>
  )
}
