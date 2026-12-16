'use client'
import { useEffect, useMemo, useState } from 'react'
import { Trash2 } from 'lucide-react'
import AsyncState from '@/components/common/AsyncState'
import Field from '@/components/common/Field'
import { useAsync } from '@/hooks/useAsync'
import { useFlash } from '@/hooks/useFlash'
import { stockApi, type Material, type RecipeLine } from '@/services/stock.api'
import { inputCls } from '@/utils/labels'
import { MaterialPicker } from './MaterialPicker'

type Kind = 'produk' | 'teknik'

/**
 * Resep (BOM): bahan yang dipakai per 1 pcs. Resep produk = bahan di luar kaos polos (label, kemasan, dll.);
 * kaos polos per ukuran dipilih otomatis dari bahan dasar. Resep teknik dibedakan per ukuran cetak.
 * Kebutuhan pesanan = Σ qty per pcs × jumlah pcs; paket diurai sampai bahan penyusunnya.
 */
export default function RecipeEditor({ materials }: { materials: Material[] }) {
  const opts = useAsync(() => stockApi.bomOptions(), [])
  const [kind, setKind] = useState<Kind>('produk')
  const [id, setId] = useState<number | ''>('')
  const list = kind === 'produk' ? opts.data?.products : opts.data?.techniques
  useEffect(() => { setId('') }, [kind])

  return (
    <AsyncState loading={opts.loading && !opts.data} error={opts.error} onRetry={opts.reload} empty={!opts.data}>
      <div className="space-y-4">
        <div className="grid gap-3 sm:grid-cols-3">
          <Field label="Jenis resep">
            <select className={inputCls} value={kind} onChange={(e) => setKind(e.target.value as Kind)}>
              <option value="produk">Produk</option><option value="teknik">Teknik cetak</option>
            </select>
          </Field>
          <Field label={kind === 'produk' ? 'Produk' : 'Teknik'}>
            <select className={inputCls} value={id} onChange={(e) => setId(e.target.value ? Number(e.target.value) : '')}>
              <option value="">— pilih —</option>
              {list?.map((x) => <option key={x.id} value={x.id}>{x.nama}{x.aktif ? '' : ' (nonaktif)'} · {x.jumlahResep} bahan</option>)}
            </select>
          </Field>
        </div>
        {id === '' ? <p className="text-sm text-muted-foreground">Pilih {kind === 'produk' ? 'produk' : 'teknik'} untuk melihat dan mengubah resepnya.</p> : (
          <RecipeLoader key={`${kind}-${id}`} kind={kind} id={id} materials={materials}
            printSizes={opts.data?.printSizes ?? []} onSaved={opts.reload} />
        )}
      </div>
    </AsyncState>
  )
}

function RecipeLoader({ kind, id, materials, printSizes, onSaved }: {
  kind: Kind; id: number; materials: Material[]; printSizes: { kode: string; label: string }[]; onSaved: () => void
}) {
  const data = useAsync(() => (kind === 'produk' ? stockApi.productBom(id) : stockApi.techniqueBom(id)), [kind, id])
  const { flash, node } = useFlash()
  const save = async (l: RecipeLine[]) => {
    try {
      await (kind === 'produk' ? stockApi.saveProductBom(id, l) : stockApi.saveTechniqueBom(id, l))
      flash(true, 'Resep disimpan. Pesanan berikutnya memakai resep ini.'); data.reload(); onSaved()
    } catch (x) { flash(false, x instanceof Error ? x.message : 'Gagal menyimpan resep.') }
  }
  return (
    <div className="space-y-3">
      <AsyncState loading={data.loading && !data.data} error={data.error} onRetry={data.reload} empty={!data.data}>
        {data.data && <RecipeLines initial={data.data} materials={materials} allowPaket
          printSizes={kind === 'teknik' ? printSizes : undefined} qtyLabel="Jumlah per pcs" onSave={save} />}
      </AsyncState>
      {node}
    </div>
  )
}

