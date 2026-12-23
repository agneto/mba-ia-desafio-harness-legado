import { attachmentRepository } from '../repositories/attachment-repository'
import { healthRepository } from '../repositories/health-repository'
import { replyRepository } from '../repositories/reply-repository'
import { statsRepository } from '../repositories/stats-repository'
import { ticketRepository } from '../repositories/ticket-repository'
import { userRepository } from '../repositories/user-repository'
import { AttachmentService } from './attachment-service'
import { AuthService } from './auth-service'
import { HealthService } from './health-service'
import { StatsService } from './stats-service'
import { SuggestionService } from './suggestion-service'
import { TicketService } from './ticket-service'

/** Ponto de composição: o único lugar que liga serviços a repositórios. */
export function createServices(options: { uploadDir: string }) {
  const tickets = new TicketService(ticketRepository, replyRepository)
  return {
    attachments: new AttachmentService(attachmentRepository, tickets, options.uploadDir),
    auth: new AuthService(userRepository),
    health: new HealthService(healthRepository),
    stats: new StatsService(statsRepository),
    suggestions: new SuggestionService(tickets, userRepository),
    tickets,
  }
}

export type Services = ReturnType<typeof createServices>
