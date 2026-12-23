// Uso: node scripts/integracao.mjs
// Roda api/test/integration no banco balcao_test do Postgres desta cópia, que precisa estar no ar.
import { spawnSync } from 'node:child_process'
import path from 'node:path'
import { compose, lerEstado, raiz, urlDoBanco } from './lib/copia.mjs'

const estado = lerEstado()
if (!estado) {
  console.error('Esta cópia ainda não subiu. Rode: node scripts/up.mjs')
  process.exit(1)
}
try {
  const psql = (sql) => compose(['exec', '-T', 'db', 'psql', '-U', 'balcao', '-tAc', sql], estado.portas)
  if (!psql("SELECT 1 FROM pg_database WHERE datname = 'balcao_test'").trim()) psql('CREATE DATABASE balcao_test')
  const env = { ...process.env, DATABASE_URL: urlDoBanco(estado.portas, 'balcao_test') }
  for (const roteiro of ['migrate', 'test:integration']) {
    const r = spawnSync('npm', ['run', roteiro], { cwd: path.join(raiz, 'api'), stdio: 'inherit', env })
    if (r.status !== 0) throw new Error(`npm run ${roteiro} falhou`)
  }
} catch (e) {
  console.error(e.message)
  process.exitCode = 1
}
