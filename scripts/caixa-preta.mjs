// Uso: node scripts/caixa-preta.mjs
// Roda a suíte blackbox/ contra a API desta cópia, que precisa estar no ar.
import { spawnSync } from 'node:child_process'
import path from 'node:path'
import { lerEstado, raiz } from './lib/copia.mjs'
import { instalarDependencias } from './lib/dependencias.mjs'

const estado = lerEstado()
if (!estado) {
  console.error('Esta cópia ainda não subiu. Rode: node scripts/up.mjs')
  process.exit(1)
}
instalarDependencias(raiz, ['blackbox'])
const r = spawnSync('npm', ['test'], { cwd: path.join(raiz, 'blackbox'), stdio: 'inherit', env: { ...process.env, API_URL: estado.api } })
process.exitCode = r.status ?? 1
