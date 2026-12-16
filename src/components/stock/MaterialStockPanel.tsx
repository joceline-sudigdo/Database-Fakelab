'use client'
import { useEffect, useMemo, useState } from 'react'
import AsyncState from '@/components/common/AsyncState'
import Field from '@/components/common/Field'
import StatCard from '@/components/dashboard/StatCard'
import { useAsync } from '@/hooks/useAsync'
import { useFlash } from '@/hooks/useFlash'
import { stockApi, type Material } from '@/services/stock.api'
import { useAuthStore } from '@/stores/authStore'
import { formatRupiah, formatTanggalJam } from '@/utils/format'
import { inputCls } from '@/utils/labels'

const GROUPS: [string, string][] = [['', 'Semua kelompok'], ['bahan_dasar', 'Bahan dasar (kaos polos dll.)'], ['tinta', 'Tinta'],
  ['film', 'Film'], ['kemasan', 'Kemasan'], ['aksesori', 'Aksesori']]
const STATUS_TONE: Record<string, string> = { aman: 'text-success', menipis: 'text-destructive', habis: 'text-destructive' }
// Baris yang perlu segera dibeli diberi latar merah tipis (habis lebih pekat) + garis kiri.
const ROW_TONE: Record<string, string> = { menipis: 'bg-destructive/[0.06] shadow-[inset_4px_0_0_hsl(var(--destructive))]', habis: 'bg-destructive/[0.14] shadow-[inset_4px_0_0_hsl(var(--destructive))]' }
const URGENSI: Record<string, number> = { habis: 0, menipis: 1 }
const PAGE_SIZES = [10, 25, 50]
const MOVE_LABEL: Record<string, string> = { reservasi: 'Reservasi', lepas_reservasi: 'Lepas reservasi', pemakaian: 'Pemakaian',
  pembelian: 'Pembelian', penyesuaian: 'Penyesuaian' }
const num = (n: number) => n.toLocaleString('id-ID', { maximumFractionDigits: 3 })

type Tab = 'stok' | 'mutasi' | 'kekurangan'

