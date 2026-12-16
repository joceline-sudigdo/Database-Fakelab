'use client'
import { useState } from 'react'
import AsyncState from '@/components/common/AsyncState'
import Countdown from './Countdown'
import PaymentHistory from './PaymentHistory'
import PaymentReview from './PaymentReview'
import { useAsync } from '@/hooks/useAsync'
import { useFlash } from '@/hooks/useFlash'
import { paymentService } from '@/services/payment.service'
import { useAuthStore } from '@/stores/authStore'
import { formatRupiah, formatTanggalJam } from '@/utils/format'
import { inputCls } from '@/utils/labels'
import { amountDue, openStage, received, stageLabel } from '@/utils/payment'
import type { Order } from '@/types'

/** Panel pembayaran di detail pesanan admin: tagihan, antrean bukti, perpanjangan, refund. */
export default function AdminOrderPayments({ order: base, onChange }: { order: Order; onChange: () => void }) {
  const d = useAsync(() => paymentService.forOrder(base.kode), [base.kode, base.riwayat.length])
  // Mode API: status, total, dan tagihan dari database menimpa data pesanan.
  const order: Order = d.data?.orderDb ? { ...base, ...d.data.orderDb } : base
  const oleh = useAuthStore((s) => s.user?.nama ?? 'Admin')
  const { flash, node } = useFlash()
  const [jumlah, setJumlah] = useState('')
  const [alasan, setAlasan] = useState('')
  const [busy, setBusy] = useState(false)
  const done = (ok: boolean, msg: string) => { flash(ok, msg); if (ok) { d.reload(); onChange() } }
  const run = async (fn: () => Promise<unknown>, msg: string) => {
    setBusy(true)
    try { await fn(); done(true, msg) } catch (e) { flash(false, e instanceof Error ? e.message : 'Gagal.') } finally { setBusy(false) }
  }
  const inv = order.tagihan
  const stage = openStage(order)

  return (
    <section className="panel space-y-4 p-5 text-sm">
      <h2 className="text-lg font-bold">Pembayaran</h2>
      {!inv ? <p className="text-muted-foreground">Belum ada tagihan (harga final belum ditetapkan).</p> : (
        <AsyncState loading={d.loading && !d.data} error={d.error} onRetry={d.reload} empty={!d.data}>
          {d.data && (() => {
            const { payments, accounts, refunds } = d.data
            const sudah = received(payments); const refunded = refunds.reduce((s, r) => s + r.jumlah, 0)
            const pending = payments.filter((p) => p.status === 'menunggu')
            return (<>
              <dl className="grid grid-cols-2 gap-2 font-mono text-xs">
                <div><dt className="label-tech">Termin</dt><dd>{inv.termin === 'dp' ? 'DP + pelunasan' : 'Bayar penuh'}</dd></div>
                <div><dt className="label-tech">Invoice aktif</dt><dd>{inv.no} · {stageLabel[inv.tahap]}</dd></div>
                <div><dt className="label-tech">Diterima</dt><dd className="text-success">{formatRupiah(sudah)}</dd></div>
                <div><dt className="label-tech">Status</dt><dd>{order.lunasPada ? 'Lunas' : stage ? `Menunggu ${formatRupiah(amountDue(inv))}` : order.status === 'dibatalkan' ? 'Ditutup' : '-'}</dd></div>
                {stage && <div className="col-span-2"><dt className="label-tech">Jatuh tempo</dt><dd>{formatTanggalJam(inv.jatuhTempo)} · <Countdown to={inv.jatuhTempo} />{inv.diperpanjang ? ` · diperpanjang ${inv.diperpanjang}×` : ''}</dd></div>}
              </dl>

              {order.status === 'menunggu_pembayaran' && (
                <div className="flex flex-wrap items-center gap-2"><span className="label-tech">Perpanjang</span>
                  {[6, 24, 48].map((j) => <button key={j} className="btn btn-outline h-8 px-3" disabled={busy} onClick={() => run(() => paymentService.extendDue(order.kode, j), `Jatuh tempo diperpanjang ${j} jam.`)}>+{j} jam</button>)}
                </div>
              )}
              {order.status === 'diproses' && inv.tahap === 'pelunasan' && !order.lunasPada && (
                <p className="border-l-4 border-warning bg-warning/10 p-2 text-xs">Pesanan DP: status tidak bisa diubah ke Dikirim sebelum pelunasan diverifikasi.</p>
              )}

              {pending.map((p) => <div key={p.id}><p className="label-tech mb-1">Perlu diverifikasi · {stageLabel[p.tahap]}</p><PaymentReview payment={p} onDone={done} /></div>)}

              {order.status === 'dibatalkan' && sudah - refunded > 0 && (
                <div className="space-y-2 border-t border-border pt-3">
                  <p className="label-tech">Catat refund · sisa dana {formatRupiah(sudah - refunded)}</p>
                  <input className={inputCls} inputMode="numeric" placeholder={String(sudah - refunded)} value={jumlah} onChange={(e) => setJumlah(e.target.value.replace(/\D/g, ''))} aria-label="Jumlah refund" />
                  <input className={inputCls} placeholder="Keterangan, mis. ditransfer ke BCA pelanggan" value={alasan} onChange={(e) => setAlasan(e.target.value)} aria-label="Keterangan refund" />
                  <button className="btn btn-outline w-full" disabled={busy || !jumlah || !alasan.trim()}
                    onClick={() => run(async () => { await paymentService.addRefund(order.kode, Number(jumlah), alasan, oleh); setJumlah(''); setAlasan('') }, 'Refund dicatat dan masuk ke laporan keuangan.')}>Catat refund</button>
                </div>
              )}
              {refunds.map((r) => <p key={r.id} className="text-xs text-muted-foreground">Refund {formatRupiah(r.jumlah)} · {formatTanggalJam(r.waktu)} · {r.oleh} · {r.alasan}</p>)}
              {node}
              <div><p className="label-tech mb-2">Riwayat pembayaran</p><PaymentHistory payments={payments} accounts={accounts} /></div>
            </>)
          })()}
        </AsyncState>
      )}
    </section>
  )
}
