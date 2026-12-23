import cors from 'cors'
import express from 'express'
import type { Services } from '../services'
import { errorHandler, notFoundHandler } from './errors'
import { createAuth } from './middlewares/auth'
import { attachmentRoutes } from './routes/attachments'
import { authRoutes } from './routes/auth'
import { healthRoutes } from './routes/health'
import { statsRoutes } from './routes/stats'
import { ticketRoutes } from './routes/tickets'

export function createApp(services: Services, options: { webOrigin: string; jwtSecret: string }) {
  const app = express()
  const auth = createAuth(options.jwtSecret)

  app.use(cors({ origin: options.webOrigin }))
  app.use(express.json())

  app.use('/api/health', healthRoutes(services))
  app.use('/api/auth', authRoutes(services, auth))
  app.use('/api/tickets', ticketRoutes(services, auth))
  app.use('/api/attachments', attachmentRoutes(services, auth))
  app.use('/api/stats', statsRoutes(services, auth))

  app.use(notFoundHandler)
  app.use(errorHandler)

  return app
}
