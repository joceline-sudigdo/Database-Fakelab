'use client'
import { useMemo, useState } from 'react'
import AsyncState from '@/components/common/AsyncState'
import OrderTable from '@/components/dashboard/OrderTable'
import { useAsync } from '@/hooks/useAsync'
import { orderService } from '@/services/order.service'
import { inputCls, statusLabel, statusList } from '@/utils/labels'

export default function AdminOrdersPage({ history }: { history?: boolean }) {
  const { data, loading, error, reload } = useAsync(() => orderService.list(), [])
  const [q, setQ] = useState('')
  const [st, setSt] = useState('')
  const rows = useMemo(() => (data ?? []).filter((o) =>
    (history ? ['selesai', 'dibatalkan'].includes(o.status) : !['selesai', 'dibatalkan'].includes(o.status)) &&
    (!st || o.status === st) && (!q || (o.kode + o.customerNama).toLowerCase().includes(q.toLowerCase()))), [data, q, st, history])
  const opts = statusList.filter((s) => (history ? ['selesai', 'dibatalkan'].includes(s) : !['selesai', 'dibatalkan'].includes(s)))
  return (
    <div className="space-y-6">
      <h1 className="text-3xl font-bold">{history ? 'Riwayat Pesanan' : 'Pesanan Masuk'}</h1>
      <div className="flex flex-wrap gap-3">
        <input className={inputCls + ' max-w-xs'} placeholder="Cari kode atau pelanggan…" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Cari pesanan" />
        <select className={inputCls + ' max-w-xs'} value={st} onChange={(e) => setSt(e.target.value)} aria-label="Filter status">
          <option value="">Semua status</option>{opts.map((s) => <option key={s} value={s}>{statusLabel[s]}</option>)}
        </select>
      </div>
      <AsyncState loading={loading} error={error} onRetry={reload} empty={!rows.length} emptyText="Tidak ada pesanan yang cocok.">
        <OrderTable orders={rows} base="/admin/orders" admin />
      </AsyncState>
    </div>
  )
}
