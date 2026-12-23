import { describe, expect, it } from 'vitest'
import { StatsService } from './stats-service'

describe('StatsService', () => {
  it('completa com zero o que não apareceu e soma o nulo em untriaged', async () => {
    const service = new StatsService({
      countByStatus: async () => [{ key: 'open', total: 3 }],
      countByCategory: async () => [
        { key: 'billing', total: 1 },
        { key: null, total: 2 },
      ],
      countByPriority: async () => [{ key: null, total: 3 }],
    })
    expect(await service.getStats()).toEqual({
      byStatus: { open: 3, in_progress: 0, resolved: 0 },
      byCategory: { billing: 1, technical: 0, account: 0, other: 0, untriaged: 2 },
      byPriority: { low: 0, medium: 0, high: 0, urgent: 0, untriaged: 3 },
    })
  })
})
