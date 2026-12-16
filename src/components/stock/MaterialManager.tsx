'use client'
import { useEffect, useMemo, useState } from 'react'
import { Pencil, Plus, Trash2 } from 'lucide-react'
import AsyncState from '@/components/common/AsyncState'
import Field from '@/components/common/Field'
import { useAsync } from '@/hooks/useAsync'
import { useFlash } from '@/hooks/useFlash'
import { stockApi, type Material, type MaterialGroup, type MaterialInput, type MaterialUnit, type SizeKey } from '@/services/stock.api'
import { inputCls } from '@/utils/labels'
import { RecipeLines } from './RecipeEditor'

const GROUPS: [MaterialGroup, string][] = [['bahan_dasar', 'Bahan dasar'], ['tinta', 'Tinta'], ['film', 'Film'],
  ['kemasan', 'Kemasan'], ['aksesori', 'Aksesori'], ['paket', 'Paket (gabungan bahan)']]
const UNITS: MaterialUnit[] = ['pcs', 'gram', 'meter', 'lembar', 'ml']
const SIZES: SizeKey[] = ['S', 'M', 'L', 'XL', '2XL', '3XL', 'ALL']
const groupLabel = Object.fromEntries(GROUPS) as Record<MaterialGroup, string>
const num = (n: number) => n.toLocaleString('id-ID', { maximumFractionDigits: 3 })
const PER_PAGE = 15

type Form = { kode: string; nama: string; kelompok: MaterialGroup; satuan: MaterialUnit; stokMinimum: string; aktif: boolean
  productId: string; warna: string; size: string }
const EMPTY: Form = { kode: '', nama: '', kelompok: 'tinta', satuan: 'pcs', stokMinimum: '0', aktif: true, productId: '', warna: '', size: '' }
const toForm = (m: Material): Form => ({ kode: m.kode, nama: m.nama, kelompok: m.kelompok, satuan: m.satuan as MaterialUnit,
  stokMinimum: String(m.stokMinimum), aktif: m.aktif, productId: m.productId ? String(m.productId) : '', warna: m.warna ?? '', size: m.size ?? '' })

/**
 * Data master bahan. Stok fisik TIDAK diisi di sini: stok awal masuk lewat Pembelian,
 * koreksi lewat Penyesuaian, supaya setiap perubahan tercatat di riwayat mutasi.
 */
