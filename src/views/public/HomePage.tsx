'use client'
import Link from 'next/link'
import AsyncState from '@/components/common/AsyncState'
import GarmentArt from '@/components/common/GarmentArt'
import ProductPhoto from '@/components/common/ProductPhoto'
import ContactSection from '@/components/common/ContactSection'
import ProductCard from '@/components/catalog/ProductCard'
import PortfolioCard from '@/components/catalog/PortfolioCard'
import { useAsync } from '@/hooks/useAsync'
import { catalogService, portfolioService } from '@/services/catalog.service'
import { categories, categoryLabel } from '@/utils/labels'

const steps = [
  { no: '01', t: 'Pilih & desain', d: 'Pilih produk, unggah logo atau artwork, atur posisi dan ukuran cetak di studio.' },
  { no: '02', t: 'Cek 3D & harga', d: 'Lihat mockup 3D realtime. Estimasi harga, diskon grosir, dan add-on ukuran langsung dihitung.' },
  { no: '03', t: 'Checkout / nego', d: '"Langsung Bayar" lalu unggah bukti transfer, atau "Mau Nawar" agar admin menetapkan harga final.' },
]

/** Judul bagian + tautan "lihat semua" ala toko streetwear. */
function Head({ judul, href, label = 'Lihat semua' }: { judul: React.ReactNode; href?: string; label?: string }) {
  return (
    <div className="mb-6 flex items-end justify-between gap-4">
      <h2 className="text-4xl md:text-5xl">{judul}</h2>
      {href && <Link href={href} className="shrink-0 text-xs font-bold uppercase tracking-[0.14em] underline underline-offset-4 hover:text-primary">{label}</Link>}
    </div>
  )
}

