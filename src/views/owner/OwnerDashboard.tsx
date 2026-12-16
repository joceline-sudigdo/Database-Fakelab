'use client'
import AsyncState from '@/components/common/AsyncState'
import BarChart from '@/components/common/BarChart'
import StatCard from '@/components/dashboard/StatCard'
import { useAsync } from '@/hooks/useAsync'
import { dashboardService } from '@/services/dashboard.service'
import { formatBulan, formatRupiah } from '@/utils/format'
import Link from 'next/link'

/** Ringkasan keuangan, ditampilkan di dashboard panel admin untuk role owner. */
export default function OwnerSummary() {
  const { data, loading, error, reload } = useAsync(() => dashboardService.finance(undefined, undefined, 'bulan'), [])
  return (
    <div className="space-y-6">
      <AsyncState loading={loading} error={error} onRetry={reload} empty={!data}>
        {data && (<>
          <div className="grid gap-3 sm:grid-cols-3">
            <StatCard highlight label="Kas masuk terverifikasi" value={formatRupiah(data.income)} />
            <StatCard label="Pengeluaran" value={formatRupiah(data.expense)} />
            <StatCard label="Laba" value={formatRupiah(data.profit)} tone={data.profit < 0 ? 'text-destructive' : 'text-success'} />
          </div>
          <div className="panel p-5"><div className="mb-3 flex items-center justify-between gap-3"><h2>Pemasukan vs pengeluaran per bulan</h2><Link href="/admin/keuangan" className="font-code text-[11px] font-bold uppercase tracking-[0.16em] text-primary hover:underline">Buka keuangan →</Link></div>
            <BarChart aLabel="Pemasukan" bLabel="Pengeluaran" rows={data.series.map((s) => ({ label: formatBulan(s.key), a: s.in, b: s.out }))} /></div>
        </>)}
      </AsyncState>
    </div>
  )
}
