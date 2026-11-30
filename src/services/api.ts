export const API_BASE_URL: string = process.env.NEXT_PUBLIC_API_BASE_URL ?? ''

/** MOCK: mensimulasikan latensi jaringan. Ganti dengan fetch(API_BASE_URL + path) saat backend siap. */
export const delay = (ms = 350) => new Promise<void>((r) => setTimeout(r, ms))

export async function mockRequest<T>(produce: () => T, ms?: number): Promise<T> {
  await delay(ms)
  return structuredClone(produce())
}

export class ApiError extends Error {
  constructor(message: string, public status = 400) { super(message) }
}
