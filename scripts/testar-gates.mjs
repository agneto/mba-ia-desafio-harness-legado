// Uso: node scripts/testar-gates.mjs [regra]   ex.: node scripts/testar-gates.mjs P1
// Aplica os exemplos de harness/violacoes/ com o mesmo roteiro do kit-gates/ e confere se os gates barram.
import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { raiz } from './lib/copia.mjs'

const pasta = fs.mkdtempSync(path.join(os.tmpdir(), 'balcao-violacoes-'))
fs.copyFileSync(path.join(raiz, 'kit-gates/verificar.sh'), path.join(pasta, 'verificar.sh'))
fs.cpSync(path.join(raiz, 'harness/violacoes'), path.join(pasta, 'violacoes'), { recursive: true })
const r = spawnSync('bash', [path.join(pasta, 'verificar.sh'), raiz, 'node scripts/gates.mjs', ...process.argv.slice(2)], { stdio: 'inherit' })
fs.rmSync(pasta, { recursive: true, force: true })
process.exitCode = r.status ?? 1
