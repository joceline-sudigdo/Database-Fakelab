'use client'
import { statusLabel } from '@/utils/labels'
import { formatTanggal } from '@/utils/format'
import { stagesFor, statusInfo } from './OrderTimeline'
import type { Order } from '@/types'

/** Kartu status besar dengan bar progres tahap produksi. */
export default function OrderStatusHero({ order }: { order: Order }) {
  const stages = stagesFor(order.mode)
  // Perlu klarifikasi diperlakukan sebagai tahap awal (pesanan tertahan).
  const pos = order.status === 'perlu_klarifikasi' ? 0 : stages.indexOf(order.status)
  const idx = Math.max(pos, 0)
  const pct = order.status === 'dibatalkan' ? 0 : Math.round(((idx + 1) / stages.length) * 100)
  const alert = order.status === 'perlu_klarifikasi' || order.status === 'dibatalkan'
  const live = !['selesai', 'dibatalkan'].includes(order.status)

  return (
    <section className={`border-2 bg-card p-5 shadow-hard ${alert ? 'border-destructive' : 'border-primary'}`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="label-tech flex items-center gap-2">
          <span className={`h-2.5 w-2.5 rounded-full ${live ? 'animate-pulse bg-primary' : 'bg-muted-foreground'}`} />
          {live ? 'Live tracking' : 'Arsip pesanan'}
        </p>
        {order.status !== 'dibatalkan' && <p className="label-tech">Tahap {String(idx + 1).padStart(2, '0')} dari {String(stages.length).padStart(2, '0')}</p>}
      </div>
      <h2 className="mt-3 text-3xl md:text-4xl">Status: <span className={alert ? 'text-destructive' : ''}>{statusLabel[order.status]}</span></h2>
      <p className="mt-2 text-muted-foreground">{order.status === 'perlu_klarifikasi' && order.catatanNego ? order.catatanNego : statusInfo[order.status]}</p>
      {order.status !== 'dibatalkan' && (<>
        <div className="mt-5 flex justify-between label-tech"><span>Total progres pesanan</span><span>{pct}% completed</span></div>
        <div className="mt-2 h-3 border border-border bg-background" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label="Progres pesanan">
          <div className="h-full bg-primary transition-[width]" style={{ width: `${pct}%` }} />
        </div>
      </>)}
      <p className="mt-3 flex flex-wrap justify-between gap-2 font-mono text-[10px] uppercase tracking-widest text-muted-foreground">
        <span>// Masuk: {formatTanggal(order.tanggal)}</span>
        <span className="text-primary">{order.mode === 'mau_nawar' ? 'Opsi: mau nawar' : 'Opsi: langsung bayar'}</span>
      </p>
    </section>
  )
}
