'use client'
import Link from 'next/link'
import { ArrowRight, Calculator, MessageCircle, MousePointerClick, Upload } from 'lucide-react'
import AsyncState from '@/components/common/AsyncState'
import GarmentArt from '@/components/common/GarmentArt'
import ContactSection from '@/components/common/ContactSection'
import ProductCard from '@/components/catalog/ProductCard'
import PortfolioCard from '@/components/catalog/PortfolioCard'
import { useAsync } from '@/hooks/useAsync'
import { catalogService, portfolioService } from '@/services/catalog.service'
import { categories, categoryLabel } from '@/utils/labels'

const steps = [
  { no: '01', i: MousePointerClick, t: 'Pilih & desain', d: 'Pilih produk, unggah logo atau artwork (PNG, JPG, SVG), atur posisi dan ukuran cetak di studio.', foot: 'Waktu: ±5 menit' },
  { no: '02', i: Calculator, t: 'Cek 3D & harga', d: 'Lihat mockup 3D secara realtime. Estimasi harga, diskon grosir, dan add-on ukuran langsung dihitung.', foot: 'Harga: langsung keluar' },
  { no: '03', i: MessageCircle, t: 'Checkout atau nego', d: 'Pilih "Langsung Bayar" lalu unggah bukti transfer, atau "Mau Nawar" agar admin menetapkan harga final.', foot: 'Konfirmasi: via dashboard' },
]

function Section({ no, kicker, judul, children, aksi }: { no: string; kicker: string; judul: React.ReactNode; children: React.ReactNode; aksi?: React.ReactNode }) {
  return (
    <section className="mx-auto max-w-7xl px-4 py-14 sm:px-5">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="label-tech"><span className="text-primary">{no} //</span> {kicker}</p>
          <h2 className="mt-2 text-4xl md:text-5xl">{judul}</h2>
        </div>
        {aksi}
      </div>
      <div className="mt-8">{children}</div>
    </section>
  )
}

