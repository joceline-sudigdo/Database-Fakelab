'use client'
import { useMemo, useState } from 'react'
import type { Material } from '@/services/stock.api'
import { inputCls } from '@/utils/labels'

const num = (n: number) => n.toLocaleString('id-ID', { maximumFractionDigits: 3 })

/** Pilih bahan dengan kotak cari (ada ±1.000 bahan, terlalu banyak untuk satu dropdown). */
export function MaterialPicker({ materials, value, onChange, allowPaket = false }: { materials: Material[]; value: number | ''; onChange: (id: number | '') => void; allowPaket?: boolean }) {
  const [q, setQ] = useState('')
  const hits = useMemo(() => {
    const words = q.toLowerCase().split(/\s+/).filter(Boolean)
    return materials.filter((m) => (allowPaket || m.kelompok !== 'paket') && words.every((w) => `${m.kode} ${m.nama}`.toLowerCase().includes(w))).slice(0, 50)
  }, [materials, q, allowPaket])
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
