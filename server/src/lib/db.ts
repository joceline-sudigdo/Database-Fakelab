// Helper akses DB untuk modul payment + stok (role C). Aturan: docs/prd-backend.md §5–§6.
import { Prisma } from '@prisma/client'
import { prisma } from './prisma'
import { AppError } from './errors'

export type Tx = Prisma.TransactionClient

// Kode error dari RAISE EXCEPTION 'KODE: pesan' di schema.sql → HTTP status
const DB_CODE_STATUS: Record<string, number> = {
  TIDAK_DITEMUKAN: 404, TAGIHAN_TIDAK_ADA: 404,
  SUDAH_DIPROSES: 409, KODE_UNIK_PENUH: 409, STOK_KURANG: 409, REFUND_MELEBIHI: 409,
  BATAS_PERPANJANG: 409, TAGIHAN_KEDALUWARSA: 409, MUTASI_TERKUNCI: 409, SIKLUS_BOM: 409,
  TRANSISI_ILEGAL: 422, BELUM_LUNAS: 422, NOMINAL_TIDAK_SESUAI: 422, NOMINAL_TIDAK_VALID: 422,
  CATATAN_WAJIB: 422, ALASAN_WAJIB: 422, TERMIN_TIDAK_VALID: 422, DP_TIDAK_TERSEDIA: 422,
  JAM_TIDAK_VALID: 422, QRIS_TIDAK_VALID: 422, KANAL_TIDAK_VALID: 422,
  BAHAN_DASAR_BELUM_TERDAFTAR: 422, BAHAN_TIDAK_VALID: 422, BUKAN_PAKET: 422, QTY_TIDAK_VALID: 422,
}

/** Ambil SQLSTATE + pesan asli Postgres dari error Prisma (raw query maupun query biasa). */
function pgInfo(err: unknown): { sqlState?: string; message: string } {
  if (err instanceof Prisma.PrismaClientKnownRequestError) {
    const meta = (err.meta ?? {}) as Record<string, unknown>
    const sqlState = typeof meta.code === 'string' ? meta.code : undefined
    const message = typeof meta.message === 'string' ? meta.message : err.message
    return { sqlState, message }
  }
  if (err instanceof Prisma.PrismaClientUnknownRequestError || err instanceof Error) {
    const m = err.message
    const state = /Code: `?([0-9A-Z]{5})`?/.exec(m)?.[1] ?? /SQLSTATE[ :]+([0-9A-Z]{5})/.exec(m)?.[1]
    return { sqlState: state, message: m }
  }
  return { message: String(err) }
}

