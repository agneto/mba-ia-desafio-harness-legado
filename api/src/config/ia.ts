import { z } from 'zod'
import { lerVariaveis } from './variaveis'

// O padrão é o modo fake; só o valor exato "openai" liga a IA real.
export const ia = lerVariaveis({
  AI_MODE: z.string().default('fake'),
  OPENAI_API_KEY: z.string().optional(),
})
