// Chamado por .githooks/pre-commit. Roda os gates sobre o que VAI no commit, e não sobre a pasta de
// trabalho: assim um erro adicionado e já corrigido em disco não passa, nem um rascunho atrapalha.
import { execFileSync, spawnSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { raiz } from './lib/copia.mjs'
import { instalarDependencias } from './lib/dependencias.mjs'

const PACOTES = ['harness', 'api', 'web']
const foto = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'balcao-commit-')))
try {
  // Usa o índice que o Git passou ao hook (com "git commit <arquivo>" ele é temporário).
  execFileSync('git', ['checkout-index', '--all', `--prefix=${foto}/`], { cwd: raiz })
  instalarDependencias(raiz, PACOTES)
  for (const pacote of PACOTES) fs.symlinkSync(path.join(raiz, pacote, 'node_modules'), path.join(foto, pacote, 'node_modules'))
  const env = Object.fromEntries(Object.entries(process.env).filter(([nome]) => !nome.startsWith('GIT_')))
  const r = spawnSync('node', [path.join(foto, 'scripts/gates.mjs'), ...process.argv.slice(2)], { cwd: foto, stdio: 'inherit', env })
  if (r.status !== 0) {
    console.error('\nCommit bloqueado pelos gates. Corrija as violações acima, adicione com git add e tente de novo.')
    process.exitCode = 1
  }
} catch (e) {
  console.error(`Commit bloqueado: o hook não conseguiu rodar os gates. ${e.message}`)
  process.exitCode = 1
} finally {
  fs.rmSync(foto, { recursive: true, force: true })
}
