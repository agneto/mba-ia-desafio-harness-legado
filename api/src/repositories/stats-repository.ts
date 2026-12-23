import { prisma } from './prisma'
import type { TicketCategory, TicketPriority, TicketStatus } from '../domain/ticket'

export interface StatsRepository {
  countByStatus(): Promise<{ key: TicketStatus; total: number }[]>
  countByCategory(): Promise<{ key: TicketCategory | null; total: number }[]>
  countByPriority(): Promise<{ key: TicketPriority | null; total: number }[]>
}

export const statsRepository: StatsRepository = {
  async countByStatus() {
    const rows = await prisma.ticket.groupBy({ by: ['status'], _count: { _all: true } })
    return rows.map((row) => ({ key: row.status, total: row._count._all }))
  },
  async countByCategory() {
    const rows = await prisma.ticket.groupBy({ by: ['category'], _count: { _all: true } })
    return rows.map((row) => ({ key: row.category, total: row._count._all }))
  },
  async countByPriority() {
    const rows = await prisma.ticket.groupBy({ by: ['priority'], _count: { _all: true } })
    return rows.map((row) => ({ key: row.priority, total: row._count._all }))
  },
}
