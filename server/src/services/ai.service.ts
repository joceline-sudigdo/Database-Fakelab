import { AppError } from '../lib/errors'

const AI_URL = () => (process.env.AI_SERVICE_URL || 'http://localhost:8001').replace(/\/$/, '')
const AI_TOKEN = () => process.env.AI_INTERNAL_TOKEN || 'fakelab-dev-internal-ai-token'

export async function proxyToAiService(
  endpoint: string,
  options: { method?: string; body?: unknown; timeoutMs?: number } = {},
): Promise<{ status: number; body: unknown }> {
  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), options.timeoutMs ?? 30_000)

  try {
    const res = await fetch(`${AI_URL()}${endpoint}`, {
      method: options.method ?? 'GET',
      headers: {
        'Content-Type': 'application/json',
        'X-Internal-Token': AI_TOKEN(),
      },
      body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
      signal: controller.signal,
    })

    const data = await res.json().catch(() => ({
      error: { code: 'AI_INVALID_RESPONSE', message: 'Respons ai-service tidak valid.' },
    }))
    return { status: res.status, body: data }
  } catch (err) {
    const isAbort = err instanceof Error && err.name === 'AbortError'
    throw new AppError(
      503,
      'AI_SERVICE_UNAVAILABLE',
      isAbort
        ? 'Layanan AI membutuhkan waktu terlalu lama (> 30 detik). Silakan coba lagi.'
        : 'Layanan AI (ai-service) sedang tidak aktif atau tidak dapat dijangkau.',
    )
  } finally {
    clearTimeout(timeout)
  }
}
