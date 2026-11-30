'use client'
import Link from 'next/link'
import { ArrowRight, Layers, Ruler, Wand2 } from 'lucide-react'
import AsyncState from '@/components/common/AsyncState'
import GarmentArt from '@/components/common/GarmentArt'
import ContactSection from '@/components/common/ContactSection'
import ProductCard from '@/components/catalog/ProductCard'
import PortfolioCard from '@/components/catalog/PortfolioCard'
import { useAsync } from '@/hooks/useAsync'
import { catalogService, portfolioService } from '@/services/catalog.service'
import { categories, categoryLabel } from '@/utils/labels'

export default function HomePage() {
  const prod = useAsync(() => catalogService.list(), [])
  const port = useAsync(() => portfolioService.list(), [])

  return (
    <>
      <section className="mx-auto grid max-w-7xl items-center gap-10 px-5 py-16 lg:grid-cols-[1.2fr_1fr] lg:py-24">
        <div>
          <h1 className="text-5xl font-bold leading-[1.02] md:text-7xl">Apparel custom, disablon dengan serius.</h1>
          <p className="mt-6 max-w-xl text-lg text-muted-foreground">Kaos, polo, kemeja, hoodie, jaket, celana, topi, totebag, sampai tumbler mulai 12 pcs. Rancang desain di studio 3D, lihat hasilnya langsung, lalu pesan.</p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link href="/customizer" className="btn btn-primary"><Wand2 className="h-4 w-4" /> Mulai Custom</Link>
            <Link href="/katalog" className="btn btn-outline">Lihat Katalog</Link>
          </div>
        </div>
        {/* Bingkai screen dengan tanda registrasi cetak */}
        <div className="relative mx-auto aspect-square w-full max-w-md border border-border bg-card">
          {['left-0 top-0', 'right-0 top-0', 'left-0 bottom-0', 'right-0 bottom-0'].map((c) => (
            <span key={c} className={`absolute ${c} h-5 w-5 border-primary ${c.includes('top') ? 'border-t-2' : 'border-b-2'} ${c.includes('left') ? 'border-l-2' : 'border-r-2'}`} />
          ))}
          <GarmentArt kategori="tshirt" warna="#22262b" className="absolute inset-6 h-[calc(100%-3rem)] w-[calc(100%-3rem)]" />
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-5 py-12">
        <h2 className="text-2xl font-bold">Kategori produk</h2>
        <div className="mt-6 grid grid-cols-3 gap-3 md:grid-cols-5 lg:grid-cols-9">
          {categories.map((c) => (
            <Link key={c} href={`/katalog?kategori=${c}`} className="panel group flex flex-col items-center gap-2 p-5 transition-colors hover:border-primary/50">
              <GarmentArt kategori={c} className="h-20 w-20" />
              <span className="font-heading font-bold group-hover:text-primary">{categoryLabel[c]}</span>
            </Link>
          ))}
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-5 py-12">
        <div className="flex items-end justify-between"><h2 className="text-2xl font-bold">Produk unggulan</h2><Link href="/katalog" className="flex items-center gap-1 text-sm text-primary">Semua produk <ArrowRight className="h-4 w-4" /></Link></div>
        <div className="mt-6">
          <AsyncState loading={prod.loading} error={prod.error} onRetry={prod.reload} empty={!prod.data?.length}>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">{prod.data?.slice(0, 4).map((p) => <ProductCard key={p.id} p={p} />)}</div>
          </AsyncState>
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-5 py-12">
        <div className="flex items-end justify-between"><h2 className="text-2xl font-bold">Hasil produksi</h2><Link href="/portofolio" className="flex items-center gap-1 text-sm text-primary">Portofolio <ArrowRight className="h-4 w-4" /></Link></div>
        <div className="mt-6">
          <AsyncState loading={port.loading} error={port.error} onRetry={port.reload} empty={!port.data?.length}>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{port.data?.slice(0, 3).map((i) => <PortfolioCard key={i.id} item={i} />)}</div>
          </AsyncState>
        </div>
      </section>

      <section className="mx-auto grid max-w-7xl gap-6 px-5 py-12 md:grid-cols-3">
        <div className="md:col-span-3"><h2 className="text-2xl font-bold">Tentang FAKELAB</h2><p className="mt-3 max-w-2xl text-muted-foreground">FAKELAB adalah workshop sablon dan produksi apparel custom. Kami mengerjakan batch kecil hingga produksi besar dengan pilihan teknik sablon dan bahan yang bisa Anda simulasikan sebelum memesan.</p></div>
        {[{ i: Layers, t: 'Tujuh teknik cetak', d: 'Plastisol, DTF HD, Discharge, High Density 3D, Bordir, UV Print, dan Laser Engraving.' }, { i: Ruler, t: 'Mulai 12 pcs', d: 'Diskon grosir otomatis hingga 50 pcs.' }, { i: Wand2, t: 'Pratinjau 3D', d: 'Lihat desain di model sebelum produksi.' }].map(({ i: Icon, t, d }) => (
          <div key={t} className="panel p-5"><Icon className="h-6 w-6 text-primary" /><h3 className="mt-3 font-bold">{t}</h3><p className="mt-1 text-sm text-muted-foreground">{d}</p></div>
        ))}
      </section>
      <ContactSection />
    </>
  )
}
