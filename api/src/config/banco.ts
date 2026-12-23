import { z } from 'zod'
import { lerVariaveis } from './variaveis'

export const banco = lerVariaveis({
  DATABASE_URL: z.string().min(1),
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
})