/** Ubah error database menjadi AppError sesuai tabel §6. Error lain dikembalikan apa adanya. */
export function mapDbError(err: unknown): unknown {
  if (err instanceof AppError) return err
  const { sqlState, message } = pgInfo(err)

  // RAISE 'KODE: pesan' (P0001). Cari kode yang dikenal di mana pun dalam pesan.
  // Pesan bisa diawali "ERROR: ", jadi periksa setiap pasangan KATA: sampai ketemu kode yang dikenal.
  for (const m of message.matchAll(/\b([A-Z][A-Z_]{3,}):/g)) {
    if (DB_CODE_STATUS[m[1]] === undefined) continue
    const rest = message.slice(m.index! + m[0].length).split(/[\n`]/)[0].trim()
    return new AppError(DB_CODE_STATUS[m[1]], m[1], rest || m[1])
  }
  if (sqlState === '23505' || /unique constraint|already exists/i.test(message)) {
    // Lewat pooler, pesan hanya berisi "Key (kolom)=(nilai) already exists" tanpa nama constraint.
    if (message.includes('uq_payments_waiting') || /Key \(invoice_id\)/.test(message)) {
      return new AppError(409, 'BUKTI_MENUNGGU', 'Masih ada bukti pembayaran yang sedang dicek.')
    }
    if (message.includes('users_email_key') || /Key \(email\)/.test(message)) {
      return new AppError(409, 'EMAIL_TERPAKAI', 'Email sudah terdaftar.')
    }
    return new AppError(409, 'CONFLICT', 'Data duplikat sudah ada.')
  }
  if (sqlState === '23514' || /check constraint/i.test(message)) {
    const constraint = /constraint "([^"]+)"/.exec(message)?.[1]
    return new AppError(422, 'DATA_TIDAK_VALID', 'Data melanggar aturan database.', constraint ?? null)
  }
  if (sqlState === '23503' || /foreign key/i.test(message)) {
    // INSERT/UPDATE ke rujukan yang tidak ada ≠ DELETE data yang masih dirujuk.
    if (/is not present in table|insert or update on table/i.test(message)) {
      const ref = /Key \(([^)]+)\)=\(([^)]*)\)/.exec(message)
      return new AppError(422, 'REFERENSI_TIDAK_ADA', 'Data yang dirujuk tidak ditemukan.', ref ? `${ref[1]}=${ref[2]}` : null)
    }
    return new AppError(409, 'MASIH_DIPAKAI', 'Data masih dipakai data lain.')
  }
  if (sqlState === '40P01' || /deadlock/i.test(message)) {
    return new AppError(409, 'COBA_LAGI', 'Server sedang sibuk, silakan coba lagi.')
  }
  return err
}

function isDeadlock(err: unknown) {
  const { sqlState, message } = pgInfo(err)
  return sqlState === '40P01' || /deadlock detected/i.test(message)
}

/**
 * Transaksi berpelaku: SET LOCAL app.user_id dan app.status_note, lalu jalankan fn.
 * Deadlock diulang sekali. Error database dipetakan ke AppError.
 */
export async function withActor<T>(userId: number | null, note: string | null, fn: (tx: Tx) => Promise<T>): Promise<T> {
  const run = () =>
    prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT set_config('app.user_id', ${String(userId ?? '')}, true)`
      await tx.$executeRaw`SELECT set_config('app.status_note', ${note ?? ''}, true)`
      return fn(tx)
    }, { timeout: 15000 })
  try {
    try {
      return await run()
    } catch (err) {
      if (isDeadlock(err)) return await run()
      throw err
    }
  } catch (err) {
    throw mapDbError(err)
  }
}

/** Query baca tanpa transaksi, error tetap dipetakan. */
export async function read<T = Row[]>(query: Prisma.Sql): Promise<T> {
  try {
    return normalize(await prisma.$queryRaw(query)) as T
  } catch (err) {
    throw mapDbError(err)
  }
}

export type Row = Record<string, unknown>

/** Query di dalam transaksi + normalisasi hasil. */
export async function q<T = Row[]>(tx: Tx, query: Prisma.Sql): Promise<T> {
  return normalize(await tx.$queryRaw(query)) as T
}

const camel = (s: string) => s.replace(/_([a-z0-9])/g, (_, c: string) => c.toUpperCase())

/** snake_case → camelCase, Decimal/BigInt → number, Date → ISO string. */
export function normalize(v: unknown): unknown {
  if (v === null || v === undefined) return v
  if (typeof v === 'bigint') return Number(v)
  if (v instanceof Date) return v.toISOString()
  if (Prisma.Decimal.isDecimal(v)) return Number((v as Prisma.Decimal).toString())
  if (Array.isArray(v)) return v.map(normalize)
  if (typeof v === 'object') {
    const out: Row = {}
    for (const [k, val] of Object.entries(v as Row)) out[camel(k)] = normalize(val)
    return out
  }
  return v
}

/** Express handler async → error diteruskan ke errorHandler setelah dipetakan. */
export const h =
  (fn: (req: import('express').Request, res: import('express').Response) => Promise<unknown>) =>
  (req: import('express').Request, res: import('express').Response, next: import('express').NextFunction) =>
    fn(req, res).catch((err) => next(mapDbError(err)))

export const intParam = (v: unknown, name = 'id') => {
  const n = Number(v)
  if (!Number.isInteger(n) || n <= 0) throw new AppError(400, 'VALIDASI', `${name} tidak valid.`)
  return n
}
