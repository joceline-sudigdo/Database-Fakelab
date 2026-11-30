import type { Metadata } from 'next'
import View from '@/views/admin/AdminStock'

export const metadata: Metadata = { title: 'Kelola Stok' }

export default function Page() {
  return <View />
}
