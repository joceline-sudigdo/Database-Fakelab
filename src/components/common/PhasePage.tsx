'use client'
import { Hammer } from 'lucide-react'

export default function PhasePage({ judul, fase }: { judul: string; fase: number }) {
  return (
    <section className="mx-auto flex max-w-3xl flex-col items-start gap-4 px-5 py-24">
      <Hammer className="h-8 w-8 text-warning" aria-hidden />
      <h1 className="text-3xl font-bold">{judul}</h1>
      <p className="max-w-prose text-muted-foreground">
        Halaman ini belum dibangun. Dijadwalkan pada Phase {fase}. Rute dan navigasinya sudah aktif.
      </p>
    </section>
  )
}
