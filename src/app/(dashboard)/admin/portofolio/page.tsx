import type { Metadata } from 'next'
import View from '@/views/admin/AdminPortfolio'

export const metadata: Metadata = { title: 'Kelola Portofolio' }

export default function Page() {
  return <View />
}
