'use client'
import { useState } from 'react'
import { Search } from 'lucide-react'
import AsyncState from '@/components/common/AsyncState'
import Field from '@/components/common/Field'
import GarmentArt from '@/components/common/GarmentArt'
import { useAsync } from '@/hooks/useAsync'
import { useFlash } from '@/hooks/useFlash'
import { catalogService } from '@/services/catalog.service'
import { readSmallImage } from '@/utils/files'
import { categories, categoryLabel, inputCls } from '@/utils/labels'
import type { Product, ProductCategory } from '@/types'
import PageTitle, { CardTitle } from '@/components/dashboard/PageTitle'

// Catatan: kategori mengikuti tipe sistem (9 jenis). Admin dapat memindahkan produk antar kategori, mengubah deskripsi dan gambar.
function Row({ p, onSaved }: { p: Product; onSaved: () => void }) {
  const [v, setV] = useState(p)
  const [busy, setBusy] = useState(false)
  const { flash, node } = useFlash()
  const save = async () => {
    setBusy(true)
    try { await catalogService.save(v); flash(true, 'Tersimpan.'); onSaved() } catch (e) { flash(false, e instanceof Error ? e.message : 'Gagal.') } finally { setBusy(false) }
  }
  return (
    <article className="panel grid gap-4 p-4 md:grid-cols-[8rem_1fr]">
      <div className="bg-muted p-2">{v.gambar.startsWith('data:') ? <img src={v.gambar} alt={v.nama} className="h-28 w-full object-cover" /> : <GarmentArt kategori={v.kategori} className="h-28 w-full" />}</div>
      <div className="space-y-3">
        <h3 className="font-bold">{v.nama}</h3>
        <Field label="Kategori"><select className={inputCls} value={v.kategori} onChange={(e) => setV({ ...v, kategori: e.target.value as ProductCategory })}>
          {categories.map((c) => <option key={c} value={c}>{categoryLabel[c]}</option>)}</select></Field>
        <Field label="Deskripsi"><textarea rows={2} className={inputCls} value={v.deskripsi} onChange={(e) => setV({ ...v, deskripsi: e.target.value })} /></Field>
        <Field label="Gambar (maks. 300 KB)"><input type="file" accept="image/*" className="text-sm"
          onChange={async (e) => { const f = e.target.files?.[0]; if (!f) return; try { setV({ ...v, gambar: await readSmallImage(f) }) } catch (x) { flash(false, x instanceof Error ? x.message : 'Gagal.') } }} /></Field>
        <div className="flex items-center gap-3"><button className="btn btn-primary" disabled={busy} onClick={save}>{busy ? 'Menyimpan…' : 'Simpan'}</button>{node}</div>
      </div>
    </article>
  )
}

export default function AdminCatalog() {
  const { data, loading, error, reload } = useAsync(() => catalogService.list(), [])
  const [q, setQ] = useState('')
  const rows = (data ?? []).filter((p) => !q || p.nama.toLowerCase().includes(q.toLowerCase()))
  return (
    <div className="space-y-6">
      <PageTitle eyebrow="Manajemen toko" title="Kelola Katalog" sub="Kelola kategori, deskripsi, dan gambar produk katalog." />
      <section className="panel">
        <CardTitle count={rows.length} right=<label className="relative w-full sm:w-72">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
            <input className={inputCls + ' pl-9'} placeholder="Cari produk katalog…" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Cari produk katalog" />
          </label>>Daftar produk katalog</CardTitle>
        <AsyncState loading={loading} error={error} onRetry={reload} empty={!rows.length} emptyText="Belum ada produk. Tambahkan di menu Barang.">
          <div className="space-y-4 border-t border-border p-5">{rows.map((p) => <Row key={p.id} p={p} onSaved={() => undefined} />)}</div>
        </AsyncState>
      </section>
    </div>
  )
}
