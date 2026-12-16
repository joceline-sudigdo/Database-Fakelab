import type { Metadata, Viewport } from 'next'
import type { ReactNode } from 'react'
import { Anton, Archivo, Inter, JetBrains_Mono, UnifrakturCook } from 'next/font/google'
import Providers from '@/components/layout/Providers'
import './globals.css'

const sans = Inter({ subsets: ['latin'], variable: '--font-sans', display: 'swap' })
// Archivo variabel dengan sumbu lebar (wdth) untuk judul condensed; UnifrakturCook untuk aksen gotik logo.
const display = Archivo({ subsets: ['latin'], axes: ['wdth'], variable: '--font-display', display: 'swap' })
const gothic = UnifrakturCook({ subsets: ['latin'], weight: '700', variable: '--font-gothic', display: 'swap' })
// Panel admin/owner: judul poster (Anton) dan label/menu monospace (JetBrains Mono).
const poster = Anton({ subsets: ['latin'], weight: '400', variable: '--font-poster', display: 'swap' })
const code = JetBrains_Mono({ subsets: ['latin'], variable: '--font-code', display: 'swap' })

export const metadata: Metadata = {
  title: { default: 'FAKELAB — Sablon & Apparel Custom', template: '%s · FAKELAB' },
  description: 'Rancang kaos, polo, kemeja, hoodie, jaket, celana, topi, totebag, dan tumbler custom dengan mockup 3D dan estimasi harga otomatis.',
  icons: { icon: '/logo-f.png', apple: '/logo-f.png' },
  openGraph: { type: 'website', locale: 'id_ID', siteName: 'FAKELAB' },
}

export const viewport: Viewport = { width: 'device-width', initialScale: 1, viewportFit: 'cover', themeColor: '#ffffff' }

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="id" suppressHydrationWarning>
      <body className={`${sans.variable} ${display.variable} ${gothic.variable} ${poster.variable} ${code.variable}`}>
        <Providers>{children}</Providers>
      </body>
    </html>
  )
}
