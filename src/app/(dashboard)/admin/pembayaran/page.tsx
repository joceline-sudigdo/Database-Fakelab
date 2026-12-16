import type { Metadata } from 'next'
import View from '@/views/admin/AdminPayments'

export const metadata: Metadata = { title: 'Pembayaran' }

export default function Page() {
  return <View />
}
