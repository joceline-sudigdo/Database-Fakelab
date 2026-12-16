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
  const kat = params?.get('kategori') as ProductCategory | null
  const cari = params?.get('q') ?? ''
  const valid = kat && categories.includes(kat) ? kat : undefined
  const { data, loading, error, reload } = useAsync(() => catalogService.list({ kategori: valid, cari }), [valid, cari])

  const set = (k: string, v: string) => { const n = new URLSearchParams(params ?? undefined); v ? n.set(k, v) : n.delete(k); router.replace(`${pathname ?? ''}${n.size ? '?' + n.toString() : ''}`, { scroll: false }) }
  const tab = (on: boolean) => `shrink-0 py-3 text-xs font-bold uppercase tracking-[0.14em] border-b-2 transition-colors ${on ? 'border-foreground text-foreground' : 'border-transparent text-muted-foreground hover:text-foreground'}`

  return (
    <>
      <PageHeader judul={valid ? categoryLabel[valid] : 'Shop All'} deskripsi="Pilih produk dasar, lalu kustomisasi sablon, bahan, dan ukuran di studio 3D." />
      {/* Bar filter lengket: tab kategori + jumlah + cari */}
      <div className="sticky top-24 z-30 border-b border-border bg-background/95 backdrop-blur">
        <div className="mx-auto flex max-w-[1600px] flex-col gap-2 px-4 sm:px-6 md:flex-row md:items-center md:justify-between md:gap-6">
          <div className="no-scrollbar -mx-4 flex gap-6 overflow-x-auto px-4 md:mx-0 md:px-0" role="group" aria-label="Filter kategori">
            <button className={tab(!valid)} onClick={() => set('kategori', '')}>Semua</button>
            {categories.map((c) => <button key={c} className={tab(valid === c)} onClick={() => set('kategori', c)}>{categoryLabel[c]}</button>)}
          </div>
          <div className="flex items-center gap-4 pb-3 md:pb-0">
            <span className="label-tech shrink-0">{data?.length ?? 0} produk</span>
            <label className="relative block flex-1 md:w-64"><span className="sr-only">Cari produk</span>
              <Search className="absolute left-0 top-2.5 h-4 w-4 text-muted-foreground" />
              <input value={cari} onChange={(e) => set('q', e.target.value)} placeholder="Cari produk" className="h-9 w-full border-b border-foreground bg-transparent pl-6 text-sm outline-none placeholder:text-muted-foreground" />
            </label>
          </div>
        </div>
      </div>
      <section className="mx-auto max-w-[1600px] px-4 py-8 sm:px-6">
        <AsyncState loading={loading} error={error} onRetry={reload} empty={!data?.length} emptyText="Tidak ada produk yang cocok. Ubah kata kunci atau kategori.">
          <div className="grid grid-cols-2 gap-x-3 gap-y-10 md:grid-cols-3 xl:grid-cols-4">{data?.map((p, i) => <ProductCard key={p.id} p={p} badge={i === 0 && !valid && !cari ? 'Bestseller' : undefined} />)}</div>
        </AsyncState>
      </section>
    </>
  )
}
