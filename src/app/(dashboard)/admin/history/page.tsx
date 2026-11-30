import type { Metadata } from 'next'
import View from '@/views/admin/AdminOrdersPage'

export const metadata: Metadata = { title: 'Riwayat Pesanan' }

export default function Page() {
  return <View history />
}
