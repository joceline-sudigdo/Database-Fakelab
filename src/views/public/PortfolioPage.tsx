'use client'
import PageHeader from '@/components/common/PageHeader'
import AsyncState from '@/components/common/AsyncState'
import PortfolioCard from '@/components/catalog/PortfolioCard'
import { useAsync } from '@/hooks/useAsync'
import { portfolioService } from '@/services/catalog.service'

export default function PortfolioPage() {
  const { data, loading, error, reload } = useAsync(() => portfolioService.list(), [])
  return (
    <>
      <PageHeader judul="Portofolio" deskripsi="Contoh hasil produksi FAKELAB. Gambar masih berupa ilustrasi sementara sampai foto produksi diunggah." />
      <section className="mx-auto max-w-7xl px-5 py-10">
        <AsyncState loading={loading} error={error} onRetry={reload} empty={!data?.length} emptyText="Portofolio belum tersedia.">
          <div className="grid grid-cols-2 gap-x-3 gap-y-8 lg:grid-cols-3 lg:gap-4">{data?.map((i) => <PortfolioCard key={i.id} item={i} />)}</div>
        </AsyncState>
      </section>
    </>
  )
}
