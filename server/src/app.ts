import express from 'express'
import cors from 'cors'
import cookieParser from 'cookie-parser'
import swaggerUi from 'swagger-ui-express'
import authRoutes from './routes/auth.routes'
import catalogRoutes from './routes/catalog.routes'
import ordersRoutes from './routes/orders.routes'
import adminRoutes from './routes/admin.routes'
import ownerRoutes from './routes/owner.routes'
import { adminPaymentRouter, customerPaymentRouter, ownerPaymentRouter } from './routes/payment.routes'
import { adminStockRouter, ownerStockRouter } from './routes/stock.routes'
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
  // Modul payment + stok (role C) dipasang lebih dulu: endpoint yang sama di router lama tidak lagi dipakai.
  app.use('/api', customerPaymentRouter)
  app.use('/api/admin', adminPaymentRouter, adminStockRouter)
  app.use('/api/owner', ownerPaymentRouter, ownerStockRouter)
  app.use('/api', catalogRoutes)
  app.use('/api/orders', ordersRoutes)
  app.use('/api/admin', adminRoutes)
  app.use('/api/owner', ownerRoutes)

  app.use((_req, res) => {
    res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Endpoint tidak ditemukan.' } })
  })

  app.use(errorHandler)
  return app
}
