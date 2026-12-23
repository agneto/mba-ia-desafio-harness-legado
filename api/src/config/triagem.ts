import { z } from 'zod'
import { lerVariaveis } from './variaveis'

export const triagem = lerVariaveis({
  TRIAGE_INTERVAL_MS: z.coerce.number().int().positive().default(2000),
})
