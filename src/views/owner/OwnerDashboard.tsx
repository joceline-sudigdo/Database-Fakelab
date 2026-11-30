'use client'
import AsyncState from '@/components/common/AsyncState'
import BarChart from '@/components/common/BarChart'
import StatCard from '@/components/dashboard/StatCard'
import { useAsync } from '@/hooks/useAsync'
import { dashboardService } from '@/services/dashboard.service'
import { formatBulan, formatRupiah } from '@/utils/format'

/** Ringkasan keuangan, ditampilkan di dashboard panel admin untuk role owner. */
export default function OwnerSummary() {
  const { data, loading, error, reload } = useAsync(() => dashboardService.finance(undefined, undefined, 'bulan'), [])
  return (
    <div className="space-y-6">
      <AsyncState loading={loading} error={error} onRetry={reload} empty={!data}>
        {data && (<>
          <div className="grid gap-3 sm:grid-cols-3">
            <StatCard label="Total pemasukan" value={formatRupiah(data.income)} />
            <StatCard label="Total pengeluaran" value={formatRupiah(data.expense)} />
            <StatCard label="Laba" value={formatRupiah(data.profit)} tone={data.profit < 0 ? 'text-destructive' : 'text-success'} />
          </div>
          <div className="panel p-5"><h2 className="mb-3 text-lg font-bold">Pemasukan vs pengeluaran per bulan</h2>
            <BarChart aLabel="Pemasukan" bLabel="Pengeluaran" rows={data.series.map((s) => ({ label: formatBulan(s.key), a: s.in, b: s.out }))} /></div>
        </>)}
      </AsyncState>
    </div>
  )
}
