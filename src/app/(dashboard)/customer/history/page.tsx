import type { Metadata } from 'next'
import View from '@/views/customer/OrdersListPage'

export const metadata: Metadata = { title: 'Riwayat Pembelian' }

export default function Page() {
  return <View history />
}
