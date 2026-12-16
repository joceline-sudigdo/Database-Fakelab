'use client'
import { useState } from 'react'
import GarmentArt from '@/components/common/GarmentArt'
import type { ProductCategory } from '@/types'

/** Foto bawaan per kategori (lisensi terbuka, atribusi di /kredit-foto dan public/images/CREDITS.md). */
export const categoryPhoto: Record<ProductCategory, string> = {
  tshirt: '/images/tshirt.jpg', polo: '/images/polo.jpg', kemeja: '/images/kemeja.jpg', hoodie: '/images/hoodie.jpg',
  outerwear: '/images/jacket.jpg', pants: '/images/pants.jpg', headwear: '/images/cap.jpg', totebag: '/images/totebag.jpg',
  tumbler: '/images/tumbler.jpg',
}

/** Foto produk berlatar putih polos: ditampilkan utuh (contain) dan latarnya dibaurkan ke warna kartu. */
const cutouts = new Set(['/images/polo.jpg', '/images/kemeja.jpg', '/images/hoodie.jpg', '/images/totebag.jpg', '/images/tumbler.jpg'])

/**
 * Foto produk: pakai `src` bila ada, kalau tidak foto bawaan kategori.
 * Bila gambar gagal dimuat, jatuh ke ilustrasi GarmentArt supaya kartu tidak kosong.
 */
export default function ProductPhoto({ src, kategori, alt, className = '', fit, warna = '#ffffff' }: {
  src?: string | null; kategori: ProductCategory; alt: string; className?: string; fit?: 'cover' | 'contain'; warna?: string
}) {
  const url = src || categoryPhoto[kategori]
  const [failed, setFailed] = useState<string | null>(null)
  if (!url || failed === url) {
    return <GarmentArt kategori={kategori} warna={warna} className="absolute inset-[15%] h-[70%] w-[70%]" />
  }
  const contain = (fit ?? (cutouts.has(url) ? 'contain' : 'cover')) === 'contain'
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={url} alt={alt} loading="lazy" decoding="async" onError={() => setFailed(url)}
      // Gambar yang gagal sebelum hidrasi tidak memicu onError; periksa saat elemen terpasang.
      ref={(el) => { if (el?.complete && el.naturalWidth === 0) setFailed(url) }}
      className={`absolute inset-0 h-full w-full ${contain ? 'object-contain p-[8%] mix-blend-multiply' : 'object-cover'} ${className}`} />
  )
}
