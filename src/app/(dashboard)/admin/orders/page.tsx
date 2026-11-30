import type { Metadata } from 'next'
import View from '@/views/admin/AdminOrdersPage'

export const metadata: Metadata = { title: 'Pesanan Masuk' }

export default function Page() {
  return <View />
}
