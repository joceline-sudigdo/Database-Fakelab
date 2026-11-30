import type { Metadata } from 'next'
import View from '@/views/public/ProductDetailPage'

export const metadata: Metadata = { title: 'Detail Produk' }

export default function Page() {
  return <View />
}
