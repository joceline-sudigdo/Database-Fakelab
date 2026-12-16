import { describe, expect, it } from 'vitest'
import { calculatePrice, minimalFor, totalQty } from '../src/lib/pricing'

const tiers = [
  { min_qty: 12, persen: 10 },
  { min_qty: 50, persen: 20 },
  { min_qty: 100, persen: null, catatan: 'Vendor Pabrik' },
]
const settings = { biaya_film: 150000, gratis_film_min_qty: 24, minimal_order: 12 }

describe('calculatePrice (PRD HRG-01)', () => {
  it('1. qty 1 dibawah MOQ dikenai below_minimum dan biaya film', () => {
    const res = calculatePrice({
      harga_dasar: 65000,
      minimal_order_produk: 12,
      tambahan_bahan: 0,
      tambahan_teknik: 0,
      tambahan_ukuran_cetak: 5000,
      sizes: { M: 1 },
      tiers,
      settings,
    })
    expect(res.quantity).toBe(1)
    expect(res.unit_price).toBe(70000)
    expect(res.below_minimum).toBe(true)
    expect(res.discount_percent).toBe(0)
    expect(res.film_fee).toBe(150000)
    expect(res.estimated_total).toBe(220000)
  })

  it('2. qty 12 mendapat diskon 10% dan masih kena biaya film (< 24)', () => {
    const res = calculatePrice({
      harga_dasar: 65000,
      minimal_order_produk: 12,
      tambahan_bahan: 0,
      tambahan_teknik: 0,
      tambahan_ukuran_cetak: 5000,
      sizes: { M: 6, L: 6 },
      tiers,
      settings,
    })
    expect(res.below_minimum).toBe(false)
    expect(res.discount_percent).toBe(10)
    expect(res.film_fee).toBe(150000)
    expect(res.gross_subtotal).toBe(840000)
    expect(res.estimated_total).toBe(Math.round(840000 * 0.9 + 150000))
  })

  it('3. qty 24 gratis biaya film (>= gratis_film_min_qty)', () => {
    const res = calculatePrice({
      harga_dasar: 65000,
      minimal_order_produk: 12,
      tambahan_bahan: 0,
      tambahan_teknik: 5000,
      tambahan_ukuran_cetak: 0,
      sizes: { M: 12, L: 12 },
      tiers,
      settings,
    })
    expect(res.film_fee).toBe(0)
    expect(res.discount_percent).toBe(10)
    expect(res.estimated_total).toBe(Math.round(70000 * 24 * 0.9))
  })

  it('4. qty 50 mendapat diskon 20% dan gratis film', () => {
    const res = calculatePrice({
      harga_dasar: 100000,
      minimal_order_produk: 12,
      tambahan_bahan: 0,
      tambahan_teknik: 0,
      tambahan_ukuran_cetak: 0,
      sizes: { S: 10, M: 20, L: 10, XL: 10 },
      tiers,
      settings,
    })
    expect(res.discount_percent).toBe(20)
    expect(res.film_fee).toBe(0)
    expect(res.vendor_pabrik).toBe(false)
    expect(res.estimated_total).toBe(4000000)
  })

  it('5. qty >= 100 memicu mode vendor_pabrik (persen null)', () => {
    const res = calculatePrice({
      harga_dasar: 65000,
      minimal_order_produk: 12,
      tambahan_bahan: 0,
      tambahan_teknik: 0,
      tambahan_ukuran_cetak: 0,
      sizes: { M: 50, L: 50 },
      tiers,
      settings,
    })
    expect(res.vendor_pabrik).toBe(true)
    expect(res.discount_percent).toBe(0)
    expect(res.film_fee).toBe(0)
  })

  it('6. tambahan bahan negatif mengurangi unit_price dengan benar', () => {
    const res = calculatePrice({
      harga_dasar: 65000,
      minimal_order_produk: 12,
      tambahan_bahan: -5000,
      tambahan_teknik: 0,
      tambahan_ukuran_cetak: 0,
      sizes: { M: 24 },
      tiers,
      settings,
    })
    expect(res.unit_price).toBe(60000)
  })

  it('7. MOQ produk lebih tinggi dari MOQ global dipakai sebagai batas minimal', () => {
    expect(minimalFor(24, 12)).toBe(24)
    const res = calculatePrice({
      harga_dasar: 30000,
      minimal_order_produk: 24,
      tambahan_bahan: 0,
      tambahan_teknik: 0,
      tambahan_ukuran_cetak: 0,
      sizes: { ALL: 18 },
      tiers,
      settings,
    })
    expect(res.below_minimum).toBe(true)
    expect(res.minimal_order).toBe(24)
  })

  it('8. totalQty mendukung ukuran 2XL, 3XL, dan mengabaikan angka negatif/NaN', () => {
    expect(totalQty({ S: 2, '2XL': 5, '3XL': 3, XL: -4 })).toBe(10)
  })
})
