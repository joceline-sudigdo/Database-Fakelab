'use client'
import { Suspense } from 'react'
import dynamic from 'next/dynamic'

const Loading = () => <p className="p-10 text-sm text-muted-foreground" role="status">Memuat studio…</p>

// Studio 3D memakai WebGL & localStorage, jadi hanya dirender di browser.
const CustomizerPage = dynamic(() => import('./CustomizerPage'), { ssr: false, loading: Loading })

export default function CustomizerClient() {
  return <Suspense fallback={<Loading />}><CustomizerPage /></Suspense>
}
