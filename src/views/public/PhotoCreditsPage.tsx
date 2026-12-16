import { photoCredits } from '@/utils/photoCredits'

/** Atribusi foto contoh produk (wajib untuk lisensi CC BY / CC BY-SA). */
export default function PhotoCreditsPage() {
  return (
    <section className="mx-auto max-w-5xl px-5 py-10">
      <span className="label-tech">Atribusi</span>
      <h1 className="mt-1 text-4xl font-bold">Kredit foto</h1>
      <p className="mt-3 max-w-2xl text-sm text-muted-foreground">
        Foto contoh produk di situs ini berasal dari sumber berlisensi terbuka. Foto diperkecil dan dikompres tanpa mengubah isi.
        Foto berlisensi CC BY-SA tetap berlisensi sama.
      </p>
      <ul className="mt-8 grid grid-cols-1 gap-4 sm:grid-cols-2">
        {photoCredits.map((c) => (
          <li key={c.file} className="panel flex min-w-0 gap-4 p-3">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={c.file} alt={c.label} loading="lazy" className="h-24 w-24 shrink-0 bg-muted object-cover" />
            <div className="min-w-0 text-sm">
              <p className="font-bold">{c.label}</p>
              <p className="truncate text-muted-foreground" title={c.title}>{c.title}</p>
              <p className="text-muted-foreground">Oleh: {c.creator}</p>
              <p className="mt-1 flex flex-wrap gap-x-3 break-words">
                <a className="text-primary underline-offset-4 hover:underline" href={c.licenseUrl} target="_blank" rel="noreferrer">{c.license}</a>
                <a className="underline-offset-4 hover:underline" href={c.page} target="_blank" rel="noreferrer">{c.via}</a>
              </p>
            </div>
          </li>
        ))}
      </ul>
    </section>
  )
}
