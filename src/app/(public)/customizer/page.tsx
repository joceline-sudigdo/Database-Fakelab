import type { Metadata } from 'next'
import CustomizerClient from '@/views/public/CustomizerClient'

export const metadata: Metadata = { title: 'Studio Customizer' }

export default function Page() {
  return <CustomizerClient />
}
