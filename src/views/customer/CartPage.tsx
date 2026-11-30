'use client'
import Link from 'next/link'
import { Pencil, ShoppingCart, Trash2 } from 'lucide-react'
import AsyncState from '@/components/common/AsyncState'
import PageHeader from '@/components/common/PageHeader'
import ItemSummary from '@/components/dashboard/ItemSummary'
import { useLookups } from '@/hooks/useLookups'
import { useCartStore } from '@/stores/cartStore'
import { formatRupiah } from '@/utils/format'

export default function CartPage() {
  const { items, remove } = useCartStore()
  const lk = useLookups()
  const total = items.reduce((s, i) => s + i.estimate.estimatedTotal, 0)
  return (
    <>
      <PageHeader judul="Keranjang" />
      <section className="mx-auto max-w-5xl px-5 py-10">
        {items.length === 0 ? (
          <div className="panel flex flex-col items-center gap-4 p-12 text-center">
            <ShoppingCart className="h-8 w-8 text-muted-foreground" />
            <p className="text-muted-foreground">Keranjang masih kosong.</p>
            <Link href="/customizer" className="btn btn-primary">Mulai Custom</Link>
          </div>
        ) : (
          <AsyncState loading={lk.loading} error={lk.error} onRetry={lk.reload} empty={!lk.data}>
            <div className="space-y-4">
              {items.map((i) => (
                <article key={i.id} className="panel flex flex-col gap-4 p-5 sm:flex-row sm:justify-between">
                  {lk.data && <ItemSummary item={i} lk={lk.data} />}
                  <div className="flex gap-2 sm:flex-col">
                    <Link href={`/customizer?edit=${i.id}`} className="btn btn-outline"><Pencil className="h-4 w-4" /> Edit</Link>
                    <button className="btn btn-outline hover:border-destructive hover:text-destructive" onClick={() => remove(i.id)}><Trash2 className="h-4 w-4" /> Hapus</button>
                  </div>
                </article>
              ))}
              <div className="panel flex flex-wrap items-center justify-between gap-4 p-5">
                <div><p className="label-tech">Estimasi total (bukan harga final)</p><p className="text-2xl font-bold">{formatRupiah(total)}</p></div>
                <div className="flex gap-2"><Link href="/katalog" className="btn btn-outline">Lanjut belanja</Link><Link href="/checkout" className="btn btn-primary">Ke checkout</Link></div>
              </div>
            </div>
          </AsyncState>
        )}
      </section>
    </>
  )
}
