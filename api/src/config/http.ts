import { z } from 'zod'
import { lerVariaveis } from './variaveis'

// Sem valor padrão de propósito: endereço padrão é endereço dividido entre cópias.
export const http = lerVariaveis({
  PORT: z.coerce.number().int().positive(),
  WEB_ORIGIN: z.string().min(1),
  UPLOAD_DIR: z.string().min(1),
  JWT_SECRET: z.string().min(1),
})
