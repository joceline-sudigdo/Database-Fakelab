import type { Metadata } from 'next'
import View from '@/views/admin/AdminProducts'

export const metadata: Metadata = { title: 'Kelola Barang' }

export default function Page() {
  return <View />
}
