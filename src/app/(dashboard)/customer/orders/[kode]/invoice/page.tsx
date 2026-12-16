import type { Metadata } from 'next'
import View from '@/views/customer/InvoicePage'

export const metadata: Metadata = { title: 'Invoice' }

export default function Page() {
  return <View />
}
