import { z } from 'zod'

/** Valida só as variáveis pedidas: quem não usa o banco não precisa de DATABASE_URL. */
export function lerVariaveis<T extends z.ZodRawShape>(formato: T) {
  const lidas = z.object(formato).safeParse(process.env)
  if (!lidas.success) {
    const nomes = lidas.error.issues.map((i) => i.path.join('.')).join(', ')
    throw new Error(`Configuração ausente ou inválida: ${nomes}. Suba o ambiente com "node scripts/up.mjs", na raiz.`)
  }
  return lidas.data
}
