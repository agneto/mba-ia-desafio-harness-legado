// Uso: node scripts/up.mjs
// Deixa API, worker e front desta cópia no ar, com banco migrado e seed. Pode rodar de novo a qualquer hora.
import { spawn, spawnSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import {
  compose, escolherPortas, estaVivo, gravarEstado, lerEstado, pararProcessos, pastaDeAnexos, pastaDeLogs, projeto, raiz, urlDoBanco,
} from './lib/copia.mjs'
import { instalarDependencias } from './lib/dependencias.mjs'

const PRAZO_MS = 60_000

function npm(roteiro, env) {
  const r = spawnSync('npm', ['run', '--silent', roteiro], { cwd: path.join(raiz, 'api'), encoding: 'utf8', env })
  if (r.status !== 0) throw new Error(`npm run ${roteiro} falhou em api/:\n${r.stdout}${r.stderr}`)
}

function iniciar(nome, pacote, binario, args, env) {
  const log = fs.openSync(path.join(pastaDeLogs, `${nome}.log`), 'w')
  // detached cria um grupo de processos: a descida encerra o grupo, com os filhos do watch.
  const p = spawn(path.join(raiz, pacote, 'node_modules/.bin', binario), args, {
    cwd: path.join(raiz, pacote), env, detached: true, stdio: ['ignore', log, log],
  })
  p.on('error', () => {})
  p.unref()
  fs.closeSync(log)
  return p.pid
}

async function esperar(nome, grupo, pronto) {
  const arquivo = path.join(pastaDeLogs, `${nome}.log`)
  const limite = Date.now() + PRAZO_MS
  while (Date.now() < limite && grupo && estaVivo(grupo)) {
    if (await pronto(fs.readFileSync(arquivo, 'utf8'))) return
    await new Promise((ok) => setTimeout(ok, 250))
  }
  throw new Error(`${nome} não ficou no ar. Fim de ${arquivo}:\n${fs.readFileSync(arquivo, 'utf8').split('\n').slice(-20).join('\n')}`)
}

const responde = (url) => fetch(url, { signal: AbortSignal.timeout(2000) }).then((r) => r.ok, () => false)

async function subir() {
  const [maior, menor] = process.versions.node.split('.').map(Number)
  if (maior < 22 || (maior === 22 && menor < 13)) throw new Error(`Node ${process.versions.node} é antigo demais: use o 22.13 ou mais novo.`)

  // O hook vale para o clone e todas as worktrees: core.hooksPath é relativo a cada uma.
  spawnSync('git', ['config', 'core.hooksPath', '.githooks'], { cwd: raiz })
  instalarDependencias(raiz, ['api', 'web', 'harness'])

  const anterior = lerEstado()
  if (await pararProcessos(anterior?.processos)) console.log('Esta cópia já estava no ar: reiniciando.')
  if (anterior) compose(['stop'], anterior.portas)
  const portas = await escolherPortas(anterior?.portas)
  const api = `http://localhost:${portas.api}`
  const web = `http://localhost:${portas.web}`
  gravarEstado({ projeto, api, web, banco: urlDoBanco(portas), anexos: pastaDeAnexos, portas, processos: {} })
  fs.mkdirSync(pastaDeAnexos, { recursive: true })
  fs.mkdirSync(pastaDeLogs, { recursive: true })

  // Ambiente completo e explícito: nada do shell nem de um .env antigo decide endereço.
  const env = {
    ...process.env,
    NODE_ENV: 'development',
    DATABASE_URL: urlDoBanco(portas),
    PORT: String(portas.api),
    WEB_ORIGIN: web,
    VITE_API_URL: api,
    UPLOAD_DIR: pastaDeAnexos,
    JWT_SECRET: `dev-${projeto}`,
    TRIAGE_INTERVAL_MS: '2000',
    AI_MODE: process.env.AI_MODE || 'fake',
  }

  console.log('Subindo o banco ...')
  compose(['up', '-d', '--wait'], portas)
  console.log('Migrando e carregando a seed ...')
  npm('generate', env)
  npm('migrate', env)
  npm('seed', env)

  console.log('Subindo API, worker e front ...')
  const processos = {
    api: iniciar('api', 'api', 'tsx', ['watch', 'src/main.ts'], env),
    worker: iniciar('worker', 'api', 'tsx', ['watch', 'src/jobs/triage-worker.ts'], env),
    web: iniciar('web', 'web', 'vite', ['--port', String(portas.web)], env),
  }
  gravarEstado({ projeto, api, web, banco: urlDoBanco(portas), anexos: pastaDeAnexos, portas, processos })
  try {
    await Promise.all([
      // O log prova que quem responde é a API desta cópia, e não outro programa na mesma porta.
      esperar('api', processos.api, (log) => log.includes('API rodando') && responde(`${api}/api/health`)),
      esperar('worker', processos.worker, (log) => log.includes('worker de triagem rodando')),
      esperar('web', processos.web, (log) => log.includes('ready in') && responde(web)),
    ])
  } catch (e) {
    await pararProcessos(processos)
    throw e
  }

  console.log(`
Balcão no ar (${raiz})
  Front:    ${web}
  API:      ${api}
  Banco:    ${urlDoBanco(portas)}
  Anexos:   ${pastaDeAnexos}
  Logs:     ${pastaDeLogs}
  Projeto:  ${projeto}

Derrubar: node scripts/down.mjs    Gates: node scripts/gates.mjs`)
}

subir().catch((e) => {
  console.error(`\nA subida falhou: ${e.message}`)
  process.exitCode = 1
})
