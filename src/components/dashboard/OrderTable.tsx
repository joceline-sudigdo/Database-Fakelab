'use client'
import Link from 'next/link'
import { ArrowRight } from 'lucide-react'
import StatusBadge from '@/components/common/StatusBadge'
import { formatRupiah, formatTanggal } from '@/utils/format'
import type { Order } from '@/types'

export default function OrderTable({ orders, base, admin, footer, bare }: { orders: Order[]; base: string; admin?: boolean; footer?: string; bare?: boolean }) {
  return (
    <div className={bare ? '' : 'panel'}>
      {/* Layar kecil: kartu per pesanan, tanpa geser horizontal */}
      <ul className="divide-y divide-border border-y border-border md:hidden">
        {orders.map((o) => (
          <li key={o.kode}>
            <Link href={`${base}/${o.kode}`} className="flex items-start justify-between gap-3 px-4 py-4 hover:bg-muted/50">
              <span className="min-w-0 space-y-1">
                <span className="block font-code font-bold">{o.kode}</span>
                <span className="block text-xs text-muted-foreground">{formatTanggal(o.tanggal)}{admin && <> · {o.customerNama}</>}{admin && <> · {o.mode === 'mau_nawar' ? 'Nego' : 'Langsung'}</>}</span>
                <span className="block text-sm font-semibold">{o.hargaFinal !== null ? formatRupiah(o.hargaFinal) : <>{formatRupiah(o.estimasiTotal)} <span className="font-normal text-muted-foreground">(est.)</span></>}</span>
              </span>
              <span className="flex shrink-0 flex-col items-end gap-2"><StatusBadge s={o.status} /><ArrowRight className="h-4 w-4 text-muted-foreground" aria-label="Detail" /></span>
            </Link>
          </li>
        ))}
      </ul>
      <div className="hidden overflow-x-auto md:block">
      <table className="w-full min-w-[56rem] text-left text-sm">
        <thead className="label-tech border-y border-border"><tr>
          <th className="px-5 py-3">Kode</th><th className="px-5 py-3">Tanggal</th>{admin && <th className="px-5 py-3">Pelanggan</th>}
          <th className="px-5 py-3">Total</th>{admin && <th className="px-5 py-3">Opsi</th>}<th className="px-5 py-3">Status</th><th className="px-5 py-3 text-right">Aksi</th>
        </tr></thead>
        <tbody>
          {orders.map((o) => (
            <tr key={o.kode} className="border-b border-border">
              <td className="whitespace-nowrap px-5 py-4 font-code font-bold">{o.kode}</td><td className="whitespace-nowrap px-5 py-4 text-muted-foreground">{formatTanggal(o.tanggal)}</td>
              {admin && <td className="whitespace-nowrap px-5 py-4 font-medium">{o.customerNama}</td>}
              <td className="whitespace-nowrap px-5 py-4 font-semibold">{o.hargaFinal !== null ? formatRupiah(o.hargaFinal) : <>{formatRupiah(o.estimasiTotal)} <span className="font-normal text-muted-foreground">(est.)</span></>}</td>
              {admin && <td className="px-5 py-4 text-muted-foreground">{o.mode === 'mau_nawar' ? 'Nego' : 'Langsung'}</td>}
              <td className="px-5 py-4"><StatusBadge s={o.status} /></td>
              <td className="px-5 py-4 text-right"><Link className="btn btn-outline h-8 px-3 text-[11px] normal-case tracking-normal" href={`${base}/${o.kode}`}>Detail <ArrowRight className="h-3.5 w-3.5" /></Link></td>
            </tr>
          ))}
        </tbody>
      </table>
      </div>
      {footer !== undefined && (
        <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 px-4 py-3 text-sm text-muted-foreground md:px-5">
          <span>{footer}</span><span className="font-code text-[11px] uppercase tracking-[0.14em]">Terbaru ke terlama</span>
        </div>
      )}
    </div>
  )
}
