import type { ReactNode } from 'react'

/** Judul halaman panel admin/owner: label kecil bertanda kotak merah, judul poster besar, subjudul, slot kanan. */
export default function PageTitle({ eyebrow, title, sub, right }: { eyebrow: string; title: ReactNode; sub?: string; right?: ReactNode }) {
  return (
    <header className="flex flex-wrap items-end justify-between gap-4">
      <div className="min-w-0">
        <p className="eyebrow">{eyebrow}</p>
        <h1 className="mt-3">{title}</h1>
        {sub && <p className="mt-2 text-[15px] text-muted-foreground">{sub}</p>}
      </div>
      {right && <div className="flex flex-wrap items-center gap-3">{right}</div>}
    </header>
  )
}

/** Judul kartu/tabel: teks tebal + jumlah dalam pill kecil. */
export function CardTitle({ children, count, right }: { children: ReactNode; count?: number; right?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4">
      <h2 className="flex items-center gap-3">{children}{count !== undefined && <span className="count-badge">{count}</span>}</h2>
      {right && <div className="flex flex-wrap items-center gap-3">{right}</div>}
    </div>
  )
}
