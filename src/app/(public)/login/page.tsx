import type { Metadata } from 'next'
import { Suspense } from 'react'
import View from '@/views/auth/LoginPage'

export const metadata: Metadata = { title: 'Masuk' }

export default function Page() {
  return <Suspense fallback={null}><View /></Suspense>
}