export default function HomePage() {
  const prod = useAsync(() => catalogService.list(), [])
  const port = useAsync(() => portfolioService.list(), [])
  const wrap = 'mx-auto max-w-[1600px] px-4 sm:px-6'

  return (
    <>
      {/* HERO: dua panel penuh */}
      <section className="grid lg:grid-cols-2">
        <div className="relative flex min-h-[78vh] flex-col justify-end overflow-hidden bg-muted p-6 sm:p-10">
          <GarmentArt kategori="tshirt" warna="#0a0a0a" className="absolute left-1/2 top-[5%] h-[46%] w-[46%] -translate-x-1/2" />
          <div className="relative">
            <p className="text-xs font-bold uppercase tracking-[0.18em] text-primary">Fakelab Studio</p>
            <h1 className="mt-2 text-6xl sm:text-7xl xl:text-8xl">Desain<br />sendiri.</h1>
            <p className="mt-4 max-w-md text-sm text-muted-foreground">Kaos, polo, kemeja, hoodie, jaket, celana, topi, totebag, sampai tumbler. Mulai 12 pcs.</p>
            <div className="mt-6 flex flex-wrap gap-3">
              <Link href="/customizer" className="btn btn-cream">Mulai desain</Link>
              <Link href="/katalog" className="btn btn-outline bg-background">Shop all</Link>
            </div>
          </div>
        </div>
        <div className="relative flex min-h-[78vh] flex-col justify-end overflow-hidden bg-primary p-6 text-primary-foreground sm:p-10">
          <GarmentArt kategori="hoodie" warna="#ffffff" className="absolute left-1/2 top-[5%] h-[46%] w-[46%] -translate-x-1/2" />
          <span className="stamp absolute right-6 top-6 rotate-3 border-foreground bg-background text-foreground">Live preview 3D</span>
          <div className="relative">
            <h2 className="text-6xl sm:text-7xl xl:text-8xl">Lihat 3D-nya.<br />Tahu harganya.</h2>
            <div className="mt-6 flex flex-wrap gap-3">
              <Link href="/customizer" className="btn border-background bg-background text-foreground hover:border-foreground hover:bg-foreground hover:text-background">Buka studio 3D</Link>
              <Link href="/pricelist" className="btn border-background text-background hover:bg-background hover:text-foreground">Simulasi harga</Link>
            </div>
          </div>
        </div>
      </section>

      {/* Pita merah berjalan */}
      <div className="overflow-hidden border-y-2 border-foreground bg-background py-3" aria-hidden>
        <div className="marquee flex w-max gap-10 whitespace-nowrap font-display text-2xl font-extrabold uppercase [font-stretch:78%]">
          {[0, 1].map((k) => <span key={k} className="flex gap-10">{categories.map((c) => <span key={c}>{categoryLabel[c]} <span className="text-primary">✦</span></span>)}</span>)}
        </div>
      </div>

      {/* Kategori */}
      <section className={`${wrap} py-14`}>
        <Head judul={<>Shop by <span className="accent-word">kategori</span></>} href="/katalog" />
        <ul className="no-scrollbar -mx-4 flex snap-x gap-3 overflow-x-auto px-4 sm:mx-0 sm:grid sm:grid-cols-3 sm:px-0 md:grid-cols-5 lg:grid-cols-9">
          {categories.map((c) => (
            <li key={c} className="w-36 shrink-0 snap-start sm:w-auto">
              <Link href={`/katalog?kategori=${c}`} className="group block">
                <div className="relative aspect-square overflow-hidden bg-muted ring-primary ring-offset-2 transition group-hover:ring-2">
                  <ProductPhoto kategori={c} alt={categoryLabel[c]} className="transition-transform duration-500 group-hover:scale-105" />
                </div>
                <p className="mt-2 text-xs font-bold uppercase tracking-[0.14em] group-hover:text-primary">{categoryLabel[c]}</p>
              </Link>
            </li>
          ))}
        </ul>
      </section>

      {/* Produk */}
      <section className={`${wrap} pb-14`}>
        <Head judul="New in" href="/katalog" />
        <AsyncState loading={prod.loading} error={prod.error} onRetry={prod.reload} empty={!prod.data?.length}>
          <div className="grid grid-cols-2 gap-x-3 gap-y-8 md:grid-cols-4">{prod.data?.slice(0, 8).map((p, i) => <ProductCard key={p.id} p={p} badge={i === 0 ? 'Bestseller' : i === 3 ? 'Baru' : undefined} />)}</div>
        </AsyncState>
      </section>

      {/* Banner statement */}
      <section className="bg-foreground text-background">
        <div className={`${wrap} grid gap-8 py-16 lg:grid-cols-[1.3fr_1fr] lg:items-end`}>
          <div>
            <p className="label-tech text-background/60">Gratis konsultasi desain</p>
            <h2 className="mt-3 text-6xl md:text-8xl">Punya logo?<br /><span className="accent-word">Gas desain.</span></h2>
          </div>
          <div className="space-y-5">
            <p className="text-background/70">Unggah logomu, atur posisi & ukuran cetak, lihat hasilnya di model 3D, dan dapatkan estimasi harga detik itu juga. Tanpa nunggu admin.</p>
            <Link href="/customizer" className="btn btn-primary hover:border-background hover:bg-background hover:text-foreground">Buka studio 3D →</Link>
          </div>
        </div>
      </section>

      {/* Cara kerja */}
      <section className={`${wrap} py-16`}>
        <Head judul={<>Cara <span className="accent-word">kerja</span></>} />
        <ol className="grid border-t border-foreground md:grid-cols-3">
          {steps.map(({ no, t, d }) => (
            <li key={no} className="border-b border-border py-6 md:border-b-0 md:border-r md:px-6 md:first:pl-0 md:last:border-r-0">
              <p className="font-display text-7xl font-extrabold text-primary [font-stretch:78%]">{no}</p>
              <h3 className="mt-3 text-3xl">{t}</h3>
              <p className="mt-2 text-sm text-muted-foreground">{d}</p>
            </li>
          ))}
        </ol>
      </section>

      {/* Harga transparan */}
      <section className={`${wrap} pb-16`}>
        <div className="grid gap-8 border-2 border-foreground p-6 md:p-10 lg:grid-cols-2 lg:items-center">
          <div>
            <h2 className="text-4xl md:text-5xl">Rinciannya kelihatan, <span className="accent-word">bukan cuma total.</span></h2>
            <p className="mt-4 text-muted-foreground">Harga dasar, biaya teknik & ukuran cetak, add-on ukuran besar, dan diskon grosir dihitung terbuka. Harga final tetap dikonfirmasi admin sebelum produksi.</p>
            <Link href="/pricelist" className="btn btn-cream mt-6">Lihat pricelist</Link>
          </div>
          <ol className="divide-y divide-border border-y border-border text-sm">
            {['Harga dasar produk × faktor bahan', 'Biaya teknik sablon per ukuran cetak', 'Add-on ukuran (XXL ke atas)', 'Diskon grosir sesuai jumlah'].map((t, i) => (
              <li key={t} className="flex justify-between gap-4 py-3"><span><b className="mr-2 text-primary">{i + 1}.</b>{t}</span><span className="text-muted-foreground">Rp ··</span></li>
            ))}
            <li className="flex items-center justify-between py-3"><span className="text-xs font-bold uppercase tracking-[0.14em]">Estimasi total</span><span className="font-display text-3xl font-extrabold [font-stretch:78%]">Rp ···</span></li>
          </ol>
        </div>
      </section>

      {/* Lookbook */}
      <section className={`${wrap} pb-6`}>
        <Head judul={<>Look<span className="accent-word">book</span></>} href="/portofolio" />
        <AsyncState loading={port.loading} error={port.error} onRetry={port.reload} empty={!port.data?.length}>
          <div className="grid gap-x-3 gap-y-8 sm:grid-cols-2 lg:grid-cols-3">{port.data?.slice(0, 3).map((i) => <PortfolioCard key={i.id} item={i} />)}</div>
        </AsyncState>
      </section>
      <ContactSection />
    </>
  )
}
