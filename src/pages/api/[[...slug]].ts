import type { NextApiRequest, NextApiResponse } from 'next'
import { createApp } from '../../../server/src/app'

const app = createApp()

export const config = {
  api: {
    bodyParser: false,
    externalResolver: true,
  },
}

export default function handler(req: NextApiRequest, res: NextApiResponse) {
  return app(
    req as unknown as Parameters<typeof app>[0],
    res as unknown as Parameters<typeof app>[1]
  )
}
