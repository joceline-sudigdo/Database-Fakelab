'use client'
import { useState } from 'react'
import { Trash2 } from 'lucide-react'
import AsyncState from '@/components/common/AsyncState'
import BarChart from '@/components/common/BarChart'
import Field from '@/components/common/Field'
import DateRange, { allTime, type Range } from '@/components/dashboard/DateRange'
import StatCard from '@/components/dashboard/StatCard'
import { useAsync } from '@/hooks/useAsync'
import { useFlash } from '@/hooks/useFlash'
import { dashboardService } from '@/services/dashboard.service'
import { formatBulan, formatRupiah, formatTanggal, todayJkt } from '@/utils/format'
import { inputCls } from '@/utils/labels'
import PageTitle from '@/components/dashboard/PageTitle'

export default function OwnerFinance() {
  const [r, setR] = useState<Range>(allTime)
  const [by, setBy] = useState<'hari' | 'bulan'>('bulan')
  const [tgl, setTgl] = useState(todayJkt())
  const [desk, setDesk] = useState('')
  const [jml, setJml] = useState('')
  const { flash, node } = useFlash()
  const bad = !!r.from && !!r.to && r.from > r.to
  const { data, loading, error, reload } = useAsync(() => (bad ? Promise.reject(new Error('Rentang tanggal tidak valid.')) : dashboardService.finance(r.from || undefined, r.to || undefined, by)), [r.from, r.to, by])

  const add = async (e: React.FormEvent) => {
    e.preventDefault()
    try { await dashboardService.addExpense({ tanggal: tgl, deskripsi: desk, jumlah: Number(jml) }); flash(true, 'Pengeluaran dicatat.'); setDesk(''); setJml(''); reload() }
    catch (x) { flash(false, x instanceof Error ? x.message : 'Gagal.') }
  }

  return (
    <div className="space-y-6">
      <PageTitle eyebrow="Khusus owner" title="Keuangan" sub="Kas masuk terverifikasi, pengeluaran, dan laba toko." />
      <div className="flex flex-wrap items-end gap-4">
        <DateRange value={r} onChange={setR} />
        <label className="text-sm"><span className="label-tech block">Grafik per</span>
          <select className={inputCls} value={by} onChange={(e) => setBy(e.target.value as 'hari' | 'bulan')}><option value="bulan">Bulan</option><option value="hari">Hari</option></select></label>
      </div>
      <AsyncState loading={loading} error={error} onRetry={reload} empty={!data}>
        {data && (<>
          <div className="grid gap-3 sm:grid-cols-3">
            <StatCard highlight label="Kas masuk terverifikasi" value={formatRupiah(data.income)} /><StatCard label="Pengeluaran" value={formatRupiah(data.expense)} />
            <StatCard label="Laba" value={formatRupiah(data.profit)} tone={data.profit < 0 ? 'text-destructive' : 'text-success'} />
          </div>
          {data.series.length > 0 && <div className="panel p-5"><BarChart aLabel="Pemasukan" bLabel="Pengeluaran" rows={data.series.map((s) => ({ label: by === 'bulan' ? formatBulan(s.key) : s.key.slice(5), a: s.in, b: s.out }))} /></div>}
          <form onSubmit={add} className="panel grid gap-4 p-5 sm:grid-cols-4">
            <Field label="Tanggal"><input type="date" className={inputCls} value={tgl} onChange={(e) => setTgl(e.target.value)} /></Field>
            <Field label="Deskripsi"><input className={inputCls} value={desk} onChange={(e) => setDesk(e.target.value)} /></Field>
            <Field label="Jumlah (Rp)"><input className={inputCls} inputMode="numeric" value={jml} onChange={(e) => setJml(e.target.value.replace(/\D/g, ''))} /></Field>
            <div className="flex items-end"><button className="btn btn-primary w-full">Catat pengeluaran</button></div>
            <div className="sm:col-span-4">{node}</div>
          </form>
          {data.tx.length === 0 ? <p className="text-muted-foreground">Tidak ada transaksi pada rentang ini.</p> : (
            <div className="panel overflow-x-auto"><table className="w-full min-w-[34rem] text-left text-sm">
              <thead className="label-tech border-b border-border"><tr><th className="p-3">Tanggal</th><th className="p-3">Jenis</th><th className="p-3">Deskripsi</th><th className="p-3 text-right">Jumlah</th><th /></tr></thead>
              <tbody>{data.tx.map((t) => (
                <tr key={t.jenis + t.id} className="border-b border-border"><td className="p-3">{formatTanggal(t.tanggal)}</td>
                  <td className={`p-3 ${t.jenis === 'pemasukan' ? 'text-success' : 'text-muted-foreground'}`}>{t.jenis}</td><td className="p-3">{t.deskripsi}</td>
                  <td className="p-3 text-right font-mono">{formatRupiah(t.jumlah)}</td>
                  <td className="p-3 text-right">{t.jenis === 'pengeluaran' && !t.refund && !t.terkunci && <button aria-label="Hapus pengeluaran" className="rounded p-1.5 hover:text-destructive" onClick={async () => { await dashboardService.removeExpense(t.id); reload() }}><Trash2 className="h-4 w-4" /></button>}</td></tr>))}</tbody></table></div>
          )}
        </>)}
      </AsyncState>
    </div>
  )
}
