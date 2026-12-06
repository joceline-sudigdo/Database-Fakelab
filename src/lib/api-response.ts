import { NextResponse } from 'next/server'
import { HttpError } from './auth'

export function ok<T>(data: T, status = 200) {
  return NextResponse.json(data, { status })
}

export function fail(message: string, status = 400) {
  return NextResponse.json({ error: message }, { status })
}

export function handleApiError(err: unknown) {
  if (err instanceof HttpError) {
    return fail(err.message, err.status)
  }
  if (err instanceof SyntaxError) {
    return fail('Format JSON tidak valid.', 400)
  }
  console.error('API error:', err)
  return fail('Terjadi kesalahan pada server.', 500)
}
