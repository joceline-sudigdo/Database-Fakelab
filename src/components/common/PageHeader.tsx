'use client'
/** Header halaman gaya workshop: tag merah, judul condensed besar, kata terakhir merah. */
export default function PageHeader({ judul, deskripsi, tag = 'FAKELAB Studio', children }: {
  judul: string; deskripsi?: string; tag?: string; children?: React.ReactNode
}) {
  const words = judul.split(' ')
  const last = words.length > 1 ? words.pop() : undefined
  return (
    <header className="border-b-2 border-border bg-grid">
      <div className="mx-auto flex max-w-7xl flex-col gap-6 px-4 py-10 sm:px-5 md:flex-row md:items-end md:justify-between md:py-14">
        <div>
          <p className="flex flex-wrap items-center gap-3"><span className="tag">{tag}</span><span className="label-tech">// {judul}</span></p>
          <h1 className="mt-4 text-5xl md:text-7xl">{words.join(' ')}{last && <> <span className="accent-word">{last}</span></>}</h1>
          {deskripsi && <p className="mt-4 max-w-2xl font-mono text-xs uppercase leading-relaxed tracking-wider text-muted-foreground">{deskripsi}</p>}
        </div>
        {children}
      </div>
    </header>
  )
}
