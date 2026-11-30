'use client'
export default function PageHeader({ judul, deskripsi }: { judul: string; deskripsi?: string }) {
  return (
    <header className="border-b border-border bg-muted/40">
      <div className="mx-auto max-w-7xl px-5 py-12">
        <h1 className="text-4xl font-bold md:text-5xl">{judul}</h1>
        {deskripsi && <p className="mt-3 max-w-2xl text-muted-foreground">{deskripsi}</p>}
      </div>
    </header>
  )
}
