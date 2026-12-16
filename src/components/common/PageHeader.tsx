'use client'
import Link from 'next/link'

/** Header halaman: breadcrumb kecil, judul kapital condensed besar, kata terakhir gotik merah. */
export default function PageHeader({ judul, deskripsi, tag, children }: {
  judul: string; deskripsi?: string; tag?: string; children?: React.ReactNode
}) {
  const words = judul.split(' ')
  const last = words.length > 1 ? words.pop() : undefined
  return (
    <header className="border-b border-border">
      <div className="mx-auto flex max-w-[1600px] flex-col gap-6 px-4 pb-8 pt-6 sm:px-6 md:flex-row md:items-end md:justify-between md:pb-10">
        <div>
          <nav className="label-tech" aria-label="Breadcrumb"><Link href="/" className="hover:text-foreground">Beranda</Link> <span className="mx-1">/</span> <span className="text-foreground">{judul}</span></nav>
          {tag && <p className="tag mt-5">{tag}</p>}
          <h1 className="mt-4 text-5xl sm:text-6xl md:text-7xl">{words.join(' ')}{last && <> <span className="accent-word">{last}</span></>}</h1>
          {deskripsi && <p className="mt-4 max-w-2xl text-sm text-muted-foreground">{deskripsi.replace(/^\/\/\s*/, '')}</p>}
        </div>
        {children}
      </div>
    </header>
  )
}
