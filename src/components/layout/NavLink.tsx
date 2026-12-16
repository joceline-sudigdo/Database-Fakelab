'use client'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import type { ReactNode } from 'react'

/** Pengganti NavLink react-router: className bisa berupa fungsi dari status aktif. */
export default function NavLink({ href, className, children, onClick, exact }: {
  href: string; className: (a: { isActive: boolean }) => string; children: ReactNode; onClick?: () => void; exact?: boolean
}) {
  const path = usePathname() ?? ''
  const isActive = exact ? path === href : path === href || path.startsWith(href + '/')
  return <Link href={href} className={className({ isActive })} aria-current={isActive ? 'page' : undefined} onClick={onClick}>{children}</Link>
}
