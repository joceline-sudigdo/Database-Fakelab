import type { Metadata, Viewport } from 'next'
import type { ReactNode } from 'react'
import { Anton, Inter, Space_Mono } from 'next/font/google'
import Providers from '@/components/layout/Providers'
import './globals.css'

const sans = Inter({ subsets: ['latin'], variable: '--font-sans', display: 'swap' })
const mono = Space_Mono({ subsets: ['latin'], weight: ['400', '700'], variable: '--font-mono', display: 'swap' })
const display = Anton({ subsets: ['latin'], weight: '400', variable: '--font-display', display: 'swap' })

export const metadata: Metadata = {
  title: { default: 'FAKELAB — Sablon & Apparel Custom', template: '%s · FAKELAB' },
  description: 'Rancang kaos, polo, kemeja, hoodie, jaket, celana, topi, totebag, dan tumbler custom dengan mockup 3D dan estimasi harga otomatis.',
  openGraph: { type: 'website', locale: 'id_ID', siteName: 'FAKELAB' },
}

export const viewport: Viewport = { width: 'device-width', initialScale: 1 }

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="id" suppressHydrationWarning>
      <body className={`${sans.variable} ${mono.variable} ${display.variable}`}>
        <Providers>{children}</Providers>
      </body>
    </html>
  )
}
