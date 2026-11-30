'use client'
import { useState } from 'react'
import PageHeader from '@/components/common/PageHeader'
import StatusBadge from '@/components/common/StatusBadge'
import OrderTimeline from '@/components/dashboard/OrderTimeline'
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
      <PageHeader judul="Status Order" deskripsi="Masukkan kode pesanan, contoh FL-261120-0007." />
      <section className="mx-auto max-w-xl px-5 py-10">
        <form onSubmit={cari} className="flex gap-2">
          <input className={inputCls} value={kode} onChange={(e) => setKode(e.target.value)} placeholder="Kode pesanan" aria-label="Kode pesanan" />
          <button className="btn btn-primary" disabled={loading}>{loading ? 'Mencari…' : 'Cari'}</button>
        </form>
        {err && <p role="alert" className="mt-3 text-sm text-destructive">{err}</p>}
        {order === null && <p className="mt-6 text-sm text-muted-foreground">Pesanan dengan kode tersebut tidak ditemukan.</p>}
        {order && (
          <div className="panel mt-6 space-y-4 p-5">
            <div className="flex items-center justify-between"><p className="font-mono">{order.kode}</p><StatusBadge s={order.status} /></div>
            <OrderTimeline riwayat={order.riwayat} />
          </div>
        )}
      </section>
    </>
  )
}
