import type { ReactNode } from 'react'
import Navbar from './Navbar'
import Footer from './Footer'

export default function PublicLayout({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-screen flex-col">
      <a href="#utama" className="sr-only focus:not-sr-only focus:absolute focus:z-50 focus:bg-primary focus:p-2 focus:text-primary-foreground">Lompat ke konten</a>
      <Navbar />
      <main id="utama" className="flex-1">{children}</main>
      <Footer />
    </div>
  )
}
