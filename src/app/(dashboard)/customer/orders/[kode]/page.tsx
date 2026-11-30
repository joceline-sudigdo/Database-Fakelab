import type { Metadata } from 'next'
import View from '@/views/customer/OrderDetailPage'

export const metadata: Metadata = { title: 'Detail Pesanan' }

export default function Page() {
  return <View />
}
