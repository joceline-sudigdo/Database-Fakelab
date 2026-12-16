import Link from 'next/link'

/** Logo stempel merah miring + subjudul mono. */
export default function Logo({ onClick, sub = true }: { onClick?: () => void; sub?: boolean }) {
  return (
    <Link href="/" onClick={onClick} className="flex items-center gap-3" aria-label="FAKELAB, beranda">
      <span className="-rotate-3 border-2 border-foreground/90 bg-primary px-2 py-0.5 font-display text-2xl leading-none text-primary-foreground shadow-hard">FAKELAB</span>
      {sub && <span className="hidden font-mono text-[9px] font-bold uppercase leading-tight tracking-[0.18em] text-foreground/80 sm:block">Sablon & apparel studio<br />// custom 3D lab</span>}
    </Link>
  )
}
