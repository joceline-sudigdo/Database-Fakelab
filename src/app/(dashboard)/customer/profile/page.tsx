import type { Metadata } from 'next'
import View from '@/views/customer/ProfilePage'

export const metadata: Metadata = { title: 'Profil' }

export default function Page() {
  return <View />
}
