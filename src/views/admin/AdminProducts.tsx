'use client'
import { useState } from 'react'
import { Pencil, Search, Trash2 } from 'lucide-react'
import AsyncState from '@/components/common/AsyncState'
import Field from '@/components/common/Field'
import { useAsync } from '@/hooks/useAsync'
import { useFlash } from '@/hooks/useFlash'
import { catalogService } from '@/services/catalog.service'
import { formatRupiah } from '@/utils/format'
import { categories, categoryLabel, inputCls, modelFor } from '@/utils/labels'
import type { Product, ProductCategory } from '@/types'
import PageTitle, { CardTitle } from '@/components/dashboard/PageTitle'

const empty: Product = { id: '', nama: '', kategori: 'tshirt', deskripsi: '', hargaDasar: 0, minimalOrder: 12, estimasiProduksiHari: 14, gambar: '', modelUrl: modelFor.tshirt, stok: 0, stokMinimum: 0 }

export default function AdminProducts() {
  const { data, loading, error, reload } = useAsync(() => catalogService.list(), [])
  const [f, setF] = useState<Product>(empty)
  const [busy, setBusy] = useState(false)
  const [q, setQ] = useState('')
  const { flash, node } = useFlash()
  const num = (k: keyof Product) => (e: React.ChangeEvent<HTMLInputElement>) => setF({ ...f, [k]: Math.max(0, Math.floor(Number(e.target.value) || 0)) })

  const submit = async (e: React.FormEvent) => {
    e.preventDefault(); setBusy(true)
    try {
      await catalogService.save({ ...f, nama: f.nama.trim(), modelUrl: modelFor[f.kategori] })
      flash(true, f.id ? 'Produk diperbarui.' : 'Produk ditambahkan.'); setF(empty); reload()
    } catch (x) { flash(false, x instanceof Error ? x.message : 'Gagal.') } finally { setBusy(false) }
  }
  const del = async (p: Product) => {
    if (!window.confirm(`Hapus "${p.nama}"?`)) return
    try { await catalogService.remove(p.id); flash(true, 'Produk dihapus.'); reload() } catch (x) { flash(false, x instanceof Error ? x.message : 'Gagal.') }
  }
  const rows = (data ?? []).filter((p) => !q || (p.nama + categoryLabel[p.kategori]).toLowerCase().includes(q.toLowerCase()))
  return (
    <div className="space-y-6">
      <PageTitle eyebrow="Manajemen toko" title="Daftar Barang" sub="Lihat harga dasar, estimasi produksi, dan tingkat stok setiap barang." />
      <form onSubmit={submit} className="panel grid gap-4 p-5 sm:grid-cols-2 lg:grid-cols-3">
        <h2 className="section-title sm:col-span-2 lg:col-span-3">{f.id ? 'Edit produk' : 'Tambah produk'}</h2>
        <Field label="Nama"><input className={inputCls} value={f.nama} onChange={(e) => setF({ ...f, nama: e.target.value })} required /></Field>
        <Field label="Kategori"><select className={inputCls} value={f.kategori} onChange={(e) => setF({ ...f, kategori: e.target.value as ProductCategory })}>
          {categories.map((c) => <option key={c} value={c}>{categoryLabel[c]}</option>)}</select></Field>
        <Field label="Harga dasar (Rp)"><input type="number" min={0} className={inputCls} value={f.hargaDasar} onChange={num('hargaDasar')} /></Field>
        <Field label="Minimal order (pcs)"><input type="number" min={1} className={inputCls} value={f.minimalOrder} onChange={num('minimalOrder')} /></Field>
        <Field label="Estimasi produksi (hari)"><input type="number" min={1} className={inputCls} value={f.estimasiProduksiHari} onChange={num('estimasiProduksiHari')} /></Field>
        <Field label="Stok saat ini"><input type="number" min={0} className={inputCls} value={f.stok} onChange={num('stok')} /></Field>
        <Field label="Stok minimum"><input type="number" min={0} className={inputCls} value={f.stokMinimum} onChange={num('stokMinimum')} /></Field>
        <div className="flex items-end gap-2 sm:col-span-2">
          <button className="btn btn-primary" disabled={busy}>{busy ? 'Menyimpan…' : f.id ? 'Simpan perubahan' : 'Tambah'}</button>
          {f.id && <button type="button" className="btn btn-outline" onClick={() => setF(empty)}>Batal</button>}
          {node}
        </div>
      </form>
      <section className="panel">
        <CardTitle count={rows.length} right=<label className="relative w-full sm:w-72">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
            <input className={inputCls + ' pl-9'} placeholder="Cari produk…" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Cari produk" />
          </label>>Daftar barang</CardTitle>
      <AsyncState loading={loading} error={error} onRetry={reload} empty={!rows.length} emptyText="Tidak ada produk yang cocok.">
        <div className="overflow-x-auto"><table className="w-full min-w-[40rem] text-left text-sm">
          <thead className="label-tech border-y border-border"><tr><th className="px-5 py-3">Produk</th><th className="p-3">Harga dasar</th><th className="p-3">Min. order</th><th className="p-3">Estimasi</th><th className="p-3">Stok</th><th className="px-5 py-3 text-right">Aksi</th></tr></thead>
          <tbody>{rows.map((p) => (
            <tr key={p.id} className="border-b border-border">
              <td className="px-5 py-3"><span className="font-semibold">{p.nama}</span><br /><span className="label-tech">{categoryLabel[p.kategori]}</span></td><td className="p-3">{formatRupiah(p.hargaDasar)}</td>
              <td className="p-3">{p.minimalOrder}</td><td className="p-3">{p.estimasiProduksiHari} hari</td>
              <td className={`p-3 font-mono ${p.stok <= p.stokMinimum ? 'text-destructive' : ''}`}>{p.stok}/{p.stokMinimum}</td>
              <td className="px-5 py-3 text-right"><button aria-label={`Edit ${p.nama}`} className="rounded p-2 hover:text-primary" onClick={() => { setF(p); window.scrollTo({ top: 0 }) }}><Pencil className="h-4 w-4" /></button>
                <button aria-label={`Hapus ${p.nama}`} className="rounded p-2 hover:text-destructive" onClick={() => del(p)}><Trash2 className="h-4 w-4" /></button></td>
            </tr>))}</tbody></table></div>
        <p className="px-5 py-3 text-sm text-muted-foreground">Menampilkan {rows.length} dari {data?.length ?? 0} barang</p>
      </AsyncState>
      </section>
    </div>
  )
}