/** Stok per bahan (mode API): bahan dasar per produk × kain × warna × ukuran, tinta, kemasan. */
export default function MaterialStockPanel() {
  const owner = useAuthStore((s) => s.user?.role === 'owner')
  const [tab, setTab] = useState<Tab>('stok')
  const [kelompok, setKelompok] = useState('')
  const [status, setStatus] = useState('')
  const [q, setQ] = useState('')
  const [cari, setCari] = useState('')
  const all = useAsync(() => stockApi.materials(), [])
  const [page, setPage] = useState(1)
  const [perPage, setPerPage] = useState(10)
  // Filter di sisi klien dari daftar bahan yang sudah dimuat agar tidak mengunduh dua kali.
  const rows = useMemo(() => {
    const needle = cari.toLowerCase()
    return (all.data ?? [])
      .filter((m) => (!kelompok || m.kelompok === kelompok) && (!status || m.status === status) && (!needle || `${m.kode} ${m.nama}`.toLowerCase().includes(needle)))
      .sort((a, b) => (URGENSI[a.status ?? ''] ?? 2) - (URGENSI[b.status ?? ''] ?? 2))
  }, [all.data, kelompok, status, cari])
  const pages = Math.max(1, Math.ceil(rows.length / perPage))
  useEffect(() => { setPage(1) }, [kelompok, status, cari, perPage])
  useEffect(() => { if (page > pages) setPage(pages) }, [page, pages])
  const shown = rows.slice((page - 1) * perPage, page * perPage)
  const moves = useAsync(() => stockApi.movements(), [])
  const short = useAsync(() => stockApi.shortage(), [])
  const { flash, node } = useFlash()
  const reload = () => { all.reload(); moves.reload(); short.reload() }

  const ringkas = useMemo(() => {
    const l = all.data ?? []
    return { total: l.length, menipis: l.filter((m) => m.status === 'menipis').length, habis: l.filter((m) => m.status === 'habis').length,
             reserved: l.filter((m) => m.reserved > 0).length }
  }, [all.data])

  return (
    <div className="space-y-6">
      <h1 className="text-3xl font-bold">Stok Bahan</h1>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Jenis bahan" value={ringkas.total} />
        <StatCard label="Menipis" value={ringkas.menipis} tone={ringkas.menipis ? 'text-warning' : ''} />
        <StatCard label="Habis" value={ringkas.habis} tone={ringkas.habis ? 'text-destructive' : ''} />
        <StatCard label="Sedang dipesan (reservasi)" value={ringkas.reserved} />
      </div>
      <p className="text-sm text-muted-foreground">
        Stok berkurang otomatis: saat pembayaran diverifikasi bahan <b>direservasi</b>, saat dikirim <b>dipakai</b>, saat batal <b>dilepas</b>.
        Tambah stok lewat <b>Pembelian</b>; koreksi hasil hitung fisik lewat <b>Penyesuaian</b>{owner ? '' : ' (admin maks. ±10% stok)'}.
      </p>

      <div className="grid gap-4 lg:grid-cols-2">
        <PurchaseForm materials={all.data ?? []} onDone={(ok, m) => { flash(ok, m); if (ok) reload() }} />
        <AdjustForm materials={all.data ?? []} onDone={(ok, m) => { flash(ok, m); if (ok) reload() }} />
      </div>
      {node}

      <div className="flex flex-wrap gap-2 border-b-2 border-border" role="tablist">
        {([['stok', 'Daftar stok'], ['mutasi', 'Riwayat mutasi'], ['kekurangan', `Kekurangan untuk pesanan${short.data?.length ? ` (${short.data.length})` : ''}`]] as [Tab, string][]).map(([k, l]) => (
          <button key={k} role="tab" aria-selected={tab === k} onClick={() => setTab(k)}
            className={`-mb-0.5 border-b-4 px-3 py-2 font-mono text-[11px] font-bold uppercase tracking-widest ${tab === k ? 'border-primary text-foreground' : 'border-transparent text-muted-foreground hover:text-foreground'}`}>{l}</button>
        ))}
      </div>

      {tab === 'stok' && (<>
        <form className="grid gap-3 sm:grid-cols-4" onSubmit={(e) => { e.preventDefault(); setCari(q.trim()) }}>
          <Field label="Kelompok"><select className={inputCls} value={kelompok} onChange={(e) => setKelompok(e.target.value)}>
            {GROUPS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></Field>
          <Field label="Status"><select className={inputCls} value={status} onChange={(e) => setStatus(e.target.value)}>
            <option value="">Semua</option><option value="aman">Aman</option><option value="menipis">Menipis</option><option value="habis">Habis</option></select></Field>
          <Field label="Cari kode / nama"><input className={inputCls} value={q} onChange={(e) => setQ(e.target.value)} placeholder="mis. Kaos Putih M" /></Field>
          <div className="flex items-end"><button className="btn btn-outline w-full">Cari</button></div>
        </form>
        <AsyncState loading={all.loading} error={all.error} onRetry={all.reload} empty={!rows.length} emptyText="Tidak ada bahan yang cocok.">
          <div className="panel overflow-x-auto"><table className="w-full min-w-[46rem] text-left text-sm">
            <thead className="label-tech border-b border-border"><tr>
              <th className="p-3">Bahan</th><th className="p-3 text-right">Fisik</th><th className="p-3 text-right">Dipesan</th>
              <th className="p-3 text-right">Tersedia</th><th className="p-3 text-right">Minimum</th><th className="p-3">Status</th></tr></thead>
            <tbody>{shown.map((m) => (
              <tr key={m.id} className={`border-b border-border ${ROW_TONE[m.status ?? ''] ?? ''}`}>
                <td className="p-3"><span className="block">{m.nama}</span><span className="font-mono text-[11px] text-muted-foreground">{m.kode}</span></td>
                <td className="whitespace-nowrap p-3 text-right font-mono">{num(m.onHand)} {m.satuan}</td>
                <td className="whitespace-nowrap p-3 text-right font-mono">{num(m.reserved)}</td>
                <td className="whitespace-nowrap p-3 text-right font-mono font-bold">{num(m.available)}</td>
                <td className="whitespace-nowrap p-3 text-right font-mono">{num(m.stokMinimum)}</td>
                <td className={`whitespace-nowrap p-3 font-mono text-[11px] font-bold uppercase ${STATUS_TONE[m.status ?? ''] ?? ''}`}>{m.status === 'menipis' || m.status === 'habis' ? `⚠ ${m.status}` : (m.status ?? '-')}</td>
              </tr>))}</tbody></table>
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border p-3 text-xs">
              <span className="text-muted-foreground">
                {rows.length ? `${(page - 1) * perPage + 1}–${Math.min(page * perPage, rows.length)} dari ${rows.length} bahan` : ''}
              </span>
              <div className="flex items-center gap-2">
                <label className="flex items-center gap-1 text-muted-foreground">Per halaman
                  <select className="border border-border bg-background px-2 py-1" value={perPage} onChange={(e) => setPerPage(Number(e.target.value))}>
                    {PAGE_SIZES.map((n) => <option key={n} value={n}>{n}</option>)}
                  </select>
                </label>
                <button type="button" className="btn btn-outline px-3 py-1" disabled={page <= 1} onClick={() => setPage(1)} aria-label="Halaman pertama">«</button>
                <button type="button" className="btn btn-outline px-3 py-1" disabled={page <= 1} onClick={() => setPage(page - 1)} aria-label="Sebelumnya">‹</button>
                <span className="font-mono">{page} / {pages}</span>
                <button type="button" className="btn btn-outline px-3 py-1" disabled={page >= pages} onClick={() => setPage(page + 1)} aria-label="Berikutnya">›</button>
                <button type="button" className="btn btn-outline px-3 py-1" disabled={page >= pages} onClick={() => setPage(pages)} aria-label="Halaman terakhir">»</button>
              </div>
            </div>
          </div>
        </AsyncState>
      </>)}

      {tab === 'mutasi' && (
        <AsyncState loading={moves.loading} error={moves.error} onRetry={moves.reload} empty={!moves.data?.length} emptyText="Belum ada mutasi stok.">
          <div className="panel overflow-x-auto"><table className="w-full min-w-[46rem] text-left text-sm">
            <thead className="label-tech border-b border-border"><tr><th className="p-3">Waktu</th><th className="p-3">Jenis</th><th className="p-3">Bahan</th>
              <th className="p-3 text-right">Fisik</th><th className="p-3 text-right">Dipesan</th><th className="p-3">Keterangan</th></tr></thead>
            <tbody>{moves.data?.map((m) => (
              <tr key={m.id} className="border-b border-border">
                <td className="p-3 font-mono text-xs">{formatTanggalJam(m.waktu)}</td>
                <td className="p-3">{MOVE_LABEL[m.jenis] ?? m.jenis}</td>
                <td className="p-3">{m.nama}</td>
                <td className="whitespace-nowrap p-3 text-right font-mono">{m.deltaOnHand ? `${m.deltaOnHand > 0 ? '+' : ''}${num(m.deltaOnHand)} → ${num(m.saldoOnHand)}` : '-'}</td>
                <td className="whitespace-nowrap p-3 text-right font-mono">{m.deltaReserved ? `${m.deltaReserved > 0 ? '+' : ''}${num(m.deltaReserved)} → ${num(m.saldoReserved)}` : '-'}</td>
                <td className="p-3 text-xs">{m.catatan}{m.olehNama ? ` · ${m.olehNama}` : ''}</td>
              </tr>))}</tbody></table></div>
        </AsyncState>
      )}

      {tab === 'kekurangan' && (
        <AsyncState loading={short.loading} error={short.error} onRetry={short.reload} empty={!short.data?.length} emptyText="Stok cukup untuk semua pesanan yang belum diproses.">
          <div className="panel overflow-x-auto"><table className="w-full min-w-[34rem] text-left text-sm">
            <thead className="label-tech border-b border-border"><tr><th className="p-3">Bahan</th><th className="p-3 text-right">Butuh</th>
              <th className="p-3 text-right">Tersedia</th><th className="p-3 text-right">Kurang</th></tr></thead>
            <tbody>{short.data?.map((s) => (
              <tr key={s.materialId} className="border-b border-border"><td className="p-3">{s.nama}</td>
                <td className="whitespace-nowrap p-3 text-right font-mono">{num(s.kebutuhan)}</td><td className="whitespace-nowrap p-3 text-right font-mono">{num(s.available)}</td>
                <td className="whitespace-nowrap p-3 text-right font-mono font-bold text-destructive">{num(s.kurang)} {s.satuan}</td></tr>))}</tbody></table></div>
        </AsyncState>
      )}
    </div>
  )
}

/** Pilih bahan dengan kotak cari (ada ±1.000 bahan, terlalu banyak untuk satu dropdown). */
function MaterialPicker({ materials, value, onChange }: { materials: Material[]; value: number | ''; onChange: (id: number | '') => void }) {
  const [q, setQ] = useState('')
  const hits = useMemo(() => {
    const words = q.toLowerCase().split(/\s+/).filter(Boolean)
    return materials.filter((m) => m.kelompok !== 'paket' && words.every((w) => `${m.kode} ${m.nama}`.toLowerCase().includes(w))).slice(0, 50)
  }, [materials, q])
  return (
    <div className="space-y-1">
      <input className={inputCls} value={q} onChange={(e) => setQ(e.target.value)} placeholder="Ketik: kaos putih 24s M" />
      <select className={inputCls} value={value} onChange={(e) => onChange(e.target.value ? Number(e.target.value) : '')}>
        <option value="">— pilih bahan ({hits.length}{hits.length === 50 ? '+' : ''}) —</option>
        {hits.map((m) => <option key={m.id} value={m.id}>{m.nama} · {num(m.onHand)} {m.satuan}</option>)}
      </select>
    </div>
  )
}

function PurchaseForm({ materials, onDone }: { materials: Material[]; onDone: (ok: boolean, msg: string) => void }) {
  const [id, setId] = useState<number | ''>('')
  const [qty, setQty] = useState('')
  const [harga, setHarga] = useState('')
  const [pemasok, setPemasok] = useState('')
  const [busy, setBusy] = useState(false)
  const m = materials.find((x) => x.id === id)
  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    const n = Number(qty), h = Number(harga)
    if (!id || !(n > 0) || !Number.isInteger(h) || h < 0 || !pemasok.trim()) return onDone(false, 'Lengkapi bahan, jumlah, harga satuan, dan pemasok.')
    setBusy(true)
    try {
      const r = await stockApi.purchase(pemasok.trim(), [{ materialId: id, qty: n, hargaSatuan: h }])
      onDone(true, `Pembelian dicatat (${formatRupiah(r.total)}). Stok bertambah dan masuk pengeluaran.`); setQty(''); setHarga('')
    } catch (x) { onDone(false, x instanceof Error ? x.message : 'Gagal.') } finally { setBusy(false) }
  }
  return (
    <form onSubmit={submit} className="panel space-y-3 p-5">
      <h2 className="text-lg font-bold">Pembelian bahan</h2>
      <Field label="Bahan"><MaterialPicker materials={materials} value={id} onChange={(v) => { setId(v); const mm = materials.find((x) => x.id === v); if (mm && !harga) setHarga(String(mm.hargaBeliTerakhir || '')) }} /></Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label={`Jumlah${m ? ` (${m.satuan})` : ''}`}><input className={inputCls} inputMode="decimal" value={qty} onChange={(e) => setQty(e.target.value)} /></Field>
        <Field label="Harga satuan (Rp)"><input className={inputCls} inputMode="numeric" value={harga} onChange={(e) => setHarga(e.target.value)} /></Field>
      </div>
      <Field label="Pemasok"><input className={inputCls} value={pemasok} onChange={(e) => setPemasok(e.target.value)} placeholder="Toko Kain Gresik" /></Field>
      <button className="btn btn-primary w-full" disabled={busy}>{busy ? 'Menyimpan…' : 'Catat pembelian'}</button>
    </form>
  )
}

