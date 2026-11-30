import type { ProductCategory } from '@/types'

const paths: Record<ProductCategory, string> = {
  tshirt: 'M30 18 L42 14 Q50 22 58 14 L70 18 L90 34 L80 46 L72 40 L72 86 L28 86 L28 40 L20 46 L10 34 Z',
  polo: 'M30 18 L42 12 L50 30 L58 12 L70 18 L90 34 L80 46 L72 40 L72 86 L28 86 L28 40 L20 46 L10 34 Z',
  kemeja: 'M32 14 L44 10 L50 22 L56 10 L68 14 L94 66 L86 72 L72 44 L72 90 L28 90 L28 44 L14 72 L6 66 Z',
  hoodie: 'M30 20 Q34 6 50 4 Q66 6 70 20 L92 70 L84 76 L72 46 L72 88 L28 88 L28 46 L16 76 L8 70 Z',
  outerwear: 'M32 16 L44 12 L50 20 L56 12 L68 16 L92 40 L86 78 L74 76 L72 90 L28 90 L26 76 L14 78 L8 40 Z',
  pants: 'M30 12 L70 12 L74 90 L56 90 L50 40 L44 90 L26 90 Z',
  headwear: 'M18 64 Q18 26 52 26 Q82 26 84 60 L97 64 Q97 71 84 71 L18 71 Z',
  totebag: 'M20 34 L80 34 L84 92 L16 92 Z M36 34 Q36 10 50 10 Q64 10 64 34',
  tumbler: 'M34 18 L66 18 L66 26 L70 30 L70 90 Q70 94 66 94 L34 94 Q30 94 30 90 L30 30 L34 26 Z',
}

const stroke = 'hsl(var(--muted-foreground))'

/** Ilustrasi placeholder (bukan foto produk). Ganti dengan gambar asli bila tersedia. */
export default function GarmentArt({ kategori, warna = '#d4d4d8', className = '' }: { kategori: ProductCategory; warna?: string; className?: string }) {
  return (
    <svg viewBox="0 0 100 100" className={className} role="img" aria-label="Ilustrasi produk">
      <path d={paths[kategori]} fill={kategori === 'totebag' ? undefined : warna} stroke={stroke} strokeWidth="0.8" strokeLinejoin="round"
        style={kategori === 'totebag' ? { fill: 'none' } : undefined} />
      {kategori === 'totebag' && <path d="M20 34 L80 34 L84 92 L16 92 Z" fill={warna} stroke={stroke} strokeWidth="0.8" />}
      {(kategori === 'outerwear' || kategori === 'kemeja') && <path d="M50 20 V90" stroke={stroke} strokeWidth="0.8" />}
      {kategori === 'tshirt' && <rect x="40" y="38" width="20" height="16" fill="none" stroke="hsl(var(--primary))" strokeWidth="0.8" strokeDasharray="2 1.5" />}
    </svg>
  )
}
