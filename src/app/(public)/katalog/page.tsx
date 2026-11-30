import type { Metadata } from 'next'
import { Suspense } from 'react'
import View from '@/views/public/CatalogPage'

export const metadata: Metadata = { title: 'Katalog Produk' }

export default function Page() {
  return <Suspense fallback={null}><View /></Suspense>
}