function AdjustForm({ materials, onDone }: { materials: Material[]; onDone: (ok: boolean, msg: string) => void }) {
  const [id, setId] = useState<number | ''>('')
  const [delta, setDelta] = useState('')
  const [alasan, setAlasan] = useState('')
  const [busy, setBusy] = useState(false)
  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    const d = Number(delta)
    if (!id || !d || !alasan.trim()) return onDone(false, 'Pilih bahan, isi selisih (boleh negatif, bukan 0), dan alasan.')
    setBusy(true)
    try { await stockApi.adjust(id, d, alasan.trim()); onDone(true, 'Stok disesuaikan dan tercatat di riwayat mutasi.'); setDelta(''); setAlasan('') }
    catch (x) { onDone(false, x instanceof Error ? x.message : 'Gagal.') } finally { setBusy(false) }
  }
  return (
    <form onSubmit={submit} className="panel space-y-3 p-5">
      <h2 className="text-lg font-bold">Penyesuaian (stock opname)</h2>
      <Field label="Bahan"><MaterialPicker materials={materials} value={id} onChange={setId} /></Field>
      <Field label="Selisih (+/−)"><input className={inputCls} inputMode="decimal" value={delta} onChange={(e) => setDelta(e.target.value)} placeholder="-2 atau 5" /></Field>
      <Field label="Alasan"><input className={inputCls} value={alasan} onChange={(e) => setAlasan(e.target.value)} placeholder="cacat jahitan, hasil hitung fisik" /></Field>
      <button className="btn btn-outline w-full" disabled={busy}>{busy ? 'Menyimpan…' : 'Terapkan penyesuaian'}</button>
    </form>
  )
}
