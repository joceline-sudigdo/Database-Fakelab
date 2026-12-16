'use client'
import { useMemo, useState } from 'react'
import { Check, Clock, Flag, Inbox, Search, Truck, X } from 'lucide-react'
import AsyncState from '@/components/common/AsyncState'
import OrderTable from '@/components/dashboard/OrderTable'
import PageTitle, { CardTitle } from '@/components/dashboard/PageTitle'
import StatCard from '@/components/dashboard/StatCard'
import { useAsync } from '@/hooks/useAsync'
import { orderService } from '@/services/order.service'
import { inputCls, statusLabel, statusList } from '@/utils/labels'
import type { OrderStatus } from '@/types'

const CLOSED: OrderStatus[] = ['selesai', 'dibatalkan']

export default function AdminOrdersPage({ history }: { history?: boolean }) {
  const { data, loading, error, reload } = useAsync(() => orderService.list(), [])
  const [q, setQ] = useState('')
  const [st, setSt] = useState('')
  const scope = useMemo(() => (data ?? []).filter((o) => (history ? CLOSED.includes(o.status) : !CLOSED.includes(o.status))), [data, history])
  const rows = useMemo(() => scope.filter((o) =>
    (!st || o.status === st) && (!q || (o.kode + o.customerNama).toLowerCase().includes(q.toLowerCase()))), [scope, q, st])
  const opts = statusList.filter((s) => (history ? CLOSED.includes(s) : !CLOSED.includes(s)))
  const n = (...s: OrderStatus[]) => scope.filter((o) => s.includes(o.status)).length

  return (
    <div className="space-y-6">
      <PageTitle eyebrow="Operasional toko" title={history ? 'Riwayat Pesanan' : 'Pesanan Masuk'}
        sub={history ? 'Lihat kembali pesanan yang sudah selesai atau dibatalkan.' : 'Pantau dan kelola pesanan pelanggan dalam satu tempat.'} />
      {data && (history ? (
        <div className="grid grid-cols-3 gap-4">
          <StatCard highlight label="Semua pesanan" value={scope.length} icon={Inbox} />
          <StatCard label="Selesai" value={n('selesai')} icon={Check} iconTone="green" />
          <StatCard label="Dibatalkan" value={n('dibatalkan')} icon={X} iconTone="gray" />
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          <StatCard highlight label="Semua pesanan" value={scope.length} icon={Inbox} />
          <StatCard label="Perlu klarifikasi" value={n('perlu_klarifikasi')} icon={Flag} iconTone="red" />
          <StatCard label="Menunggu" value={n('pending', 'menunggu_pembayaran', 'menunggu_verifikasi')} icon={Clock} iconTone="amber" />
          <StatCard label="Dikirim / siap diambil" value={n('dikirim')} icon={Truck} iconTone="green" />
        </div>
      ))}
      <section className="panel">
        <CardTitle count={rows.length} right={<>
          <label className="relative w-full sm:w-72">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
            <input className={inputCls + ' pl-9'} placeholder="Cari kode atau pelanggan…" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Cari pesanan" />
          </label>
          <select className={inputCls + ' w-full sm:w-56'} value={st} onChange={(e) => setSt(e.target.value)} aria-label="Filter status">
            <option value="">Semua status</option>{opts.map((s) => <option key={s} value={s}>{statusLabel[s]}</option>)}
          </select>
        </>}>{history ? 'Daftar riwayat' : 'Daftar pesanan'}</CardTitle>
        <AsyncState loading={loading} error={error} onRetry={reload} empty={!rows.length} emptyText="Tidak ada pesanan yang cocok.">
          <OrderTable bare orders={rows} base="/admin/orders" admin footer={`Menampilkan ${rows.length} dari ${scope.length} pesanan`} />
        </AsyncState>
      </section>
    </div>
  )
}
