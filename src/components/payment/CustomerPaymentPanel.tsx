'use client'
import { useState } from 'react'
import Link from 'next/link'
import { Copy, FileText, QrCode, Upload } from 'lucide-react'
import AsyncState from '@/components/common/AsyncState'
import Countdown from './Countdown'
import DynamicQris from './DynamicQris'
import PaymentHistory from './PaymentHistory'
import { useAsync } from '@/hooks/useAsync'
import { paymentService } from '@/services/payment.service'
import { formatRupiah, formatTanggalJam } from '@/utils/format'
import { amountDue, canDp, dpAmount, methodLabel, openStage, received, stageLabel } from '@/utils/payment'
import type { Order, PaymentTerm } from '@/types'

const OK = ['image/jpeg', 'image/png', 'application/pdf']

/** Panel pembayaran pelanggan: tagihan, pilihan termin & kanal, unggah bukti, dan riwayat. */
export default function CustomerPaymentPanel({ order: base, onChange }: { order: Order; onChange: () => void }) {
  const d = useAsync(() => paymentService.forOrder(base.kode), [base.kode, base.riwayat.length])
  // Mode API: status, total, dan tagihan dari database menimpa data pesanan.
  const order: Order = d.data?.orderDb ? { ...base, ...d.data.orderDb } : base
  const [accountId, setAccountId] = useState('')
  const [err, setErr] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [copied, setCopied] = useState('')

  const copy = (label: string, text: string) => { void navigator.clipboard?.writeText(text); setCopied(label); setTimeout(() => setCopied(''), 1500) }
  const refresh = () => { d.reload(); onChange() }

  const changeTerm = async (t: PaymentTerm) => {
    setErr(null); setBusy(true)
    try { await paymentService.setTerm(order.kode, t); refresh() } catch (x) { setErr(x instanceof Error ? x.message : 'Gagal.') } finally { setBusy(false) }
  }
  const upload = (f: File, akun: string) => {
    setErr(null)
    if (!akun) return setErr('Pilih rekening tujuan dulu.')
    if (!OK.includes(f.type)) return setErr('Format harus JPG, PNG, atau PDF.')
    if (f.size > 5 * 1024 * 1024) return setErr('Ukuran maksimal 5 MB.')
    setBusy(true)
    const r = new FileReader()
    r.onerror = () => { setBusy(false); setErr('File gagal dibaca.') }
    r.onload = async () => {
      try {
        // Pratinjau hanya untuk gambar kecil (batas localStorage); file asli disimpan backend kelak.
        const dataUrl = f.type.startsWith('image/') && f.size < 600 * 1024 ? (r.result as string) : undefined
        await paymentService.submit(order.kode, { accountId: akun, fileName: f.name, mime: f.type, size: f.size, dataUrl, file: f })
        refresh()
      } catch (x) { setErr(x instanceof Error ? x.message : 'Unggahan gagal.') } finally { setBusy(false) }
    }
    r.readAsDataURL(f)
  }

  const inv = order.tagihan
  const stage = openStage(order)

  return (
    <section className="panel space-y-4 p-5 text-sm">
      <div className="flex items-center justify-between border-b-2 border-border pb-3">
        <h2 className="text-2xl">Pembayaran</h2>
        {inv && <Link href={`/customer/orders/${order.kode}/invoice`} className="inline-flex items-center gap-1 font-mono text-[11px] font-bold uppercase tracking-widest text-primary hover:underline"><FileText className="h-3.5 w-3.5" /> {order.lunasPada ? 'Kwitansi' : 'Invoice'}</Link>}
      </div>
      {!inv ? <p className="text-muted-foreground">Tagihan terbit setelah admin menetapkan harga final.</p> : (
        <AsyncState loading={d.loading && !d.data} error={d.error} onRetry={d.reload} empty={!d.data}>
          {d.data && (() => {
            const { payments, accounts, settings, refunds } = d.data
            const active = accounts.filter((a) => a.aktif)
            const pending = payments.find((p) => p.status === 'menunggu')
            const sudah = received(payments)
            const akun = active.find((a) => a.id === accountId) ?? (active.length === 1 ? active[0] : undefined)
            const due = amountDue(inv)
            const dueStr = String(due)
            const termEditable = order.status === 'menunggu_pembayaran' && !pending && inv.tahap !== 'pelunasan'
            return (<>
              <dl className="grid grid-cols-2 gap-2 font-mono text-xs">
                <div><dt className="label-tech">Total pesanan</dt><dd>{formatRupiah(order.hargaFinal ?? 0)}</dd></div>
                <div><dt className="label-tech">Sudah dibayar</dt><dd className="text-success">{formatRupiah(sudah)}</dd></div>
              </dl>

              {order.lunasPada && <p className="border-2 border-success bg-success/10 p-3 font-mono text-xs font-bold uppercase tracking-widest text-success">Lunas · {formatTanggalJam(order.lunasPada)}</p>}
              {order.status === 'dibatalkan' && !order.lunasPada && <p className="border-2 border-destructive bg-destructive/10 p-3 text-destructive">Pesanan dibatalkan. Tagihan {inv.no} ditutup.</p>}

              {stage && (<>
                {termEditable && order.hargaFinal !== null && canDp(order.hargaFinal, settings) && (
                  <fieldset className="space-y-2">
                    <legend className="label-tech mb-1">Pilih cara bayar</legend>
                    <div className="grid grid-cols-2 gap-2">
                      {(['lunas', 'dp'] as const).map((t) => (
                        <button key={t} type="button" disabled={busy} onClick={() => changeTerm(t)}
                          className={`border-2 p-2 text-left ${inv.termin === t ? 'border-primary bg-primary/10' : 'border-border'}`}>
                          <b className="block font-mono text-[11px] uppercase tracking-widest">{t === 'lunas' ? 'Bayar penuh' : `DP ${settings.dpPersen}%`}</b>
                          <span className="text-xs text-muted-foreground">{t === 'lunas' ? formatRupiah(order.hargaFinal!) : `${formatRupiah(dpAmount(order.hargaFinal!, settings))} sekarang, sisanya sebelum dikirim`}</span>
                        </button>
                      ))}
                    </div>
                  </fieldset>
                )}

                <div className="border-2 border-primary p-4">
                  <p className="label-tech flex flex-wrap justify-between gap-2"><span>{stageLabel[stage]} · {inv.no}</span>
                    <span>Jatuh tempo: <Countdown to={inv.jatuhTempo} /></span></p>
                  <p className="mt-2 whitespace-nowrap font-display text-3xl sm:text-4xl" aria-label={`Nominal transfer ${formatRupiah(due)}`}>
                    {formatRupiah(due).slice(0, -3)}<span className="text-primary">{formatRupiah(due).slice(-3)}</span>
                  </p>
                  <button className="mt-1 inline-flex items-center gap-1 font-mono text-[11px] uppercase tracking-widest text-primary" onClick={() => copy('nominal', dueStr)}>
                    <Copy className="h-3 w-3" /> {copied === 'nominal' ? 'Tersalin' : 'Salin nominal'}</button>
                  <p className="mt-2 text-xs text-muted-foreground">Transfer <b>persis</b> sampai 3 digit terakhir. Kode unik {formatRupiah(inv.kodeUnik)} ditanggung FAKELAB dan dipakai admin untuk mencocokkan mutasi. Batas: {formatTanggalJam(inv.jatuhTempo)}.</p>
                  {stage !== 'pelunasan' && <p className="mt-1 text-xs text-muted-foreground">Lewat batas waktu, pesanan dibatalkan otomatis.</p>}
                </div>

                {pending ? (
                  <p className="border-l-4 border-warning bg-warning/10 p-3">Bukti {formatRupiah(pending.nominal)} sedang dicek admin. Kamu akan melihat hasilnya di riwayat di bawah.</p>
                ) : (<>
                  <fieldset className="space-y-2">
                    <legend className="label-tech mb-1">Transfer ke</legend>
                    {active.map((a) => (
                      <label key={a.id} className={`block cursor-pointer border-2 p-3 ${akun?.id === a.id ? 'border-primary bg-primary/5' : 'border-border'}`}>
                        <input type="radio" name="akun" className="mr-2 accent-[hsl(var(--primary))]" checked={akun?.id === a.id} onChange={() => setAccountId(a.id)} />
                        <b className="font-mono text-xs uppercase tracking-widest">{methodLabel[a.metode]} · {a.nama}</b>
                        <span className="mt-1 flex flex-wrap items-center gap-2 pl-6 font-mono text-xs">{a.nomor} · a.n. {a.atasNama}
                          <button type="button" className="text-primary" onClick={(e) => { e.preventDefault(); copy(a.id, a.nomor) }}>{copied === a.id ? 'tersalin' : 'salin'}</button></span>
                        {a.metode === 'qris' && akun?.id === a.id && (
                          a.punyaQrisDinamis ? <DynamicQris kode={order.kode} accountId={a.id} nominal={due} invoiceNo={inv.no} />
                          : a.gambar ? <img src={a.gambar} alt={`QRIS ${a.nama}`} className="mx-auto mt-3 max-h-64 border border-border bg-white p-2" />
                            : <span className="mt-3 flex items-center gap-2 pl-6 text-xs text-muted-foreground"><QrCode className="h-4 w-4" /> Gambar QRIS belum diunggah owner.</span>
                        )}
                      </label>
                    ))}
                  </fieldset>
                  <label className={`btn btn-primary w-full ${akun ? 'cursor-pointer' : 'pointer-events-none opacity-50'}`}>
                    <Upload className="h-4 w-4" /> {busy ? 'Mengunggah…' : `Unggah bukti ${stage === 'dp' ? 'DP' : stage === 'pelunasan' ? 'pelunasan' : 'pembayaran'}`}
                    <input type="file" accept=".jpg,.jpeg,.png,.pdf" className="sr-only" disabled={busy || !akun}
                      onChange={(e) => { const f = e.target.files?.[0]; if (f && akun) upload(f, akun.id); e.target.value = '' }} /></label>
                  <p className="label-tech">JPG, PNG, PDF · maks. 5 MB</p>
                </>)}
              </>)}
              {err && <p role="alert" className="text-destructive">{err}</p>}

              {refunds.length > 0 && (
                <div className="border-l-4 border-secondary bg-secondary/10 p-3 text-xs">
                  {refunds.map((r) => <p key={r.id}>Refund {formatRupiah(r.jumlah)} · {formatTanggalJam(r.waktu)} · {r.alasan}</p>)}
                </div>
              )}
              <div>
                <p className="label-tech mb-2">Riwayat pembayaran</p>
                <PaymentHistory payments={payments} accounts={accounts} />
              </div>
            </>)
          })()}
        </AsyncState>
      )}
    </section>
  )
}
