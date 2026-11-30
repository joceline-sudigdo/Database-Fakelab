'use client'
import { formatTanggalJam } from '@/utils/format'
import { statusLabel } from '@/utils/labels'
import type { StatusEntry } from '@/types'

export default function OrderTimeline({ riwayat }: { riwayat: StatusEntry[] }) {
  return (
    <ol className="space-y-4 border-l border-border pl-5">
      {riwayat.map((r, i) => (
        <li key={i} className="relative">
          <span className={`absolute -left-[1.6rem] top-1 h-2.5 w-2.5 rounded-full ${i === riwayat.length - 1 ? 'bg-primary' : 'bg-muted-foreground'}`} />
          <p className="text-sm font-bold">{statusLabel[r.status]}</p>
          <p className="font-mono text-xs text-muted-foreground">{formatTanggalJam(r.waktu)}</p>
          {r.catatan && <p className="text-sm text-muted-foreground">{r.catatan}</p>}
        </li>
      ))}
    </ol>
  )
}
