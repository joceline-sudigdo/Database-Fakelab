import type { Metadata } from 'next'
import View from '@/views/admin/AdminOrderDetail'

export const metadata: Metadata = { title: 'Detail Pesanan' }

export default function Page() {
  return <View />
}
