'use client'
import { useEffect, useState } from 'react'
import { inputCls } from '@/utils/labels'
import { formatRupiah } from '@/utils/format'
import { paymentService } from '@/services/payment.service'
import { useAuthStore } from '@/stores/authStore'
import type { Payment } from '@/types'

/** Kartu verifikasi satu bukti: pratinjau, isi nominal dari mutasi rekening, lalu terima atau tolak. */
export default function PaymentReview({ payment, onDone }: { payment: Payment; onDone: (ok: boolean, msg: string) => void }) {
  const oleh = useAuthStore((s) => s.user?.nama ?? 'Admin')
  const [nominal, setNominal] = useState(String(payment.nominal))
  const [paksa, setPaksa] = useState(false)
  const [alasan, setAlasan] = useState('')
  const [busy, setBusy] = useState(false)
  // Mode API: bukti ada di Storage privat → minta tautan bertanda tangan (5 menit).
  const [proof, setProof] = useState<string | undefined>(payment.bukti.dataUrl)
  useEffect(() => {
    if (payment.bukti.dataUrl) return
    let alive = true
    paymentService.proofUrl(payment.id).then((u) => { if (alive && u) setProof(u) }).catch(() => undefined)
    return () => { alive = false }
  }, [payment.id, payment.bukti.dataUrl])
  const n = Number(nominal)
  const beda = !!nominal && n !== payment.nominal

  const run = async (fn: () => Promise<unknown>, ok: string) => {
    setBusy(true)
    try { await fn(); onDone(true, ok) } catch (e) { onDone(false, e instanceof Error ? e.message : 'Gagal.') } finally { setBusy(false) }
  }

  return (
    <div className="space-y-3 border-2 border-warning p-3 text-sm">
      {proof && payment.bukti.mime.startsWith('image/')
        ? <a href={proof} target="_blank" rel="noreferrer"><img src={proof} alt={`Bukti ${payment.noInvoice}`} className="max-h-72 border border-border" /></a>
        : proof
          ? <a href={proof} target="_blank" rel="noreferrer" className="text-xs text-primary underline">Buka bukti {payment.bukti.fileName}</a>
          : <p className="text-xs text-muted-foreground">{payment.bukti.fileName} · pratinjau tidak tersedia (PDF atau file besar belum disimpan di versi mock).</p>}
      <p>Tagihan: <b className="font-mono">{formatRupiah(payment.nominal)}</b></p>
      <label className="block"><span className="label-tech">Nominal masuk di mutasi rekening</span>
        <input className={inputCls + ' mt-1'} inputMode="numeric" value={nominal} onChange={(e) => { setNominal(e.target.value.replace(/\D/g, '')); setPaksa(false) }} /></label>
      {beda && (
        <label className="flex items-start gap-2 text-xs text-warning">
          <input type="checkbox" checked={paksa} onChange={(e) => setPaksa(e.target.checked)} className="mt-0.5" />
          Nominal berbeda {formatRupiah(Math.abs(n - payment.nominal))} ({n > payment.nominal ? 'lebih' : 'kurang'}). Terima walau beda nominal.
        </label>
      )}
      <button className="btn btn-primary w-full" disabled={busy || !n || (beda && !paksa)}
        onClick={() => run(() => paymentService.verify(payment.id, n, oleh, paksa), `Pembayaran ${payment.noInvoice} diterima.`)}>Terima pembayaran</button>
      <input className={inputCls} placeholder="Alasan penolakan, mis. nominal kurang" value={alasan} onChange={(e) => setAlasan(e.target.value)} aria-label="Alasan penolakan" />
      <button className="btn btn-outline w-full hover:border-destructive hover:text-destructive" disabled={busy || !alasan.trim()}
        onClick={() => run(() => paymentService.reject(payment.id, alasan, oleh), 'Bukti ditolak. Pelanggan diminta mengunggah ulang.')}>Tolak bukti</button>
    </div>
  )
}
