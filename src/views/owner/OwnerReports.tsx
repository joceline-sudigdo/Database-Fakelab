'use client'
import { useState } from 'react'
import { Download } from 'lucide-react'
import AsyncState from '@/components/common/AsyncState'
import DateRange, { allTime, type Range } from '@/components/dashboard/DateRange'
import StatCard from '@/components/dashboard/StatCard'
import { useAsync } from '@/hooks/useAsync'
import { dashboardService } from '@/services/dashboard.service'
import { formatBulan, formatRupiah } from '@/utils/format'
import { categoryLabel } from '@/utils/labels'
import type { ProductCategory } from '@/types'
import PageTitle from '@/components/dashboard/PageTitle'

interface R { key: string; qty: number; total: number; orders?: number }
const Table = ({ title, rows, fmt }: { title: string; rows: R[]; fmt?: (k: string) => string }) => (
  <section className="panel overflow-x-auto p-5"><h2 className="mb-3 text-lg font-bold">{title}</h2>
    {rows.length === 0 ? <p className="text-sm text-muted-foreground">Tidak ada data.</p> : (
      <table className="w-full min-w-[22rem] text-left text-sm"><thead className="label-tech"><tr><th className="py-2">Nama</th><th>Qty</th><th className="text-right">Penjualan</th></tr></thead>
        <tbody>{rows.map((r) => <tr key={r.key} className="border-t border-border"><td className="py-2">{fmt ? fmt(r.key) : r.key}</td><td className="font-mono">{r.qty}</td><td className="text-right font-mono">{formatRupiah(r.total)}</td></tr>)}</tbody></table>)}
  </section>
)

function useSales(r: Range) {
  const bad = !!r.from && !!r.to && r.from > r.to
  return useAsync(() => (bad ? Promise.reject(new Error('Rentang tanggal tidak valid.')) : dashboardService.sales(r.from || undefined, r.to || undefined)), [r.from, r.to])
}

export function OwnerReports() {
  const [r, setR] = useState<Range>(allTime)
  const { data, loading, error, reload } = useSales(r)
  return (
    <div className="space-y-6">
      <PageTitle eyebrow="Khusus owner" title="Laporan Penjualan" sub="Penjualan per produk, kategori, dan bulan dari pesanan terverifikasi." />
      <DateRange value={r} onChange={setR} />
      <AsyncState loading={loading} error={error} onRetry={reload} empty={!data || data.totalOrders === 0} emptyText="Belum ada penjualan terverifikasi pada rentang ini.">
        {data && (<div className="space-y-4">
          <StatCard highlight label="Pesanan terverifikasi" value={data.totalOrders} />
          <Table title="Per periode" rows={data.byMonth} fmt={formatBulan} />
          <Table title="Per produk" rows={data.byProduct} />
          <Table title="Per kategori" rows={data.byCategory} fmt={(k) => categoryLabel[k as ProductCategory] ?? k} />
        </div>)}
      </AsyncState>
    </div>
  )
}

export function OwnerRecap() {
  const [r, setR] = useState<Range>(allTime)
  const { data, loading, error, reload } = useSales(r)
  const exportCsv = () => {
    if (!data) return
    const csv = ['Bulan,Pesanan,Qty,Penjualan', ...data.byMonth.map((m) => `${m.key},${m.orders},${m.qty},${Math.round(m.total)}`)].join('\n')
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' })); a.download = 'rekap-penjualan.csv'; a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 1000)
  }
  const sum = (k: 'orders' | 'qty' | 'total') => (data?.byMonth ?? []).reduce((s, m) => s + m[k], 0)
  return (
    <div className="space-y-6">
      <PageTitle eyebrow="Khusus owner" title="Rekap Penjualan" sub="Jumlah pesanan, kuantitas, dan nilai penjualan per bulan." />
      <DateRange value={r} onChange={setR} />
      <AsyncState loading={loading} error={error} onRetry={reload} empty={!data?.byMonth.length} emptyText="Belum ada penjualan terverifikasi pada rentang ini.">
        {data && (<>
          <div className="panel overflow-x-auto"><table className="w-full min-w-[28rem] text-left text-sm">
            <thead className="label-tech border-b border-border"><tr><th className="p-3">Bulan</th><th className="p-3">Pesanan</th><th className="p-3">Qty</th><th className="p-3 text-right">Penjualan</th></tr></thead>
            <tbody>{data.byMonth.map((m) => <tr key={m.key} className="border-b border-border"><td className="p-3">{formatBulan(m.key)}</td><td className="p-3 font-mono">{m.orders}</td><td className="p-3 font-mono">{m.qty}</td><td className="p-3 text-right font-mono">{formatRupiah(m.total)}</td></tr>)}
              <tr className="font-bold"><td className="p-3">Total</td><td className="p-3 font-mono">{sum('orders')}</td><td className="p-3 font-mono">{sum('qty')}</td><td className="p-3 text-right font-mono">{formatRupiah(sum('total'))}</td></tr></tbody></table></div>
          <button className="btn btn-outline" onClick={exportCsv}><Download className="h-4 w-4" /> Unduh CSV</button>
        </>)}
      </AsyncState>
    </div>
  )
}
