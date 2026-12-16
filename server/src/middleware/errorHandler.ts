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
  if (msg.includes('products_stok_check')) {
    return res.status(409).json({
      error: { code: 'INSUFFICIENT_STOCK', message: 'Stok produk tidak cukup untuk memproses pesanan ini.' },
    })
  }

  console.error('Unhandled API error:', err)
  return res.status(500).json({
    error: { code: 'INTERNAL_ERROR', message: 'Terjadi kesalahan pada server.' },
  })
}
