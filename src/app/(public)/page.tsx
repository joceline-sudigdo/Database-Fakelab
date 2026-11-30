import type { Metadata } from 'next'
import View from '@/views/public/HomePage'

export const metadata: Metadata = { title: 'Beranda' }

export default function Page() {
  return <View />
}
