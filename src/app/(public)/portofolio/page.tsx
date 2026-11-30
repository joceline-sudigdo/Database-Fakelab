import type { Metadata } from 'next'
import View from '@/views/public/PortfolioPage'

export const metadata: Metadata = { title: 'Portofolio' }

export default function Page() {
  return <View />
}
