import type { Stats } from '../domain/stats'
import type { StatsRepository } from '../repositories/stats-repository'

export class StatsService {
  constructor(private stats: StatsRepository) {}

  async getStats(): Promise<Stats> {
    const [statusRows, categoryRows, priorityRows] = await Promise.all([
      this.stats.countByStatus(),
      this.stats.countByCategory(),
      this.stats.countByPriority(),
    ])

    const byStatus: Stats['byStatus'] = { open: 0, in_progress: 0, resolved: 0 }
    for (const row of statusRows) byStatus[row.key] = row.total

    const byCategory: Stats['byCategory'] = { billing: 0, technical: 0, account: 0, other: 0, untriaged: 0 }
    for (const row of categoryRows) byCategory[row.key ?? 'untriaged'] = row.total

    const byPriority: Stats['byPriority'] = { low: 0, medium: 0, high: 0, urgent: 0, untriaged: 0 }
    for (const row of priorityRows) byPriority[row.key ?? 'untriaged'] = row.total

    return { byStatus, byCategory, byPriority }
  }
}
