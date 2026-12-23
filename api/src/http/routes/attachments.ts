import { Router } from 'express'
import type { Services } from '../../services'
import { asyncHandler } from '../errors'
import { currentUser, type Auth } from '../middlewares/auth'

export function attachmentRoutes({ attachments }: Pick<Services, 'attachments'>, auth: Auth) {
  const router = Router()

  router.get(
    '/:id/download',
    auth.requireAuth,
    asyncHandler(async (req, res) => {
      const { attachment, filePath } = await attachments.getForDownload(currentUser(res), req.params.id)
      const asciiName = attachment.originalName.replace(/[^\x20-\x7e]/g, '_').replace(/"/g, '')
      res.setHeader('Content-Type', attachment.mimeType)
      res.setHeader(
        'Content-Disposition',
        `attachment; filename="${asciiName}"; filename*=UTF-8''${encodeURIComponent(attachment.originalName)}`,
      )
      // Sem dotfiles: 'allow', o Express responde 404 se qualquer pasta do caminho começar com ponto.
      res.sendFile(filePath, { dotfiles: 'allow' })
    }),
  )

  return router
}
