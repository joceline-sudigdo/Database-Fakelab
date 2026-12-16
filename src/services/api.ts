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
  const ctrl = new AbortController()
  const timer = setTimeout(() => ctrl.abort(), 20000)
  let res: Response
  try {
    res = await fetch(url, { ...init, headers, credentials: 'include', signal: init.signal ?? ctrl.signal })
  } catch (err) {
    if (err instanceof Error && err.name === 'AbortError') {
      throw new ApiError('Permintaan terlalu lama (timeout). Klik Coba lagi.', 408)
    }
    throw new ApiError('Tidak dapat terhubung ke server.', 0)
  } finally {
    clearTimeout(timer)
  }
  const json = await res.json().catch(() => null)
  if (!res.ok) {
    const msg = json?.error?.message || json?.message || `Permintaan gagal (${res.status}).`
    throw new ApiError(msg, res.status)
  }
  return (json?.data ?? json) as T
}
