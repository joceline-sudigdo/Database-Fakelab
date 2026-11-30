import type { Metadata } from 'next'
import View from '@/views/public/StatusOrderPage'

export const metadata: Metadata = { title: 'Status Order' }

export default function Page() {
  return <View />
}
