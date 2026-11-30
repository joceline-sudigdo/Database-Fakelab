import type { Metadata } from 'next'
import View from '@/views/customer/OrdersListPage'

export const metadata: Metadata = { title: 'Pesanan Saya' }

export default function Page() {
  return <View />
}
