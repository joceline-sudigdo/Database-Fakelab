// Klien REST ke backend Express. Aktif bila NEXT_PUBLIC_USE_API=true; selain itu service tetap memakai mock.
// FE memanggil path relatif /api/...; next.config.mjs meneruskannya ke BACKEND_URL sehingga cookie sesi first-party.
import { ApiError } from './api'

export const USE_API = process.env.NEXT_PUBLIC_USE_API !== 'false'

// Pesan ramah untuk kode error dari database/backend (docs/prd-backend.md §6)
const FRIENDLY: Record<string, string> = {
  UNAUTHORIZED: 'Silakan masuk terlebih dahulu.',
  BELUM_LOGIN: 'Silakan masuk terlebih dahulu.',
  FORBIDDEN: 'Anda tidak memiliki izin untuk fitur ini.',
  DILARANG: 'Anda tidak memiliki izin untuk fitur ini.',
  BUKTI_MENUNGGU: 'Masih ada bukti yang sedang dicek admin.',
  NOMINAL_TIDAK_SESUAI: 'Nominal tidak cocok dengan tagihan. Centang "terima walau beda nominal" jika sudah dicek.',
  CATATAN_WAJIB: 'Nominal berbeda wajib diberi catatan.',
  SUDAH_DIPROSES: 'Data ini sudah diproses.',
  TAGIHAN_TIDAK_ADA: 'Tidak ada tagihan yang perlu dibayar.',
  TAGIHAN_KEDALUWARSA: 'Tagihan sudah tidak terbuka.',
  BATAS_PERPANJANG: 'Tagihan sudah mencapai batas perpanjangan.',
  DP_TIDAK_TERSEDIA: 'Pesanan ini belum memenuhi minimal untuk pembayaran DP.',
  TERMIN_TIDAK_VALID: 'Termin hanya bisa diubah saat menunggu pembayaran.',
  REFUND_MELEBIHI: 'Refund melebihi dana yang bisa dikembalikan.',
  KANAL_TIDAK_VALID: 'Kanal pembayaran tidak valid atau minimal satu kanal harus aktif.',
  QRIS_TIDAK_VALID: 'Teks QRIS tidak valid atau checksum salah.',
  MASIH_DIPAKAI: 'Data masih dipakai. Nonaktifkan saja.',
  COBA_LAGI: 'Server sedang sibuk, silakan coba lagi.',
  STORAGE_BELUM_DIATUR: 'Penyimpanan file belum diatur di server.',
}

interface ErrBody { error?: { code?: string; message?: string; details?: unknown } }

export async function http<T>(method: string, path: string, body?: unknown): Promise<T> {
  const ctrl = new AbortController()
  const timer = setTimeout(() => ctrl.abort(), 20000)
  let res: Response
  try {
    res = await fetch(`/api${path}`, {
      method,
      credentials: 'include',
      signal: ctrl.signal,
      headers: body === undefined ? undefined : { 'content-type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    })
  } catch (err) {
    if (err instanceof Error && err.name === 'AbortError') {
      throw new ApiError('Permintaan terlalu lama (timeout). Klik Coba lagi.', 408)
    }
    throw new ApiError('Tidak dapat terhubung ke server.', 0)
  } finally {
    clearTimeout(timer)
  }
  if (res.status === 204) return undefined as T
  const json = (await res.json().catch(() => ({}))) as { data?: T } & ErrBody
  if (!res.ok) {
    const code = json.error?.code ?? ''
    const err = new ApiError(FRIENDLY[code] ?? json.error?.message ?? `Permintaan gagal (${res.status}).`, res.status)
    ;(err as ApiError & { code?: string }).code = code
    throw err
  }
  return json.data as T
}

export const get = <T>(path: string) => http<T>('GET', path)
export const post = <T>(path: string, body?: unknown) => http<T>('POST', path, body ?? {})
export const patch = <T>(path: string, body?: unknown) => http<T>('PATCH', path, body ?? {})
export const put = <T>(path: string, body?: unknown) => http<T>('PUT', path, body ?? {})
export const del = <T>(path: string) => http<T>('DELETE', path)

/** Unggah file langsung ke Supabase Storage memakai signed upload URL dari backend (tidak lewat Vercel). */
export async function uploadToSignedUrl(signedUrl: string, file: Blob) {
  const form = new FormData()
  form.append('cacheControl', '3600')
  form.append('', file)
  const res = await fetch(signedUrl, { method: 'PUT', body: form, headers: { 'x-upsert': 'false' } })
  if (!res.ok) throw new ApiError('Unggahan file gagal. Coba lagi.', res.status)
}
