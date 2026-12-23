import { Router } from 'express'
import type { Services } from '../../services'

export function healthRoutes({ health }: Pick<Services, 'health'>) {
  const router = Router()

  router.get('/', async (_req, res) => {
    try {
      await health.check()
      res.json({ status: 'ok', db: 'ok' })
    } catch (err) {
      console.log('health: banco fora', err)
      res.status(503).json({ error: 'db_unavailable', message: 'Banco de dados não responde' })
    }
  })

  return router
}
