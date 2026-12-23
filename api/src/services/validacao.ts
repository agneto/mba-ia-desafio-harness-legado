import type { z } from 'zod'
import { AppError } from '../domain/errors'

/** Valida o corpo recebido e devolve os dados já tipados; o primeiro problema vira a mensagem. */
export function validar<T extends z.ZodType>(schema: T, input: unknown): z.output<T> {
  const parsed = schema.safeParse(input)
  if (!parsed.success) throw new AppError('validation_error', parsed.error.issues[0].message)
  return parsed.data
}
