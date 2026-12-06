export const API_BASE_URL: string = '/api'

export class ApiError extends Error {
  constructor(
    message: string,
    public status = 400,
  ) {
    super(message)
  }
}

export async function apiRequest<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${API_BASE_URL}${path}`, {
    ...init,
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      ...(init?.headers ?? {}),
    },
  })

  const data = await res.json().catch(() => null)
  if (!res.ok) {
    const msg = (data && typeof data.error === 'string' ? data.error : null) || 'Terjadi kesalahan pada server.'
    throw new ApiError(msg, res.status)
  }
  return data as T
}
