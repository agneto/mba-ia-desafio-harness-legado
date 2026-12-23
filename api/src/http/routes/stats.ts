import { Router } from 'express'
import type { Services } from '../../services'
import { asyncHandler } from '../errors'
import { requireRole, type Auth } from '../middlewares/auth'

export function statsRoutes({ stats }: Pick<Services, 'stats'>, auth: Auth) {
  const router = Router()

  router.get(
    '/',
    auth.requireAuth,
    requireRole('admin'),
    asyncHandler(async (_req, res) => {
      res.json(await stats.getStats())
    }),
  )

  return router
}