export default function HomePage() {
  const prod = useAsync(() => catalogService.list(), [])
  const port = useAsync(() => portfolioService.list(), [])

  return (
    <>
      {/* HERO */}
      <section className="border-b-2 border-border bg-grid">
        <div className="mx-auto grid max-w-7xl items-center gap-10 px-4 py-14 sm:px-5 lg:grid-cols-[1.15fr_1fr] lg:py-20">
          <div>
            <p className="flex flex-wrap items-center gap-3"><span className="tag">● Studio sablon 3D</span><span className="label-tech">// Gresik · Jawa Timur</span></p>
            <h1 className="mt-5 text-6xl sm:text-7xl lg:text-8xl">Desain sendiri.<br />Lihat <span className="accent-word">3D</span>-nya.<br />Tahu harganya.</h1>
            <p className="mt-6 max-w-xl text-muted-foreground">Kaos, polo, kemeja, hoodie, jaket, celana, topi, totebag, sampai tumbler. Rancang di studio 3D, lihat hasilnya langsung, estimasi harga keluar otomatis, lalu pesan.</p>
            <div className="mt-7 flex flex-wrap gap-2 font-mono text-[10px] font-bold uppercase tracking-widest">
              {['Mockup 3D', 'Estimasi otomatis', 'Bisa nego'].map((t) => <span key={t} className="tag-outline">[✓] {t}</span>)}
            </div>
            <div className="mt-8 flex flex-wrap gap-4">
              <Link href="/customizer" className="btn btn-primary h-12 px-6">Mulai desain sekarang <ArrowRight className="h-4 w-4" /></Link>
              <Link href="/katalog" className="btn btn-outline h-12 px-6">Lihat katalog</Link>
            </div>
            <dl className="mt-10 grid max-w-md grid-cols-3 gap-4 border-t border-border pt-6">
              {[['9', 'Kategori produk'], ['7', 'Teknik cetak'], ['12', 'Min. order (pcs)']].map(([v, l]) => (
                <div key={l}><dd className="font-display text-4xl text-primary">{v}</dd><dt className="label-tech mt-1">{l}</dt></div>
              ))}
            </dl>
          </div>

          {/* Kartu "plate" pratinjau */}
          <div className="panel relative mx-auto w-full max-w-md p-3">
            <div className="flex items-center justify-between border-b border-border pb-2">
              <span className="label-tech">Plate ID: FL-3D-001</span>
              <span className="stamp rotate-3 text-[9px]">Live preview 3D</span>
            </div>
            <div className="relative mt-3 aspect-square bg-background">
              {['left-0 top-0 border-l-2 border-t-2', 'right-0 top-0 border-r-2 border-t-2', 'left-0 bottom-0 border-b-2 border-l-2', 'right-0 bottom-0 border-b-2 border-r-2'].map((c) => (
                <span key={c} className={`absolute h-6 w-6 border-primary ${c}`} />
              ))}
              <GarmentArt kategori="tshirt" warna="#1d1f22" className="absolute inset-6 h-[calc(100%-3rem)] w-[calc(100%-3rem)]" />
              <span className="absolute left-1/2 top-[38%] -translate-x-1/2 -rotate-3 border-2 border-white bg-primary px-3 py-1 font-display text-2xl text-white shadow-hard">FAKELAB</span>
              <span className="absolute bottom-2 left-2 font-mono text-[9px] uppercase tracking-widest text-muted-foreground">Cam: perspective · A4 print area</span>
            </div>
            <div className="mt-3 flex items-center justify-between border-t border-border pt-3">
              <div><p className="label-tech">Estimasi realtime</p><p className="font-display text-2xl text-primary">Rp —/pcs</p></div>
              <Link href="/customizer" className="btn btn-outline h-9">Coba studio</Link>
            </div>
          </div>
        </div>
      </section>

      {/* Pita kategori */}
      <div className="overflow-hidden border-b-2 border-border bg-card py-3" aria-hidden>
        <div className="marquee flex w-max gap-10 whitespace-nowrap font-mono text-[11px] font-bold uppercase tracking-[0.2em] text-foreground/80">
          {[0, 1].map((k) => <span key={k} className="flex gap-10">{categories.map((c) => <span key={c}>{categoryLabel[c]} <span className="text-primary">✦</span></span>)}</span>)}
        </div>
      </div>

      <Section no="01" kicker="Pilih kategori" judul={<>Pilih <span className="accent-word">barangmu</span></>}
        aksi={<Link href="/katalog" className="btn btn-outline">Semua kategori <ArrowRight className="h-4 w-4" /></Link>}>
        <div className="grid grid-cols-3 gap-3 md:grid-cols-5 lg:grid-cols-9">
          {categories.map((c) => (
            <Link key={c} href={`/katalog?kategori=${c}`} className="panel group flex flex-col items-center gap-2 p-4 transition-colors hover:border-primary">
              <GarmentArt kategori={c} className="h-16 w-16" />
              <span className="text-center font-mono text-[10px] font-bold uppercase tracking-widest group-hover:text-primary">{categoryLabel[c]}</span>
            </Link>
          ))}
        </div>
      </Section>

      <Section no="02" kicker="Produk unggulan" judul="Siap dicetak"
        aksi={<Link href="/katalog" className="btn btn-outline">Katalog lengkap <ArrowRight className="h-4 w-4" /></Link>}>
        <AsyncState loading={prod.loading} error={prod.error} onRetry={prod.reload} empty={!prod.data?.length}>
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">{prod.data?.slice(0, 4).map((p, i) => <ProductCard key={p.id} p={p} badge={i === 0 ? 'Bestseller' : undefined} />)}</div>
        </AsyncState>
      </Section>

      <Section no="03" kicker="Tanpa nunggu admin" judul={<>Cara kerja <span className="accent-word">3 langkah</span></>}>
        <div className="grid gap-5 md:grid-cols-3">
          {steps.map(({ no, i: Icon, t, d, foot }) => (
            <div key={no} className="panel flex flex-col p-5">
              <div className="flex items-center justify-between"><span className="label-tech text-primary">Langkah {no}</span><Icon className="h-5 w-5 text-primary" /></div>
              <h3 className="mt-3 text-3xl">{t}</h3>
              <p className="mt-2 flex-1 text-sm text-muted-foreground">{d}</p>
              <p className="label-tech mt-5 border-t border-border pt-3">{foot}</p>
            </div>
          ))}
        </div>
      </Section>

      <section className="border-y-2 border-border bg-card">
        <div className="mx-auto grid max-w-7xl gap-8 px-4 py-14 sm:px-5 lg:grid-cols-2 lg:items-center">
          <div>
            <p className="label-tech"><span className="text-primary">04 //</span> Transparan</p>
            <h2 className="mt-2 text-4xl md:text-5xl">Lihat rinciannya, <span className="accent-word">bukan cuma total.</span></h2>
            <p className="mt-4 max-w-lg text-muted-foreground">Harga dasar per bahan, biaya teknik dan ukuran cetak, add-on ukuran besar, dan diskon grosir dihitung terbuka di studio. Harga final tetap dikonfirmasi admin sebelum produksi.</p>
            <Link href="/pricelist" className="btn btn-cream mt-6">Buka simulasi harga</Link>
          </div>
          <div className="panel-red p-5 font-mono text-xs">
            <p className="label-tech">Formula estimasi // per pcs</p>
            <ol className="mt-4 space-y-3">
              {['Harga dasar produk × faktor bahan', 'Biaya teknik sablon per ukuran cetak', 'Add-on ukuran (XXL ke atas)', 'Diskon grosir sesuai jumlah'].map((t, i) => (
                <li key={t} className="flex justify-between gap-4 border-b border-dashed border-border pb-2"><span>{i + 1}. {t}</span><span className="text-muted-foreground">Rp [..]</span></li>
              ))}
            </ol>
            <div className="mt-4 flex items-center justify-between bg-primary/10 p-3"><span className="label-tech">Estimasi total</span><span className="font-display text-3xl text-primary">Rp [ total ]</span></div>
            <p className="stamp mt-5 rotate-1 text-[9px]"><Upload className="h-3.5 w-3.5" /> Bukti transfer diverifikasi admin</p>
          </div>
        </div>
      </section>

      <Section no="05" kicker="Hasil produksi" judul="Portofolio karya"
        aksi={<Link href="/portofolio" className="btn btn-outline">Semua karya <ArrowRight className="h-4 w-4" /></Link>}>
        <AsyncState loading={port.loading} error={port.error} onRetry={port.reload} empty={!port.data?.length}>
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">{port.data?.slice(0, 3).map((i) => <PortfolioCard key={i.id} item={i} />)}</div>
        </AsyncState>
      </Section>

      <section className="mx-auto max-w-7xl px-4 sm:px-5">
        <div className="relative overflow-hidden border-2 border-foreground bg-primary p-8 text-primary-foreground shadow-hard md:p-12">
          <span className="tag bg-foreground text-background">// Gratis konsultasi desain</span>
          <div className="mt-4 flex flex-col gap-6 md:flex-row md:items-end md:justify-between">
            <h2 className="text-5xl md:text-7xl">Punya logo?<br />Gas desain.</h2>
            <Link href="/customizer" className="btn btn-cream h-12 px-6">Buka studio 3D <ArrowRight className="h-4 w-4" /></Link>
          </div>
        </div>
      </section>
      <ContactSection />
    </>
  )
}
