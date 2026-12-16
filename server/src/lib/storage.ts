// Supabase Storage untuk bukti bayar (bucket privat payment-proofs) dan gambar QR statis (bucket publik payment-qris).
// Upload dilakukan browser langsung ke Storage memakai signed upload URL (batas body Vercel 4,5 MB). docs/prd-backend.md §10.
// Memakai @supabase/storage-js saja (bukan supabase-js penuh): tanpa Realtime/WebSocket, jalan di Node 20.
import { StorageClient } from '@supabase/storage-js'
import { AppError } from './errors'

export const PROOF_BUCKET = 'payment-proofs'
export const QRIS_BUCKET = 'payment-qris'
export const PROOF_MIMES = ['image/jpeg', 'image/png', 'application/pdf'] as const
export const PROOF_MAX_BYTES = 5 * 1024 * 1024

let client: StorageClient | null = null

export function storageConfigured() {
  return Boolean(process.env.SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY)
}

function storage() {
  if (!storageConfigured()) {
    throw new AppError(503, 'STORAGE_BELUM_DIATUR', 'Penyimpanan file belum dikonfigurasi (SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY).')
  }
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY!
  client ??= new StorageClient(`${process.env.SUPABASE_URL!.replace(/\/$/, '')}/storage/v1`, {
    apikey: key,
    Authorization: `Bearer ${key}`,
  })
  return client
}

const ensuredBuckets = new Set<string>()

async function ensureBucket(bucket: string) {
  if (ensuredBuckets.has(bucket)) return
  const s = storage()
  const { error } = await s.createBucket(bucket, {
    public: bucket === QRIS_BUCKET,
    fileSizeLimit: PROOF_MAX_BYTES,
  })
  // Abaikan error "already exists" (409 / duplicate); tandai bucket siap dipakai.
  if (error && !/already exists|duplicate/i.test(error.message ?? '')) {
    console.warn(`ensureBucket(${bucket}) warning:`, error.message)
  }
  ensuredBuckets.add(bucket)
}

export async function createUploadUrl(bucket: string, path: string) {
  await ensureBucket(bucket)
  const { data, error } = await storage().from(bucket).createSignedUploadUrl(path)
  if (error || !data) {
    console.error(`createUploadUrl(${bucket}, ${path}) failed:`, error)
    throw new AppError(502, 'STORAGE_GAGAL', `Gagal membuat URL unggah${error?.message ? `: ${error.message}` : '.'}`)
  }
  return { path: data.path, signedUrl: data.signedUrl, token: data.token }
}

export async function createReadUrl(bucket: string, path: string, seconds = 300) {
  const { data, error } = await storage().from(bucket).createSignedUrl(path, seconds)
  if (error || !data) throw new AppError(404, 'TIDAK_DITEMUKAN', 'File tidak ditemukan.')
  return data.signedUrl
}

/** Pastikan file sudah terunggah; kembalikan ukuran dan mime menurut Storage. */
export async function fileInfo(bucket: string, path: string) {
  const slash = path.lastIndexOf('/')
  const dir = path.slice(0, slash)
  const name = path.slice(slash + 1)
  const { data, error } = await storage().from(bucket).list(dir, { search: name, limit: 10 })
  const f = data?.find((x) => x.name === name)
  if (error || !f) return null
  const meta = (f.metadata ?? {}) as { size?: number; mimetype?: string }
  return { size: Number(meta.size ?? 0), mime: meta.mimetype ?? '' }
}

export function publicUrl(bucket: string, path: string) {
  return storage().from(bucket).getPublicUrl(path).data.publicUrl
}
