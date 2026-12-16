const TZ = 'Asia/Jakarta'

/** "Rp" + spasi tak-putus (U+00A0): nominal tidak pernah terpecah jadi dua baris di layar sempit. */
export const formatRupiah = (n: number): string =>
  'Rp\u00a0' + new Intl.NumberFormat('id-ID', { maximumFractionDigits: 0 }).format(Math.round(n))

export const formatTanggal = (iso: string | Date): string =>
  new Intl.DateTimeFormat('id-ID', { dateStyle: 'long', timeZone: TZ }).format(new Date(iso))

export const formatTanggalJam = (iso: string | Date): string =>
  new Intl.DateTimeFormat('id-ID', { dateStyle: 'medium', timeStyle: 'short', timeZone: TZ }).format(new Date(iso))

export const waLink = (pesan: string): string => {
  const no = process.env.NEXT_PUBLIC_WHATSAPP_NUMBER ?? ''
  return `https://wa.me/${no}?text=${encodeURIComponent(pesan)}`
}

/** Tanggal YYYY-MM-DD menurut Asia/Jakarta. */
export const jktDate = (iso: string | Date): string => new Date(iso).toLocaleDateString('sv-SE', { timeZone: TZ })
export const formatBulan = (ym: string): string =>
  new Intl.DateTimeFormat('id-ID', { month: 'short', year: 'numeric', timeZone: 'UTC' }).format(new Date(ym + '-01T00:00:00Z'))
export const todayJkt = (): string => jktDate(new Date())
