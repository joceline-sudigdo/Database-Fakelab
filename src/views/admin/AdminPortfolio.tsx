'use client'
import { useState } from 'react'
import { Pencil, Trash2 } from 'lucide-react'
import AsyncState from '@/components/common/AsyncState'
import Field from '@/components/common/Field'
import PortfolioCard from '@/components/catalog/PortfolioCard'
import { useAsync } from '@/hooks/useAsync'
import { useFlash } from '@/hooks/useFlash'
import { portfolioService } from '@/services/catalog.service'
import { readSmallImage } from '@/utils/files'
import { categories, categoryLabel, inputCls } from '@/utils/labels'
import type { PortfolioItem, ProductCategory } from '@/types'
import PageTitle, { CardTitle } from '@/components/dashboard/PageTitle'

const empty: PortfolioItem = { id: '', judul: '', teknik: '', bahan: '', jumlah: 12, kategori: 'tshirt', warna: '#2b2f36' }

export default function AdminPortfolio() {
  const { data, loading, error, reload } = useAsync(() => portfolioService.list(), [])
  const [f, setF] = useState<PortfolioItem>(empty)
  const [busy, setBusy] = useState(false)
  const { flash, node } = useFlash()

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!f.teknik.trim() || !f.bahan.trim() || f.jumlah < 1) return flash(false, 'Lengkapi teknik, bahan, dan jumlah batch (minimal 1).')
    setBusy(true)
    try { await portfolioService.save(f); flash(true, f.id ? 'Entri diperbarui.' : 'Entri ditambahkan.'); setF(empty); reload() }
    catch (x) { flash(false, x instanceof Error ? x.message : 'Gagal.') } finally { setBusy(false) }
  }
  return (
    <div className="space-y-6">
      <PageTitle eyebrow="Manajemen toko" title="Kelola Portofolio" sub="Tambahkan dan kelola hasil produksi yang ditampilkan di portofolio." />
      <form onSubmit={submit} className="panel grid gap-4 p-5 sm:grid-cols-2 lg:grid-cols-3">
        <Field label="Judul"><input className={inputCls} value={f.judul} onChange={(e) => setF({ ...f, judul: e.target.value })} /></Field>
        <Field label="Teknik"><input className={inputCls} value={f.teknik} onChange={(e) => setF({ ...f, teknik: e.target.value })} /></Field>
        <Field label="Bahan"><input className={inputCls} value={f.bahan} onChange={(e) => setF({ ...f, bahan: e.target.value })} /></Field>
        <Field label="Jumlah batch (pcs)"><input type="number" min={1} className={inputCls} value={f.jumlah} onChange={(e) => setF({ ...f, jumlah: Math.floor(Number(e.target.value) || 0) })} /></Field>
        <Field label="Kategori"><select className={inputCls} value={f.kategori} onChange={(e) => setF({ ...f, kategori: e.target.value as ProductCategory })}>{categories.map((c) => <option key={c} value={c}>{categoryLabel[c]}</option>)}</select></Field>
        <Field label="Foto (maks. 300 KB)"><input type="file" accept="image/*" className="text-sm" onChange={async (e) => { const file = e.target.files?.[0]; if (!file) return; try { setF({ ...f, gambar: await readSmallImage(file) }) } catch (x) { flash(false, x instanceof Error ? x.message : 'Gagal.') } }} /></Field>
        <div className="flex items-center gap-2 sm:col-span-2 lg:col-span-3">
          <button className="btn btn-primary" disabled={busy}>{f.id ? 'Simpan perubahan' : 'Tambah entri'}</button>
          {f.id && <button type="button" className="btn btn-outline" onClick={() => setF(empty)}>Batal</button>}{node}
        </div>
      </form>
      <section className="panel">
      <CardTitle count={data?.length ?? 0}>Daftar portofolio</CardTitle>
      <AsyncState loading={loading} error={error} onRetry={reload} empty={!data?.length} emptyText="Belum ada entri portofolio.">
        <div className="grid gap-4 border-t border-border p-5 sm:grid-cols-2 xl:grid-cols-3">
          {data?.map((i) => (
            <div key={i.id}><PortfolioCard item={i} />
              <div className="mt-2 flex gap-2">
                <button className="btn btn-outline flex-1" onClick={() => { setF(i); window.scrollTo({ top: 0 }) }}><Pencil className="h-4 w-4" /> Edit</button>
                <button className="btn btn-outline flex-1 hover:border-destructive hover:text-destructive" onClick={async () => { if (window.confirm(`Hapus "${i.judul}"?`)) { await portfolioService.remove(i.id); reload() } }}><Trash2 className="h-4 w-4" /> Hapus</button>
              </div></div>
          ))}
        </div>
      </AsyncState>
      </section>
    </div>
  )
}
