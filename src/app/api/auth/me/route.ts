import { getSessionUser } from '@/lib/auth'
import { handleApiError, ok } from '@/lib/api-response'

export async function GET() {
  try {
    const user = await getSessionUser()
    return ok({ user })
  } catch (err) {
    return handleApiError(err)
  }
}
