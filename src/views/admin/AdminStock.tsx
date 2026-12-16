'use client'
import { useState } from 'react'
import AsyncState from '@/components/common/AsyncState'
import Field from '@/components/common/Field'
import { useAsync } from '@/hooks/useAsync'
import { useFlash } from '@/hooks/useFlash'
import { catalogService } from '@/services/catalog.service'
import { formatTanggalJam } from '@/utils/format'
import { inputCls } from '@/utils/labels'
import MaterialStockPanel from '@/components/stock/MaterialStockPanel'
import { USE_API } from '@/services/http'
import PageTitle, { CardTitle } from '@/components/dashboard/PageTitle'

/** Mode API: stok per bahan dari database. Mode mock: stok per produk (prototipe lama). */
export default function AdminStock() {
  return USE_API ? <MaterialStockPanel /> : <ProductStockMock />
}

function ProductStockMock() {
  const prods = useAsync(() => catalogService.list(), [])
  const logs = useAsync(() => catalogService.stockLogs(), [])
  const [pid, setPid] = useState('')
  const [delta, setDelta] = useState('')
  const [cat, setCat] = useState('')
  const [busy, setBusy] = useState(false)
  const { flash, node } = useFlash()
  const id = pid || prods.data?.[0]?.id || ''

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    const d = Number(delta)
    if (!Number.isInteger(d) || d === 0) return flash(false, 'Isi perubahan stok berupa bilangan bulat selain 0 (boleh negatif).')
    if (!cat.trim()) return flash(false, 'Catatan wajib diisi.')
    setBusy(true)
    try { await catalogService.adjustStock(id, d, cat.trim()); flash(true, 'Stok disesuaikan.'); setDelta(''); setCat(''); prods.reload(); logs.reload() }
    catch (x) { flash(false, x instanceof Error ? x.message : 'Gagal.') } finally { setBusy(false) }
  }
  return (
    <div className="space-y-6">
      <PageTitle eyebrow="Manajemen toko" title="Kelola Stok" sub="Sesuaikan jumlah stok dan pantau batas minimum setiap produk." />
      <AsyncState loading={prods.loading} error={prods.error} onRetry={prods.reload} empty={!prods.data?.length}>
        <form onSubmit={submit} className="panel grid gap-4 p-5 sm:grid-cols-4">
          <Field label="Produk"><select className={inputCls} value={id} onChange={(e) => setPid(e.target.value)}>{prods.data?.map((p) => <option key={p.id} value={p.id}>{p.nama}</option>)}</select></Field>
          <Field label="Perubahan (+/−)"><input className={inputCls} inputMode="numeric" value={delta} onChange={(e) => setDelta(e.target.value)} placeholder="-10 atau 50" /></Field>
          <Field label="Catatan"><input className={inputCls} value={cat} onChange={(e) => setCat(e.target.value)} /></Field>
          <div className="flex items-end"><button className="btn btn-primary w-full" disabled={busy}>Terapkan</button></div>
          <div className="sm:col-span-4">{node}</div>
        </form>
        <section className="panel"><CardTitle count={prods.data?.length ?? 0}>Daftar stok</CardTitle>
        <div className="overflow-x-auto"><table className="w-full min-w-[28rem] text-left text-sm">
          <thead className="label-tech border-y border-border"><tr><th className="p-3 pl-5">Produk</th><th className="p-3">Stok</th><th className="p-3">Minimum</th><th className="p-3">Status</th></tr></thead>
          <tbody>{prods.data?.map((p) => { const low = p.stok <= p.stokMinimum; return (
            <tr key={p.id} className="border-b border-border last:border-0"><td className="p-3 pl-5 font-semibold">{p.nama}</td><td className="p-3 font-mono">{p.stok}</td><td className="p-3 font-mono">{p.stokMinimum}</td>
              <td className="p-3"><span className="badge inline-flex items-center gap-1.5 whitespace-nowrap" data-status={low ? 'ditolak' : 'diterima'}>{low ? 'Stok rendah' : 'Aman'}</span></td></tr>) })}</tbody></table></div></section>
      </AsyncState>
      <h2 className="section-title">Riwayat penyesuaian</h2>
      <AsyncState loading={logs.loading} error={logs.error} onRetry={logs.reload} empty={!logs.data?.length} emptyText="Belum ada penyesuaian manual.">
        <ul className="panel divide-y divide-border text-sm">{logs.data?.map((l) => (
          <li key={l.id} className="flex flex-wrap justify-between gap-2 p-3"><span>{prods.data?.find((p) => p.id === l.productId)?.nama ?? l.productId} · {l.catatan}</span>
            <span className="font-mono">{l.delta > 0 ? '+' : ''}{l.delta} · {formatTanggalJam(l.waktu)}</span></li>))}</ul>
      </AsyncState>
    </div>
  )
}