/** Editor daftar baris bahan + jumlah. Dipakai untuk resep produk/teknik dan isi paket bahan. */
export function RecipeLines({ initial, materials, onSave, printSizes, allowPaket = false, qtyLabel, excludeId }: {
  initial: RecipeLine[]; materials: Material[]; onSave: (l: RecipeLine[]) => Promise<void>
  printSizes?: { kode: string; label: string }[]; allowPaket?: boolean; qtyLabel: string; excludeId?: number
}) {
  const [lines, setLines] = useState<RecipeLine[]>(initial)
  const [matId, setMatId] = useState<number | ''>('')
  const [qty, setQty] = useState('')
  const [size, setSize] = useState(printSizes?.[0]?.kode ?? '')
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  const pickable = useMemo(() => materials.filter((m) => m.id !== excludeId), [materials, excludeId])
  const dirty = JSON.stringify(lines) !== JSON.stringify(initial)
  const keyOf = (l: RecipeLine) => `${l.printSizeKode ?? ''}:${l.materialId}`

  const add = () => {
    const n = Number(qty.replace(',', '.'))
    const m = materials.find((x) => x.id === matId)
    if (!m || !(n > 0)) return setErr('Pilih bahan dan isi jumlah lebih dari 0.')
    if (printSizes && !size) return setErr('Pilih ukuran cetak.')
    const l: RecipeLine = { materialId: m.id, kode: m.kode, nama: m.nama, satuan: m.satuan, qty: n, ...(printSizes ? { printSizeKode: size } : {}) }
    // bahan yang sama (dan ukuran yang sama) diganti jumlahnya, bukan diduplikasi
    setLines((cur) => [...cur.filter((x) => keyOf(x) !== keyOf(l)), l])
    setErr(''); setQty(''); setMatId('')
  }
  const save = async () => { setBusy(true); try { await onSave(lines) } finally { setBusy(false) } }
  const sorted = [...lines].sort((a, b) => keyOf(a).localeCompare(keyOf(b)))

  return (
    <div className="space-y-4">
      {sorted.length === 0 ? <p className="text-sm text-muted-foreground">Belum ada bahan.</p> : (
        <div className="panel overflow-x-auto"><table className="w-full min-w-[30rem] text-left text-sm">
          <thead className="label-tech border-b border-border"><tr>
            {printSizes && <th className="p-3">Ukuran cetak</th>}<th className="p-3">Bahan</th>
            <th className="p-3 text-right">{qtyLabel}</th><th className="p-3" /></tr></thead>
          <tbody>{sorted.map((l) => (
            <tr key={keyOf(l)} className="border-b border-border">
              {printSizes && <td className="p-3 font-mono">{l.printSizeKode}</td>}
              <td className="p-3"><span className="block">{l.nama}</span><span className="font-mono text-[11px] text-muted-foreground">{l.kode}</span></td>
              <td className="p-3 text-right">
                <input className={inputCls + ' ml-auto w-28 text-right'} inputMode="decimal" value={String(l.qty)} aria-label={`Jumlah ${l.nama}${l.printSizeKode ? ` ukuran ${l.printSizeKode}` : ''}`}
                  onChange={(e) => { const v = Number(e.target.value.replace(',', '.')); setLines((cur) => cur.map((x) => keyOf(x) === keyOf(l) ? { ...x, qty: Number.isFinite(v) ? v : 0 } : x)) }} />
                <span className="text-xs text-muted-foreground"> {l.satuan}</span>
              </td>
              <td className="p-3 text-right"><button type="button" aria-label={`Hapus ${l.nama}${l.printSizeKode ? ` ukuran ${l.printSizeKode}` : ''}`} className="rounded p-1.5 hover:text-destructive"
                onClick={() => setLines((cur) => cur.filter((x) => keyOf(x) !== keyOf(l)))}><Trash2 className="h-4 w-4" /></button></td>
            </tr>))}</tbody></table></div>
      )}

      <div className="panel grid gap-3 p-4 sm:grid-cols-4">
        {printSizes && (
          <Field label="Ukuran cetak"><select className={inputCls} value={size} onChange={(e) => setSize(e.target.value)}>
            {printSizes.map((s) => <option key={s.kode} value={s.kode}>{s.label} ({s.kode})</option>)}</select></Field>
        )}
        <div className="sm:col-span-2">
          <Field label="Bahan"><MaterialPicker materials={pickable} value={matId} onChange={setMatId} allowPaket={allowPaket} /></Field>
        </div>
        <Field label={qtyLabel}><input className={inputCls} inputMode="decimal" value={qty} onChange={(e) => setQty(e.target.value)} placeholder="mis. 1 atau 0,25" /></Field>
        <div className="flex items-end sm:col-span-4 sm:justify-end"><button type="button" className="btn btn-outline" onClick={add}>Tambah ke daftar</button></div>
        {err && <p className="text-sm text-destructive sm:col-span-4">{err}</p>}
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <button type="button" className="btn btn-primary" disabled={!dirty || busy || lines.some((l) => !(l.qty > 0))} onClick={save}>
          {busy ? 'Menyimpan…' : 'Simpan'}
        </button>
        {dirty && <button type="button" className="btn btn-outline" onClick={() => setLines(initial)}>Batalkan perubahan</button>}
        {lines.some((l) => !(l.qty > 0)) && <span className="text-sm text-destructive">Jumlah harus lebih dari 0.</span>}
      </div>
    </div>
  )
}
