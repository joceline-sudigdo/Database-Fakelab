import type { Metadata } from 'next'
import View from '@/views/admin/AdminCatalog'

export const metadata: Metadata = { title: 'Kelola Katalog' }

export default function Page() {
  return <View />
}
