'use client'
import { useState } from 'react'
import PageHeader from '@/components/common/PageHeader'
import OrderTimeline from '@/components/dashboard/OrderTimeline'
import OrderStatusHero from '@/components/dashboard/OrderStatusHero'
import { orderService } from '@/services/order.service'
import { inputCls } from '@/utils/labels'
import type { Order } from '@/types'

export default function StatusOrderPage() {
  const [kode, setKode] = useState('')
  const [order, setOrder] = useState<Order | null | undefined>(undefined)
  const [loading, setLoading] = useState(false)
  const [err, setErr] = useState<string | null>(null)

  const cari = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!kode.trim()) return setErr('Masukkan kode pesanan.')
    setErr(null); setLoading(true)
    try { setOrder((await orderService.get(kode.trim().toUpperCase())) ?? null) }
    catch (x) { setErr(x instanceof Error ? x.message : 'Gagal mencari pesanan.') }
    finally { setLoading(false) }
  }
  return (
    <>
      <PageHeader judul="Lacak Status Pesanan" tag="● Live tracking" deskripsi="// Masukkan kode pesanan, contoh FL-261120-0007.">
        <form onSubmit={cari} className="w-full max-w-md">
          <p className="label-tech mb-2">Nomor pesanan</p>
          <div className="flex gap-2">
            <input className={`${inputCls} h-12 font-mono uppercase tracking-widest`} value={kode} onChange={(e) => setKode(e.target.value)} placeholder="# FL-XXXXXX-XXXX" aria-label="Kode pesanan" />
            <button className="btn btn-cream h-12" disabled={loading}>{loading ? 'Mencari…' : 'Cek'}</button>
          </div>
        </form>
      </PageHeader>
      <section className="mx-auto max-w-4xl px-4 py-10 sm:px-5">
        {err && <p role="alert" className="mb-4 text-sm text-destructive">{err}</p>}
        {!order && !err && order !== null && <p className="label-tech">Belum ada pesanan dicari.</p>}
        {order === null && <p className="text-sm text-muted-foreground">Pesanan dengan kode tersebut tidak ditemukan.</p>}
        {order && (
          <div className="space-y-6">
            <p className="font-mono text-sm font-bold"># {order.kode}</p>
            <OrderStatusHero order={order} />
            <section className="panel p-5">
              <h2 className="mb-4 border-b-2 border-border pb-3 text-2xl">Log tahapan pesanan</h2>
              <OrderTimeline riwayat={order.riwayat} mode={order.mode} status={order.status} />
            </section>
          </div>
        )}
      </section>
    </>
  )
}
