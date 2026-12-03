import Link from 'next/link'

/** Logo: ikon huruf F gotik (public/logo-f.png) + tulisan FAKELAB huruf gotik. */
export default function Logo({ onClick, sub = true, invert = false, className = '' }: {
  onClick?: () => void; sub?: boolean; invert?: boolean; className?: string
}) {
  return (
    <Link href="/" onClick={onClick} className={`flex items-center gap-2.5 ${className}`} aria-label="FAKELAB, beranda">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/logo-f.png" alt="" width={40} height={40} className="h-10 w-10 shrink-0" />
      {sub && <span className={`font-gothic text-[1.7rem] leading-none ${invert ? 'text-background' : 'text-foreground'}`}>Fakelab</span>}
    </Link>
  )
}
