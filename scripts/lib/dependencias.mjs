import { spawnSync } from 'node:child_process'
import crypto from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'

/** Instala com npm ci só quando o package-lock.json mudou desde a última instalação. */
export function instalarDependencias(raiz, pacotes) {
  for (const pacote of pacotes) {
    const pasta = path.join(raiz, pacote)
    const marca = path.join(pasta, 'node_modules', '.balcao-lock')
    const hash = crypto.createHash('sha256').update(fs.readFileSync(path.join(pasta, 'package-lock.json'))).digest('hex')
    if (fs.existsSync(marca) && fs.readFileSync(marca, 'utf8') === hash) continue
    console.log(`Instalando dependências de ${pacote}/ ...`)
    // npm ci respeita o lockfile como está; --include=dev protege de NODE_ENV=production no shell.
    const r = spawnSync('npm', ['ci', '--include=dev', '--no-audit', '--no-fund'], { cwd: pasta, encoding: 'utf8' })
    if (r.status !== 0) throw new Error(`npm ci falhou em ${pacote}/:\n${r.stdout}${r.stderr}`)
    fs.writeFileSync(marca, hash)
  }
}
