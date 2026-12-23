import { Router } from 'express'
import type { Services } from '../../services'
import { asyncHandler } from '../errors'
import { currentUser, type Auth } from '../middlewares/auth'

export function authRoutes({ auth: authService }: Pick<Services, 'auth'>, auth: Auth) {
  const router = Router()

  router.post(
    '/register',
    asyncHandler(async (req, res) => {
      res.status(201).json(await authService.register(req.body))
    }),
  )

  router.post(
    '/login',
    asyncHandler(async (req, res) => {
      const user = await authService.login(req.body)
      res.json({ token: auth.signToken(user), user })
    }),
  )

  router.get(
    '/me',
    auth.requireAuth,
    asyncHandler(async (_req, res) => {
      res.json(await authService.getProfile(currentUser(res).id))
    }),
  )

  return router
}
