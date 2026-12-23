import { AppError } from '../domain/errors'
import type { CurrentUser } from '../domain/user'
import { suggestReply } from '../integrations/ai-client'
import type { UserRepository } from '../repositories/user-repository'
import type { TicketService } from './ticket-service'

export class SuggestionService {
  constructor(
    private tickets: Pick<TicketService, 'getById'>,
    private users: Pick<UserRepository, 'findById'>,
  ) {}

  async suggest(user: CurrentUser, ticketId: string) {
    if (user.role === 'customer') {
      throw new AppError('forbidden', 'Só atendentes e admins podem pedir sugestão')
    }
    const ticket = await this.tickets.getById(user, ticketId)
    const customer = await this.users.findById(ticket.customerId)
    return suggestReply({
      customerName: customer ? customer.name : 'cliente',
      title: ticket.title,
      description: ticket.description,
    })
  }
}
