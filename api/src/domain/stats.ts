import type { TicketCategory, TicketPriority, TicketStatus } from './ticket'

export interface Stats {
  byStatus: Record<TicketStatus, number>
  byCategory: Record<TicketCategory | 'untriaged', number>
  byPriority: Record<TicketPriority | 'untriaged', number>
}
