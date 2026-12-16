import type { NextFunction, Request, Response } from 'express'
import { ZodError } from 'zod'
import { Prisma } from '@prisma/client'
import multer from 'multer'
import { AppError } from '../lib/errors'

export function errorHandler(err: unknown, _req: Request, res: Response, _next: NextFunction) {
  if (err instanceof AppError) {
    return res.status(err.status).json({
      error: {
        code: err.code,
        message: err.message,
        ...(err.details !== undefined ? { details: err.details } : {}),
      },
    })
  }

  if (err instanceof ZodError) {
    return res.status(400).json({
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Input tidak valid.',
        details: err.issues.map((i) => ({ path: i.path.join('.'), message: i.message })),
      },
    })
  }

  if (err instanceof multer.MulterError) {
    return res.status(400).json({
      error: {
        code: 'UPLOAD_ERROR',
        message: err.code === 'LIMIT_FILE_SIZE' ? 'Ukuran file maksimal 5 MB.' : err.message,
      },
    })
  }

  if (err instanceof Prisma.PrismaClientKnownRequestError) {
    if (err.code === 'P2002') {
      return res.status(409).json({
        error: { code: 'CONFLICT', message: 'Data duplikat sudah ada.' },
      })
    }
    if (err.code === 'P2025') {
      return res.status(404).json({
        error: { code: 'NOT_FOUND', message: 'Data tidak ditemukan.' },
      })
    }
    if (err.code === 'P2003') {
      return res.status(400).json({
        error: { code: 'FOREIGN_KEY_ERROR', message: 'Referensi data tidak ditemukan.' },
      })
    }
  }

  const msg = err instanceof Error ? err.message : ''
  const pgBusinessMatch = msg.match(
    /\b(STOK_KURANG|BAHAN_DASAR_BELUM_TERDAFTAR|BELUM_LUNAS|TRANSISI_ILEGAL|NOMINAL_TIDAK_SESUAI|NOMINAL_TIDAK_VALID|SUDAH_DIPROSES|ALASAN_WAJIB|CATATAN_WAJIB|TAGIHAN_KEDALUWARSA|TAGIHAN_TIDAK_ADA|REFUND_MELEBIHI|BATAS_PERPANJANG|DP_TIDAK_TERSEDIA|BAHAN_TIDAK_VALID|QTY_TIDAK_VALID|SIKLUS_BOM|BUKAN_PAKET|MUTASI_TERKUNCI|QRIS_TIDAK_VALID|KANAL_TIDAK_VALID|JAM_TIDAK_VALID|TERMIN_TIDAK_VALID|KODE_UNIK_PENUH|TIDAK_DITEMUKAN):\s*([^\n]+)/,
  )
  if (pgBusinessMatch) {
    const [, code, detail] = pgBusinessMatch
    const status = code === 'STOK_KURANG' || code === 'SUDAH_DIPROSES' || code === 'REFUND_MELEBIHI' ? 409 : 422
    return res.status(status).json({
      error: { code, message: detail.trim() },
    })
  }
  if (msg.includes('materials_check') || msg.includes('materials_on_hand_check')) {
    return res.status(409).json({
      error: { code: 'INSUFFICIENT_STOCK', message: 'Stok bahan tidak cukup atau tidak valid.' },
    })
  }

  console.error('Unhandled API error:', err)
  return res.status(500).json({
    error: { code: 'INTERNAL_ERROR', message: 'Terjadi kesalahan pada server.' },
  })
}
