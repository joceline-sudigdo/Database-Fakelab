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
  const chip = (on: boolean) => `btn px-4 py-1.5 ${on ? 'btn-primary' : 'btn-outline'}`

  return (
    <>
      <PageHeader judul="Katalog Produk" deskripsi="Pilih produk dasar, lalu kustomisasi sablon, bahan, dan ukuran di Studio Customizer." />
      <section className="mx-auto max-w-7xl px-5 py-10">
        <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <div className="flex flex-wrap gap-2" role="group" aria-label="Filter kategori">
            <button className={chip(!valid)} onClick={() => set('kategori', '')}>Semua</button>
            {categories.map((c) => <button key={c} className={chip(valid === c)} onClick={() => set('kategori', c)}>{categoryLabel[c]}</button>)}
          </div>
          <label className="relative block md:w-72"><span className="sr-only">Cari produk</span>
            <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
            <input value={cari} onChange={(e) => set('q', e.target.value)} placeholder="Cari produk…" className="w-full rounded border border-border bg-background py-2 pl-9 pr-3 text-sm" />
          </label>
        </div>
        <div className="mt-8">
          <AsyncState loading={loading} error={error} onRetry={reload} empty={!data?.length} emptyText="Tidak ada produk yang cocok. Ubah kata kunci atau kategori.">
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">{data?.map((p) => <ProductCard key={p.id} p={p} />)}</div>
          </AsyncState>
        </div>
      </section>
    </>
  )
}
