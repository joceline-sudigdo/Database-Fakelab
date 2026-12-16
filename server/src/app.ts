import express from 'express'
import cors from 'cors'
import cookieParser from 'cookie-parser'
import swaggerUi from 'swagger-ui-express'
import authRoutes from './routes/auth.routes'
import catalogRoutes from './routes/catalog.routes'
import ordersRoutes from './routes/orders.routes'
import adminRoutes from './routes/admin.routes'
import paymentsRoutes from './routes/payments.routes'
import stockRoutes from './routes/stock.routes'
import ownerRoutes from './routes/owner.routes'
import { swaggerSpec } from './swagger'
import { errorHandler } from './middleware/errorHandler'
import { UPLOAD_DIR } from './middleware/upload'

export function createApp() {
  const app = express()

  const corsOrigin = process.env.CORS_ORIGIN || (process.env.VERCEL ? true : 'http://localhost:3000')
  app.use(cors({ origin: corsOrigin, credentials: true }))
  app.use(express.json({ limit: '5mb' }))
  app.use(cookieParser())
  app.use('/uploads', express.static(UPLOAD_DIR))

  app.get('/api/health', (_req, res) => {
    res.json({ data: { status: 'ok', service: 'fakelab-server' } })
  })

  app.use('/api/docs', swaggerUi.serve, swaggerUi.setup(swaggerSpec))
  app.use('/api/auth', authRoutes)
  app.use('/api', catalogRoutes)
  app.use('/api/orders', ordersRoutes)
  app.use('/api/admin', adminRoutes)
  app.use('/api/admin', paymentsRoutes)
  app.use('/api/admin', stockRoutes)
  app.use('/api/owner', ownerRoutes)

  app.use((_req, res) => {
    res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Endpoint tidak ditemukan.' } })
  })

  app.use(errorHandler)
  return app
}
