// Sem valor padrão de propósito: um front sem endereço falaria com a API de outra cópia.
const apiUrl: string | undefined = import.meta.env.VITE_API_URL
if (!apiUrl) throw new Error('VITE_API_URL não definida. Suba o ambiente com "node scripts/up.mjs", na raiz.')

export const API_URL = apiUrl
