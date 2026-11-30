'use client'
import Link from 'next/link'
import StatusBadge from '@/components/common/StatusBadge'
import { formatRupiah, formatTanggal } from '@/utils/format'
import type { Order } from '@/types'

export default function OrderTable({ orders, base, admin }: { orders: Order[]; base: string; admin?: boolean }) {
  return (
    <div className="panel overflow-x-auto">
      <table className="w-full min-w-[40rem] text-left text-sm">
        <thead className="label-tech border-b border-border"><tr>
          <th className="p-3">Kode</th><th className="p-3">Tanggal</th>{admin && <th className="p-3">Pelanggan</th>}
          <th className="p-3">Total</th>{admin && <th className="p-3">Opsi</th>}<th className="p-3">Status</th><th className="p-3" />
        </tr></thead>
        <tbody>
          {orders.map((o) => (
            <tr key={o.kode} className="border-b border-border">
              <td className="p-3 font-mono">{o.kode}</td><td className="p-3">{formatTanggal(o.tanggal)}</td>
              {admin && <td className="p-3">{o.customerNama}</td>}
              <td className="p-3">{o.hargaFinal !== null ? formatRupiah(o.hargaFinal) : <span className="text-muted-foreground">{formatRupiah(o.estimasiTotal)} (est.)</span>}</td>
              {admin && <td className="p-3">{o.mode === 'mau_nawar' ? 'Nego' : 'Langsung'}</td>}
              <td className="p-3"><StatusBadge s={o.status} /></td>
              <td className="p-3 text-right"><Link className="btn btn-outline px-3 py-1" href={`${base}/${o.kode}`}>Detail</Link></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
