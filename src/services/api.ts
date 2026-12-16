export const API_BASE_URL: string = process.env.NEXT_PUBLIC_API_BASE_URL || '/api'

/** MOCK: mensimulasikan latensi jaringan. Ganti dengan fetch(API_BASE_URL + path) saat backend siap. */
export const delay = (ms = 350) => new Promise<void>((r) => setTimeout(r, ms))

export async function mockRequest<T>(produce: () => T, ms?: number): Promise<T> {
  await delay(ms)
  return structuredClone(produce())
}

export class ApiError extends Error {
  constructor(message: string, public status = 400) { super(message) }
}

export async function apiFetch<T>(path: string, init: RequestInit = {}): Promise<T> {
  const base = API_BASE_URL.replace(/\/+$/, '')
  const url = `${base}${path.startsWith('/') ? path : `/${path}`}`
  const headers = new Headers(init.headers)
  if (init.body && !(init.body instanceof FormData) && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json')
  }
  const res = await fetch(url, { ...init, headers, credentials: 'include' })
  const json = await res.json().catch(() => null)
  if (!res.ok) {
    const msg = json?.error?.message || json?.message || `Permintaan gagal (${res.status}).`
    throw new ApiError(msg, res.status)
  }
  return (json?.data ?? json) as T
}
