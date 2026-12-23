import type { NextFunction, Request, Response } from 'express'
import jwt from 'jsonwebtoken'
import type { CurrentUser, Role } from '../../domain/user'

interface TokenPayload {
  sub: string
  role: Role
}

export type Auth = ReturnType<typeof createAuth>

export function createAuth(secret: string) {
  return {
    signToken(user: CurrentUser) {
      return jwt.sign({ sub: user.id, role: user.role }, secret, { expiresIn: '8h' })
    },

    requireAuth(req: Request, res: Response, next: NextFunction) {
      const header = req.headers.authorization
      if (!header || !header.startsWith('Bearer ')) {
        return res.status(401).json({ error: 'unauthorized', message: 'Token ausente' })
      }
      try {
        const payload = jwt.verify(header.slice(7), secret) as unknown as TokenPayload
        const user: CurrentUser = { id: payload.sub, role: payload.role }
        res.locals.user = user
        next()
      } catch {
        return res.status(401).json({ error: 'unauthorized', message: 'Token inválido' })
      }
    },
  }
}

/** O usuário que o requireAuth guardou nesta requisição. */
export function currentUser(res: Response): CurrentUser {
  return res.locals.user
}

export function requireRole(...roles: Role[]) {
  return (_req: Request, res: Response, next: NextFunction) => {
    if (!roles.includes(currentUser(res).role)) {
      return res.status(403).json({ error: 'forbidden', message: 'Sem permissão' })
    }
    next()
  }
}
