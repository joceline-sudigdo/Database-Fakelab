'use client'
import { areaName } from '@/components/customizer/WizardSteps'
import { categoryLabel } from '@/utils/labels'
import { formatRupiah } from '@/utils/format'
import type { Lookups } from '@/hooks/useLookups'
import type { CartItem } from '@/types'

export default function ItemSummary({ item, lk }: { item: CartItem; lk: Lookups }) {
  const c = item.config
  const p = lk.products.find((x) => x.id === c.productId)
  const sizes = Object.entries(c.sizes).filter(([, n]) => n > 0)
  const rows: [string, string][] = [
    ['Bahan', lk.fabrics.find((f) => f.id === c.fabricId)?.nama ?? c.fabricId],
    ['Teknik', lk.techniques.find((t) => t.id === c.techniqueId)?.nama ?? c.techniqueId],
    ['Cetak', `${c.printSize} · ${areaName(c.printArea, p?.kategori)}`],
    ['Artwork', c.artwork?.fileName ?? 'Belum ada'],
    ['Ukuran', sizes.map(([k, n]) => (k === 'ALL' ? `${n} pcs` : `${k}: ${n}`)).join(', ') || '-'],
    ['Jumlah', `${item.estimate.quantity} pcs × ${formatRupiah(item.estimate.unitPrice)}`],
  ]
  return (
    <div>
      <div className="flex items-center gap-3">
        <span className="h-6 w-6 rounded border border-border" style={{ background: c.fabricColor }} aria-label={`Warna ${c.fabricColor}`} />
        <h3 className="font-bold">{p?.nama ?? c.productId} <span className="label-tech">{p && categoryLabel[p.kategori]}</span></h3>
      </div>
      <dl className="mt-2 grid grid-cols-[5rem_1fr] gap-x-3 gap-y-1 text-sm">
        {rows.map(([a, b]) => [<dt key={a} className="label-tech">{a}</dt>, <dd key={a + 'v'}>{b}</dd>])}
      </dl>
      <p className="mt-2 text-sm">Estimasi item: <b>{formatRupiah(item.estimate.estimatedTotal)}</b></p>
    </div>
  )
}
