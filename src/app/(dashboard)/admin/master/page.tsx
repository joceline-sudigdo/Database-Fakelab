import type { Metadata } from 'next'
import View from '@/views/admin/AdminMaster'

export const metadata: Metadata = { title: 'Master Opsi' }

export default function Page() {
  return <View />
}
