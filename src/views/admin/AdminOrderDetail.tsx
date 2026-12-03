'use client'
import { useState } from 'react'
import Link from 'next/link'
import { useParams } from 'next/navigation'
import AsyncState from '@/components/common/AsyncState'
import Field from '@/components/common/Field'
import StatusBadge from '@/components/common/StatusBadge'
import ItemSummary from '@/components/dashboard/ItemSummary'
import OrderTimeline from '@/components/dashboard/OrderTimeline'
import { useAsync } from '@/hooks/useAsync'
import { useFlash } from '@/hooks/useFlash'
import { useLookups } from '@/hooks/useLookups'
import { orderService } from '@/services/order.service'
import { paymentService } from '@/services/payment.service'
import { formatRupiah, formatTanggalJam } from '@/utils/format'
import { inputCls, manualTransitions, statusLabel } from '@/utils/labels'
import type { OrderStatus } from '@/types'

export default function AdminOrderDetail() {
  const { kode = '' } = useParams<{ kode: string }>()
  const o = useAsync(() => orderService.get(kode), [kode])
  const lk = useLookups()
  const { flash, node } = useFlash()
  const [harga, setHarga] = useState('')
  const [catatan, setCatatan] = useState<string | null>(null)
  const [alasan, setAlasan] = useState('')
  const [status, setStatus] = useState<OrderStatus | ''>('')
  const [statusNote, setStatusNote] = useState('')
  const [busy, setBusy] = useState(false)
  const order = o.data

  const run = async (fn: () => Promise<unknown>, okMsg: string) => {
    setBusy(true)
    try { await fn(); flash(true, okMsg); o.reload() } catch (e) { flash(false, e instanceof Error ? e.message : 'Gagal.') } finally { setBusy(false) }
  }
  const note = catatan ?? order?.catatanNego ?? ''
  const canPrice = !!order && order.mode === 'mau_nawar' && ['pending', 'perlu_klarifikasi', 'menunggu_pembayaran'].includes(order.status)
  const nextOptions = order ? manualTransitions[order.status] : []
  const chosen = status && nextOptions.includes(status) ? status : ''

  return (
    <div className="space-y-6">
      <Link href="/admin/orders" className="text-sm text-primary">← Pesanan masuk</Link>
      <AsyncState loading={o.loading} error={o.error} onRetry={o.reload} empty={!order} emptyText="Pesanan tidak ditemukan.">
        {order && (<>
          <div className="flex flex-wrap items-center justify-between gap-3"><h1 className="font-mono text-2xl font-bold">{order.kode}</h1><StatusBadge s={order.status} /></div>
          <div className="grid gap-6 lg:grid-cols-[1.4fr_1fr]">
            <div className="space-y-4">
              <section className="panel p-5 text-sm">
                <h2 className="mb-2 text-lg font-bold">Informasi</h2>
                <p>Pelanggan: {order.customerNama}</p><p>Tanggal: {formatTanggalJam(order.tanggal)}</p>
                <p>Opsi: {order.mode === 'mau_nawar' ? 'Mau Nawar' : 'Langsung Bayar'}</p>
                <p>Telepon: {order.alamat.telepon}</p>
                <p>Alamat: {order.alamat.alamat}, {order.alamat.kota} {order.alamat.kodePos}</p>
                {order.catatan && <p>Catatan pelanggan: {order.catatan}</p>}
                <p>Estimasi: {formatRupiah(order.estimasiTotal)} · Final: {order.hargaFinal !== null ? formatRupiah(order.hargaFinal) : 'belum ditetapkan'}</p>
              </section>
              <AsyncState loading={lk.loading} error={lk.error} onRetry={lk.reload} empty={!lk.data}>
                {lk.data && order.items.map((i) => (
                  <div key={i.id} className="panel p-5"><ItemSummary item={i} lk={lk.data!} />
                    <p className="mt-2 text-xs text-muted-foreground">Berkas artwork asli belum tersimpan di versi frontend-only ini; hanya nama file yang tercatat.</p></div>
                ))}
              </AsyncState>
              <section className="panel p-5 text-sm">
                <h2 className="mb-2 text-lg font-bold">Bukti pembayaran</h2>
                {!order.bukti ? <p className="text-muted-foreground">Belum ada bukti.</p> : (<>
                  <p className="font-mono">{order.bukti.fileName} · {order.bukti.status}{order.bukti.alasan ? ` (${order.bukti.alasan})` : ''}</p>
                  {order.bukti.dataUrl ? <img src={order.bukti.dataUrl} alt="Bukti pembayaran" className="mt-3 max-h-80 rounded border border-border" />
                    : <p className="mt-2 text-muted-foreground">Pratinjau tidak tersedia (PDF atau file besar tidak disimpan di mock).</p>}
                </>)}
              </section>
            </div>

            <div className="space-y-4">
              <section className="panel space-y-3 p-5 text-sm">
                <h2 className="text-lg font-bold">Tindakan admin</h2>
                {canPrice && (<>
                  <Field label="Harga final (Rp, sudah termasuk ongkir)"><input className={inputCls} inputMode="numeric" value={harga} onChange={(e) => setHarga(e.target.value.replace(/\D/g, ''))} placeholder={String(order.hargaFinal ?? order.estimasiTotal)} /></Field>
                  <button className="btn btn-primary w-full" disabled={busy || !harga} onClick={() => run(() => orderService.setFinalPrice(kode, Number(harga), note), 'Harga final ditetapkan. Pesanan menunggu pembayaran.')}>Tetapkan harga final</button>
                </>)}
                <Field label="Catatan negosiasi"><textarea rows={3} className={inputCls} value={note} onChange={(e) => setCatatan(e.target.value)} /></Field>
                <button className="btn btn-outline w-full" disabled={busy} onClick={() => run(() => orderService.saveNote(kode, note), 'Catatan disimpan.')}>Simpan catatan</button>

                {order.status === 'menunggu_verifikasi' && (
                  <div className="space-y-2 border-t border-border pt-3">
                    <button className="btn btn-primary w-full" disabled={busy} onClick={() => run(() => paymentService.verify(kode), 'Pembayaran diverifikasi. Pesanan diproses.')}>Verifikasi pembayaran</button>
                    <input className={inputCls} placeholder="Alasan penolakan" value={alasan} onChange={(e) => setAlasan(e.target.value)} aria-label="Alasan penolakan" />
                    <button className="btn btn-outline w-full hover:border-destructive hover:text-destructive" disabled={busy || !alasan.trim()} onClick={() => run(() => paymentService.reject(kode, alasan), 'Bukti ditolak. Pelanggan diminta mengunggah ulang.')}>Tolak bukti</button>
                  </div>
                )}
                {order.status === 'perlu_klarifikasi' && (
                  <div className="space-y-2 border-t border-border pt-3">
                    <p className="text-muted-foreground">Menunggu klarifikasi pelanggan: <span className="text-foreground">{order.catatanNego || '-'}</span></p>
                    <button className="btn btn-outline w-full" disabled={busy} onClick={() => run(() => orderService.resolveClarification(kode), 'Klarifikasi ditutup.')}>
                      Klarifikasi selesai, lanjutkan pesanan</button>
                  </div>
                )}
                {nextOptions.length > 0 && (
                  <div className="space-y-2 border-t border-border pt-3">
                    <div className="flex gap-2">
                      <select className={inputCls} value={chosen} onChange={(e) => setStatus(e.target.value as OrderStatus)} aria-label="Status baru">
                        <option value="">Ubah status ke…</option>
                        {nextOptions.map((s) => <option key={s} value={s}>{statusLabel[s]}</option>)}
                      </select>
                      <button className="btn btn-outline" disabled={busy || !chosen} onClick={() => chosen && run(async () => { await orderService.updateStatus(kode, chosen, statusNote); setStatus(''); setStatusNote('') }, 'Status diperbarui.')}>Ubah</button>
                    </div>
                    <input className={inputCls} value={statusNote} onChange={(e) => setStatusNote(e.target.value)} aria-label="Catatan status"
                      placeholder={chosen === 'perlu_klarifikasi' ? 'Wajib: apa yang perlu dilengkapi pelanggan?' : 'Catatan (opsional), mis. nomor resi'} />
                  </div>
                )}
                {node}
              </section>
              <section className="panel p-5"><h2 className="mb-4 text-lg font-bold">Riwayat status</h2><OrderTimeline riwayat={order.riwayat} mode={order.mode} status={order.status} /></section>
            </div>
          </div>
        </>)}
      </AsyncState>
    </div>
  )
}