export default function MaterialManager({ onChanged }: { onChanged: () => void }) {
  const mats = useAsync(() => stockApi.materials({ aktif: 'semua' }), [])
  const opts = useAsync(() => stockApi.bomOptions(), [])
  const [q, setQ] = useState('')
  const [kelompok, setKelompok] = useState('')
  const [page, setPage] = useState(1)
  const [edit, setEdit] = useState<{ id: number | null; form: Form } | null>(null)
  const [paket, setPaket] = useState<Material | null>(null)
  const { flash, node } = useFlash()
  const reload = () => { mats.reload(); onChanged() }

  const rows = useMemo(() => {
    const words = q.toLowerCase().split(/\s+/).filter(Boolean)
    return (mats.data ?? []).filter((m) => (!kelompok || m.kelompok === kelompok) && words.every((w) => `${m.kode} ${m.nama}`.toLowerCase().includes(w)))
  }, [mats.data, q, kelompok])
  const pages = Math.max(1, Math.ceil(rows.length / PER_PAGE))
  useEffect(() => { setPage(1) }, [q, kelompok])
  const shown = rows.slice((page - 1) * PER_PAGE, page * PER_PAGE)

  const toggle = async (m: Material) => {
    try { await stockApi.updateMaterial(m.id, { aktif: !m.aktif }); flash(true, `${m.nama} ${m.aktif ? 'dinonaktifkan' : 'diaktifkan'}.`); reload() }
    catch (x) { flash(false, x instanceof Error ? x.message : 'Gagal.') }
  }
  const remove = async (m: Material) => {
    if (!window.confirm(`Hapus bahan "${m.nama}"? Hanya bisa jika belum punya riwayat stok dan tidak dipakai resep.`)) return
    try { await stockApi.removeMaterial(m.id); flash(true, 'Bahan dihapus.'); reload() }
    catch (x) { flash(false, x instanceof Error ? x.message : 'Gagal.') }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end gap-3">
        <Field label="Cari kode / nama"><input className={inputCls} value={q} onChange={(e) => setQ(e.target.value)} placeholder="mis. tinta plastisol" /></Field>
        <Field label="Kelompok"><select className={inputCls} value={kelompok} onChange={(e) => setKelompok(e.target.value)}>
          <option value="">Semua</option>{GROUPS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></Field>
        <button type="button" className="btn btn-primary ml-auto" onClick={() => { setPaket(null); setEdit({ id: null, form: EMPTY }) }}>
          <Plus className="h-4 w-4" /> Tambah bahan
        </button>
      </div>
      {node}

      {edit && (
        <MaterialForm key={edit.id ?? 'baru'} id={edit.id} initial={edit.form} products={opts.data?.products ?? []}
          onCancel={() => setEdit(null)}
          onSaved={(msg) => { flash(true, msg); setEdit(null); reload() }} onError={(m) => flash(false, m)} />
      )}
      {paket && (
        <div className="panel space-y-3 p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-lg font-bold">Isi paket: {paket.nama}</h2>
            <button type="button" className="btn btn-outline" onClick={() => setPaket(null)}>Tutup</button>
          </div>
          <p className="text-sm text-muted-foreground">Bahan penyusun untuk 1 {paket.satuan} paket. Saat dipakai pesanan, paket diurai menjadi bahan-bahan ini.</p>
          <PackageEditor paket={paket} materials={mats.data ?? []} onDone={(ok, m) => flash(ok, m)} />
        </div>
      )}

      <AsyncState loading={mats.loading && !mats.data} error={mats.error} onRetry={mats.reload} empty={!rows.length} emptyText="Tidak ada bahan yang cocok.">
        <div className="panel overflow-x-auto"><table className="w-full min-w-[46rem] text-left text-sm">
          <thead className="label-tech border-b border-border"><tr><th className="p-3">Bahan</th><th className="p-3">Kelompok</th>
            <th className="p-3">Satuan</th><th className="p-3 text-right">Minimum</th><th className="p-3">Status</th><th className="p-3 text-right">Aksi</th></tr></thead>
          <tbody>{shown.map((m) => (
            <tr key={m.id} className={`border-b border-border ${m.aktif ? '' : 'opacity-60'}`}>
              <td className="p-3"><span className="block">{m.nama}</span><span className="font-mono text-[11px] text-muted-foreground">{m.kode}</span></td>
              <td className="p-3">{groupLabel[m.kelompok] ?? m.kelompok}</td>
              <td className="p-3 font-mono">{m.satuan}</td>
              <td className="p-3 text-right font-mono">{m.kelompok === 'paket' ? '-' : num(m.stokMinimum)}</td>
              <td className="p-3">
                <button type="button" className={`font-mono text-[11px] font-bold uppercase underline-offset-2 hover:underline ${m.aktif ? 'text-success' : 'text-muted-foreground'}`}
                  onClick={() => toggle(m)} title={m.aktif ? 'Klik untuk menonaktifkan' : 'Klik untuk mengaktifkan'}>{m.aktif ? 'Aktif' : 'Nonaktif'}</button>
              </td>
              <td className="whitespace-nowrap p-3 text-right">
                {m.kelompok === 'paket' && <button type="button" className="btn btn-outline mr-2 px-2 py-1 text-xs" onClick={() => { setEdit(null); setPaket(m) }}>Isi paket</button>}
                <button type="button" aria-label={`Ubah ${m.nama}`} className="rounded p-1.5 hover:text-primary" onClick={() => { setPaket(null); setEdit({ id: m.id, form: toForm(m) }) }}><Pencil className="h-4 w-4" /></button>
                <button type="button" aria-label={`Hapus ${m.nama}`} className="rounded p-1.5 hover:text-destructive" onClick={() => remove(m)}><Trash2 className="h-4 w-4" /></button>
              </td>
            </tr>))}</tbody></table>
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border p-3 text-xs">
            <span className="text-muted-foreground">{rows.length ? `${(page - 1) * PER_PAGE + 1}–${Math.min(page * PER_PAGE, rows.length)} dari ${rows.length} bahan` : ''}</span>
            <div className="flex items-center gap-2">
              <button type="button" className="btn btn-outline px-3 py-1" disabled={page <= 1} onClick={() => setPage(page - 1)} aria-label="Sebelumnya">‹</button>
              <span className="font-mono">{page} / {pages}</span>
              <button type="button" className="btn btn-outline px-3 py-1" disabled={page >= pages} onClick={() => setPage(page + 1)} aria-label="Berikutnya">›</button>
            </div>
          </div>
        </div>
      </AsyncState>
    </div>
  )
}

function MaterialForm({ id, initial, products, onCancel, onSaved, onError }: {
  id: number | null; initial: Form; products: { id: number; nama: string }[]
  onCancel: () => void; onSaved: (msg: string) => void; onError: (msg: string) => void
}) {
  const [f, setF] = useState<Form>(initial)
  const [busy, setBusy] = useState(false)
  const set = <K extends keyof Form>(k: K, v: Form[K]) => setF((cur) => ({ ...cur, [k]: v }))
  const dasar = f.kelompok === 'bahan_dasar'

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    const min = Number(f.stokMinimum.replace(',', '.'))
    if (!f.kode.trim() || !f.nama.trim()) return onError('Kode dan nama wajib diisi.')
    if (!(min >= 0)) return onError('Stok minimum harus angka 0 atau lebih.')
    if (f.warna && !/^#[0-9a-fA-F]{6}$/.test(f.warna)) return onError('Warna harus format #RRGGBB.')
    const body: MaterialInput = {
      kode: f.kode.trim(), nama: f.nama.trim(), kelompok: f.kelompok, satuan: f.satuan, stokMinimum: min, aktif: f.aktif,
      productId: dasar && f.productId ? Number(f.productId) : null,
      warna: dasar && f.warna ? f.warna : null,
      size: dasar && f.size ? (f.size as SizeKey) : null,
    }
    setBusy(true)
    try {
      if (id === null) { await stockApi.createMaterial(body); onSaved('Bahan ditambahkan. Isi stok awal lewat form Pembelian.') }
      else { await stockApi.updateMaterial(id, body); onSaved('Bahan diperbarui.') }
    } catch (x) { onError(x instanceof Error ? x.message : 'Gagal menyimpan bahan.') } finally { setBusy(false) }
  }

  return (
    <form onSubmit={submit} className="panel space-y-4 p-5">
      <h2 className="text-lg font-bold">{id === null ? 'Tambah bahan' : 'Ubah bahan'}</h2>
      <div className="grid gap-3 sm:grid-cols-3">
        <Field label="Kode"><input className={inputCls} value={f.kode} onChange={(e) => set('kode', e.target.value.toUpperCase())} placeholder="TNT-PLS-HTM" maxLength={30} /></Field>
        <div className="sm:col-span-2"><Field label="Nama"><input className={inputCls} value={f.nama} onChange={(e) => set('nama', e.target.value)} placeholder="Tinta plastisol hitam" maxLength={120} /></Field></div>
        <Field label="Kelompok"><select className={inputCls} value={f.kelompok} onChange={(e) => set('kelompok', e.target.value as MaterialGroup)}>
          {GROUPS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></Field>
        <Field label="Satuan"><select className={inputCls} value={f.satuan} onChange={(e) => set('satuan', e.target.value as MaterialUnit)}>
          {UNITS.map((u) => <option key={u} value={u}>{u}</option>)}</select></Field>
        <Field label="Stok minimum"><input className={inputCls} inputMode="decimal" value={f.stokMinimum} onChange={(e) => set('stokMinimum', e.target.value)}
          disabled={f.kelompok === 'paket'} /></Field>
        {dasar && (<>
          <Field label="Produk"><select className={inputCls} value={f.productId} onChange={(e) => set('productId', e.target.value)}>
            <option value="">—</option>{products.map((p) => <option key={p.id} value={p.id}>{p.nama}</option>)}</select></Field>
          <Field label="Warna kain (#RRGGBB)">
            <div className="flex gap-2">
              <input type="color" aria-label="Pilih warna" className="h-10 w-12 border border-border bg-background" value={f.warna || '#FFFFFF'} onChange={(e) => set('warna', e.target.value.toUpperCase())} />
              <input className={inputCls} value={f.warna} onChange={(e) => set('warna', e.target.value.toUpperCase())} placeholder="#FFFFFF" maxLength={7} />
            </div>
          </Field>
          <Field label="Ukuran"><select className={inputCls} value={f.size} onChange={(e) => set('size', e.target.value)}>
            <option value="">—</option>{SIZES.map((s) => <option key={s} value={s}>{s}</option>)}</select></Field>
        </>)}
      </div>
      <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={f.aktif} onChange={(e) => set('aktif', e.target.checked)} /> Aktif (muncul di daftar stok)</label>
      <p className="text-xs text-muted-foreground">Stok fisik tidak diisi di sini. Setelah disimpan, catat stok awal lewat <b>Pembelian</b> atau <b>Penyesuaian</b> agar tercatat di riwayat mutasi.</p>
      <div className="flex gap-3">
        <button className="btn btn-primary" disabled={busy}>{busy ? 'Menyimpan…' : 'Simpan'}</button>
        <button type="button" className="btn btn-outline" onClick={onCancel}>Batal</button>
      </div>
    </form>
  )
}

function PackageEditor({ paket, materials, onDone }: { paket: Material; materials: Material[]; onDone: (ok: boolean, msg: string) => void }) {
  const data = useAsync(() => stockApi.components(paket.id), [paket.id])
  const active = useMemo(() => materials.filter((m) => m.aktif), [materials])
  const save = async (l: Parameters<typeof stockApi.saveComponents>[1]) => {
    try { await stockApi.saveComponents(paket.id, l); onDone(true, 'Isi paket disimpan.'); data.reload() }
    catch (x) { onDone(false, x instanceof Error ? x.message : 'Gagal menyimpan isi paket.') }
  }
  return (
    <AsyncState loading={data.loading && !data.data} error={data.error} onRetry={data.reload} empty={!data.data}>
      {data.data && <RecipeLines initial={data.data} materials={active} allowPaket excludeId={paket.id} qtyLabel="Jumlah per paket" onSave={save} />}
    </AsyncState>
  )
}
