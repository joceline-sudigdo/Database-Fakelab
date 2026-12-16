'use client'
import { useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { Download, Trash2 } from 'lucide-react'
import AsyncState from '@/components/common/AsyncState'
import Field from '@/components/common/Field'
import StatusBadge from '@/components/common/StatusBadge'
import StatCard from '@/components/dashboard/StatCard'
import Countdown from '@/components/payment/Countdown'
import PaymentReview from '@/components/payment/PaymentReview'
import { PaymentBadge, accountText } from '@/components/payment/PaymentHistory'
import { useAsync } from '@/hooks/useAsync'
import { useFlash } from '@/hooks/useFlash'
import { paymentService } from '@/services/payment.service'
import { useAuthStore } from '@/stores/authStore'
import { formatRupiah, formatTanggalJam } from '@/utils/format'
import { inputCls } from '@/utils/labels'
import { methodLabel, paymentStatusLabel, stageLabel } from '@/utils/payment'
import type { PaymentAccount, PaymentMethod, PaymentSettings, PaymentStatus } from '@/types'
import PageTitle, { CardTitle } from '@/components/dashboard/PageTitle'

type Tab = 'antrean' | 'transaksi' | 'refund' | 'pengaturan'

export default function AdminPayments() {
  const owner = useAuthStore((s) => s.user?.role === 'owner')
  const [tab, setTab] = useState<Tab>('antrean')
  const sum = useAsync(() => paymentService.summary(), [])
  const list = useAsync(() => paymentService.list(), [])
  const { flash, node } = useFlash()
  const reload = () => { sum.reload(); list.reload() }
  const tabs: [Tab, string][] = [['antrean', 'Antrean verifikasi'], ['transaksi', 'Semua transaksi'], ['refund', 'Refund'], ...(owner ? [['pengaturan', 'Rekening & aturan'] as [Tab, string]] : [])]

  return (
    <div className="space-y-6">
      <PageTitle eyebrow="Operasional toko" title="Pembayaran" sub="Verifikasi bukti transfer, pantau piutang DP, dan atur rekening toko." />
      <AsyncState loading={sum.loading && !sum.data} error={sum.error} onRetry={sum.reload} empty={!sum.data}>
        {sum.data && (<>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <StatCard highlight label="Bukti menunggu" value={sum.data.menunggu} />
            <StatCard label="Diterima bulan ini" value={formatRupiah(sum.data.diterimaBulanIni)} tone="text-success" />
            <StatCard label="Piutang pelunasan (DP)" value={formatRupiah(sum.data.piutang)} />
            <StatCard label="Jatuh tempo < 6 jam" value={sum.data.segeraJatuhTempo.length} tone={sum.data.segeraJatuhTempo.length ? 'text-destructive' : ''} />
          </div>
          {sum.data.segeraJatuhTempo.length > 0 && (
            <div className="border-l-4 border-destructive bg-destructive/10 p-3 text-sm">
              {sum.data.segeraJatuhTempo.map((x) => <p key={x.kode}><Link className="font-mono text-primary" href={`/admin/orders/${x.kode}`}>{x.kode}</Link> · {x.customerNama} · <Countdown to={x.jatuhTempo} /></p>)}
            </div>
          )}
        </>)}
      </AsyncState>

      <div className="flex flex-wrap gap-2 border-b-2 border-border" role="tablist">
        {tabs.map(([k, l]) => (
          <button key={k} role="tab" aria-selected={tab === k} onClick={() => setTab(k)}
            className={`-mb-0.5 border-b-4 px-3 py-2 font-mono text-[11px] font-bold uppercase tracking-widest ${tab === k ? 'border-primary text-foreground' : 'border-transparent text-muted-foreground hover:text-foreground'}`}>{l}</button>
        ))}
      </div>
      {node}
      {tab === 'pengaturan' && owner ? <Settings /> : tab === 'refund' ? <Refunds /> : (
        <AsyncState loading={list.loading && !list.data} error={list.error} onRetry={list.reload} empty={!list.data}>
          {list.data && (tab === 'antrean' ? (
            list.data.filter((p) => p.status === 'menunggu').length === 0 ? <p className="text-muted-foreground">Tidak ada bukti yang menunggu verifikasi.</p> : (
              <div className="grid gap-4 lg:grid-cols-2">
                {list.data.filter((p) => p.status === 'menunggu').map((p) => (
                  <div key={p.id} className="panel space-y-2 p-4 text-sm">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <Link href={`/admin/orders/${p.orderKode}`} className="font-mono font-bold text-primary">{p.orderKode}</Link><StatusBadge s={p.orderStatus} />
                    </div>
                    <p>{p.customerNama} · {stageLabel[p.tahap]} · {p.noInvoice}</p>
                    <p className="font-mono text-xs text-muted-foreground">{accountText(p.akun)} · {formatTanggalJam(p.dibuat)}</p>
                    <PaymentReview payment={p} onDone={(ok, m) => { flash(ok, m); if (ok) reload() }} />
                  </div>
                ))}
              </div>
            )
          ) : <Transactions rows={list.data} />)}
        </AsyncState>
      )}
    </div>
  )
}

function Transactions({ rows }: { rows: Awaited<ReturnType<typeof paymentService.list>> }) {
  const [q, setQ] = useState('')
  const [st, setSt] = useState<PaymentStatus | ''>('')
  const view = useMemo(() => rows.filter((p) => (!st || p.status === st) && (!q || (p.orderKode + p.noInvoice + p.customerNama).toLowerCase().includes(q.toLowerCase()))), [rows, q, st])
  const csv = () => {
    const head = ['waktu', 'invoice', 'pesanan', 'pelanggan', 'tahap', 'kanal', 'tagihan', 'diterima', 'status', 'diproses_oleh', 'alasan']
    const esc = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`
    const body = view.map((p) => [p.dibuat, p.noInvoice, p.orderKode, p.customerNama, p.tahap, accountText(p.akun), p.nominal, p.nominalDiterima ?? '', p.status, p.diprosesOleh ?? '', p.alasan ?? ''].map(esc).join(','))
    const url = URL.createObjectURL(new Blob(['﻿' + [head.join(','), ...body].join('\n')], { type: 'text/csv' }))
    const a = document.createElement('a'); a.href = url; a.download = 'transaksi-pembayaran.csv'; a.click(); URL.revokeObjectURL(url)
  }
  return (
    <section className="panel">
      <CardTitle count={view.length} right={<>
        <input className={inputCls + ' w-full sm:w-64'} placeholder="Cari invoice, pesanan, pelanggan…" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Cari transaksi" />
        <select className={inputCls + ' w-full sm:w-44'} value={st} onChange={(e) => setSt(e.target.value as PaymentStatus | '')} aria-label="Filter status pembayaran">
          <option value="">Semua status</option>{(Object.keys(paymentStatusLabel) as PaymentStatus[]).map((s) => <option key={s} value={s}>{paymentStatusLabel[s]}</option>)}
        </select>
        <button className="btn btn-outline" onClick={csv} disabled={!view.length}><Download className="h-4 w-4" /> Ekspor CSV</button>
      </>}>Semua transaksi</CardTitle>
      {!view.length ? <p className="px-5 pb-5 text-muted-foreground">Tidak ada transaksi yang cocok.</p> : (
        <div className="overflow-x-auto"><table className="w-full min-w-[48rem] text-left text-sm">
          <thead className="label-tech border-b border-border"><tr><th className="p-3">Waktu</th><th className="p-3">Invoice</th><th className="p-3">Pesanan</th><th className="p-3">Tahap</th><th className="p-3">Kanal</th><th className="p-3 text-right">Nominal</th><th className="p-3">Status</th></tr></thead>
          <tbody>{view.map((p) => (
            <tr key={p.id} className="border-b border-border">
              <td className="p-3">{formatTanggalJam(p.dibuat)}</td><td className="p-3 font-mono text-xs">{p.noInvoice}</td>
              <td className="p-3"><Link className="font-mono text-primary" href={`/admin/orders/${p.orderKode}`}>{p.orderKode}</Link><br /><span className="text-xs text-muted-foreground">{p.customerNama}</span></td>
              <td className="p-3">{stageLabel[p.tahap]}</td><td className="p-3 text-xs">{accountText(p.akun)}</td>
              <td className="p-3 text-right font-mono">{formatRupiah(p.nominalDiterima ?? p.nominal)}</td><td className="p-3"><PaymentBadge s={p.status} /></td>
            </tr>))}</tbody></table></div>
      )}
    </section>
  )
}

function Refunds() {
  const { data, loading, error, reload } = useAsync(() => paymentService.refunds(), [])
  return (
    <AsyncState loading={loading} error={error} onRetry={reload} empty={!data?.length} emptyText="Belum ada refund. Refund dicatat dari detail pesanan yang dibatalkan.">
      {data && <div className="panel overflow-x-auto"><table className="w-full min-w-[36rem] text-left text-sm">
        <thead className="label-tech border-b border-border"><tr><th className="p-3">Waktu</th><th className="p-3">Pesanan</th><th className="p-3">Keterangan</th><th className="p-3">Oleh</th><th className="p-3 text-right">Jumlah</th></tr></thead>
        <tbody>{data.map((r) => (
          <tr key={r.id} className="border-b border-border"><td className="p-3">{formatTanggalJam(r.waktu)}</td>
            <td className="p-3"><Link className="font-mono text-primary" href={`/admin/orders/${r.orderKode}`}>{r.orderKode}</Link></td>
            <td className="p-3">{r.alasan}</td><td className="p-3">{r.oleh}</td><td className="p-3 text-right font-mono">{formatRupiah(r.jumlah)}</td></tr>))}</tbody></table></div>}
    </AsyncState>
  )
}

const blank = (): PaymentAccount => ({ id: '', metode: 'bank', nama: '', nomor: '', atasNama: '', aktif: true })

function Settings() {
  const st = useAsync(() => paymentService.settings(), [])
  const acc = useAsync(() => paymentService.accounts(), [])
  const { flash, node } = useFlash()
  const [form, setForm] = useState<PaymentSettings | null>(null)
  const [edit, setEdit] = useState<PaymentAccount>(blank())
  useEffect(() => { if (st.data) setForm(st.data) }, [st.data])

  const run = async (fn: () => Promise<unknown>, ok: string, after?: () => void) => {
    try { await fn(); flash(true, ok); after?.() } catch (e) { flash(false, e instanceof Error ? e.message : 'Gagal.') }
  }
  const qris = (f: File) => {
    if (!['image/png', 'image/jpeg'].includes(f.type) || f.size > 600 * 1024) return flash(false, 'Gambar QRIS harus PNG/JPG maks. 600 KB.')
    const r = new FileReader(); r.onload = () => setEdit((e) => ({ ...e, gambar: r.result as string })); r.readAsDataURL(f)
  }

  return (
    <div className="space-y-6">
      {form && (
        <form className="panel grid gap-4 p-5 sm:grid-cols-4" onSubmit={(e) => { e.preventDefault(); void run(() => paymentService.saveSettings(form), 'Aturan pembayaran disimpan.', st.reload) }}>
          <Field label="Batas bayar (jam)"><input className={inputCls} inputMode="numeric" value={form.batasBayarJam} onChange={(e) => setForm({ ...form, batasBayarJam: Number(e.target.value.replace(/\D/g, '')) })} /></Field>
          <Field label="DP (%)"><input className={inputCls} inputMode="numeric" value={form.dpPersen} onChange={(e) => setForm({ ...form, dpPersen: Number(e.target.value.replace(/\D/g, '')) })} /></Field>
          <Field label="DP boleh mulai (Rp)"><input className={inputCls} inputMode="numeric" value={form.minimalDp} onChange={(e) => setForm({ ...form, minimalDp: Number(e.target.value.replace(/\D/g, '')) })} /></Field>
          <div className="flex items-end"><button className="btn btn-primary w-full">Simpan aturan</button></div>
          <p className="text-xs text-muted-foreground sm:col-span-4">Aturan baru berlaku untuk tagihan yang terbit setelah disimpan. Tagihan lewat batas bayar membatalkan pesanan otomatis.</p>
        </form>
      )}

      <AsyncState loading={acc.loading && !acc.data} error={acc.error} onRetry={acc.reload} empty={!acc.data}>
        {acc.data && (
          <div className="panel overflow-x-auto"><table className="w-full min-w-[40rem] text-left text-sm">
            <thead className="label-tech border-b border-border"><tr><th className="p-3">Kanal</th><th className="p-3">Nomor</th><th className="p-3">Atas nama</th><th className="p-3">Status</th><th /></tr></thead>
            <tbody>{acc.data.map((a) => (
              <tr key={a.id} className="border-b border-border">
                <td className="p-3">{methodLabel[a.metode]} · {a.nama}{a.gambar ? ' · QR ✓' : ''}</td><td className="p-3 font-mono text-xs">{a.nomor}</td><td className="p-3">{a.atasNama}</td>
                <td className="p-3">{a.aktif ? 'Aktif' : 'Nonaktif'}</td>
                <td className="flex justify-end gap-1 p-3">
                  <button className="btn btn-outline h-8 px-3" onClick={() => setEdit(a)}>Ubah</button>
                  <button aria-label={`Hapus ${a.nama}`} className="p-1.5 hover:text-destructive" onClick={() => run(() => paymentService.removeAccount(a.id), 'Kanal dihapus.', acc.reload)}><Trash2 className="h-4 w-4" /></button>
                </td></tr>))}</tbody></table></div>
        )}
      </AsyncState>

      <form className="panel grid gap-4 p-5 sm:grid-cols-3" onSubmit={(e) => { e.preventDefault(); void run(() => paymentService.saveAccount(edit), edit.id ? 'Kanal diperbarui.' : 'Kanal ditambahkan.', () => { setEdit(blank()); acc.reload() }) }}>
        <h2 className="text-lg font-bold sm:col-span-3">{edit.id ? `Ubah kanal ${edit.nama}` : 'Tambah kanal pembayaran'}</h2>
        <Field label="Jenis"><select className={inputCls} value={edit.metode} onChange={(e) => setEdit({ ...edit, metode: e.target.value as PaymentMethod })}>
          {(Object.keys(methodLabel) as PaymentMethod[]).map((m) => <option key={m} value={m}>{methodLabel[m]}</option>)}</select></Field>
        <Field label="Nama bank / kanal"><input className={inputCls} value={edit.nama} onChange={(e) => setEdit({ ...edit, nama: e.target.value })} placeholder="BCA, DANA, QRIS…" /></Field>
        <Field label={edit.metode === 'bank' ? 'Nomor rekening' : edit.metode === 'qris' ? 'NMID' : 'Nomor e-wallet'}><input className={inputCls} value={edit.nomor} onChange={(e) => setEdit({ ...edit, nomor: e.target.value })} /></Field>
        <Field label="Atas nama"><input className={inputCls} value={edit.atasNama} onChange={(e) => setEdit({ ...edit, atasNama: e.target.value })} /></Field>
        {edit.metode === 'qris' && (
          <Field label="Gambar QRIS statis (PNG/JPG ≤ 600 KB)"><input type="file" accept=".png,.jpg,.jpeg" className={inputCls} onChange={(e) => { const f = e.target.files?.[0]; if (f) qris(f); e.target.value = '' }} /></Field>
        )}
        <label className="flex items-end gap-2 pb-2 text-sm"><input type="checkbox" checked={edit.aktif} onChange={(e) => setEdit({ ...edit, aktif: e.target.checked })} /> Aktif (tampil ke pelanggan)</label>
        {edit.gambar && <img src={edit.gambar} alt="Pratinjau QRIS" className="max-h-40 border border-border bg-white p-1 sm:col-span-3" />}
        <div className="flex gap-2 sm:col-span-3">
          <button className="btn btn-primary">{edit.id ? 'Simpan perubahan' : 'Tambah kanal'}</button>
          {edit.id && <button type="button" className="btn btn-outline" onClick={() => setEdit(blank())}>Batal</button>}
        </div>
        <div className="sm:col-span-3">{node}</div>
      </form>
    </div>
  )
}
