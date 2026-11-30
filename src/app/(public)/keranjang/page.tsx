import type { Metadata } from 'next'
import View from '@/views/customer/CartPage'

export const metadata: Metadata = { title: 'Keranjang' }

export default function Page() {
  return <View />
}
