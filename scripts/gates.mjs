// Uso: node scripts/gates.mjs [regras...]   ex.: node scripts/gates.mjs G1 G2
// Roda todas as verificações, sem parar na primeira falha, e termina com uma linha por violação.
import { spawn } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { instalarDependencias } from './lib/dependencias.mjs'

const raiz = fs.realpathSync(path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'))
const bin = (pacote, nome) => path.join(raiz, pacote, 'node_modules/.bin', nome)
const relativo = (arquivo) => path.relative(raiz, path.resolve(raiz, arquivo)).split(path.sep).join('/')

function rodar(comando, args, cwd = raiz) {
  return new Promise((ok) => {
    const p = spawn(comando, args, { cwd, stdio: ['ignore', 'pipe', 'pipe'], env: { ...process.env, NO_COLOR: '1', FORCE_COLOR: '0' } })
    let saida = ''
    let erro = ''
    p.stdout.on('data', (d) => (saida += d))
    p.stderr.on('data', (d) => (erro += d))
    p.on('error', (e) => ok({ codigo: 1, saida, erro: String(e) }))
    p.on('close', (codigo) => ok({ codigo, saida, erro }))
  })
}

/** Ferramenta que falha sem apontar arquivo também reprova: nunca some em silêncio. */
function comRede(id, pasta, r, linhas) {
  if (r.codigo === 0 || linhas.length) return linhas
  return [{ id, arquivo: `${pasta}/`, detalhe: `a ferramenta falhou sem apontar arquivo: ${(r.erro || r.saida).trim().split('\n').slice(0, 3).join(' | ')}` }]
}

async function tipos(pacote) {
  const r = await rodar(bin(pacote, 'tsc'), ['--noEmit', '--pretty', 'false', '-p', '.'], path.join(raiz, pacote))
  const linhas = [...r.saida.matchAll(/^(\S.*?)\((\d+),\d+\): error (TS\d+: .*)$/gm)].map((m) => ({
    id: 'G1',
    arquivo: relativo(path.join(pacote, m[1])),
    detalhe: `linha ${m[2]}: ${m[3]}`,
  }))
  return comRede('G1', pacote, r, linhas)
}

async function lint() {
  const r = await rodar(bin('harness', 'eslint'), ['--config', 'harness/eslint.config.mjs', '--max-warnings', '0', '--format', 'json', 'api', 'web'])
  let arquivos = []
  try {
    arquivos = JSON.parse(r.saida)
  } catch {
    // comRede acusa a falha
  }
  const linhas = arquivos.flatMap((a) =>
    a.messages.map((m) => ({ id: 'G2', arquivo: relativo(a.filePath), detalhe: `linha ${m.line ?? 1}: ${m.message} (${m.ruleId ?? 'eslint'})` })),
  )
  return comRede('G2', 'api', r, linhas)
}

async function testes() {
  const pasta = fs.mkdtempSync(path.join(os.tmpdir(), 'balcao-gates-'))
  const relatorio = path.join(pasta, 'vitest.json')
  const r = await rodar(bin('api', 'vitest'), ['run', '--allowOnly=false', '--reporter=default', '--reporter=json', `--outputFile.json=${relatorio}`], path.join(raiz, 'api'))
  const linhas = []
  if (fs.existsSync(relatorio)) {
    for (const arquivo of JSON.parse(fs.readFileSync(relatorio, 'utf8')).testResults) {
      const nome = relativo(arquivo.name)
      const falhos = arquivo.assertionResults.filter((t) => t.status === 'failed')
      for (const t of falhos) linhas.push({ id: 'G3', arquivo: nome, detalhe: `${t.fullName.trim()}: ${(t.failureMessages[0] ?? '').split('\n')[0]}` })
      if (arquivo.status === 'failed' && !falhos.length) linhas.push({ id: 'G3', arquivo: nome, detalhe: (arquivo.message || 'o arquivo de teste não rodou').split('\n')[0] })
    }
  }
  fs.rmSync(pasta, { recursive: true, force: true })
  // Erro solto (promessa ou timer) reprova a execução sem reprovar teste nenhum; o arquivo só sai no texto.
  for (const nome of new Set([...`${r.saida}${r.erro}`.matchAll(/originated in "([^"]+)" test file/g)].map((m) => m[1]))) {
    linhas.push({ id: 'G3', arquivo: relativo(path.join('api', nome)), detalhe: 'erro não tratado durante o teste' })
  }
  return comRede('G3', 'api', r, linhas)
}

const TIPOS_DO_KNIP = {
  files: 'arquivo sem uso',
  dependencies: 'dependência sem uso',
  devDependencies: 'dependência de desenvolvimento sem uso',
  optionalPeerDependencies: 'dependência opcional não declarada',
  unlisted: 'dependência usada e não declarada',
  binaries: 'binário usado e não declarado',
  unresolved: 'import que não resolve',
  exports: 'export sem uso',
  nsExports: 'export sem uso',
  types: 'tipo exportado sem uso',
  nsTypes: 'tipo exportado sem uso',
  enumMembers: 'membro de enum sem uso',
  duplicates: 'export duplicado',
}

async function codigoMorto(pacote) {
  const r = await rodar(bin('harness', 'knip'), ['--directory', path.join(raiz, pacote), '--config', path.join(raiz, `harness/knip.${pacote}.json`), '--reporter', 'json', '--no-progress'])
  const linhas = []
  try {
    for (const item of JSON.parse(r.saida).issues) {
      for (const [tipo, texto] of Object.entries(TIPOS_DO_KNIP)) {
        for (const achado of item[tipo] ?? []) {
          const nomes = [achado].flat().map((a) => a.name).join(', ')
          linhas.push({ id: 'G10', arquivo: relativo(path.join(pacote, item.file)), detalhe: tipo === 'files' ? texto : `${texto}: ${nomes}` })
        }
      }
    }
  } catch {
    // comRede acusa a falha
  }
  return comRede('G10', pacote, r, linhas)
}

const VERIFICACOES = [
  { nome: 'tipos da API', regras: ['G1'], rodar: () => tipos('api') },
  { nome: 'tipos do front', regras: ['G1'], rodar: () => tipos('web') },
  { nome: 'lint', regras: ['G2'], rodar: lint },
  { nome: 'testes unitários', regras: ['G3'], rodar: testes },
  { nome: 'fronteiras', regras: ['G4', 'G5', 'G6', 'G7', 'G8', 'G9', 'G10', 'P1', 'P2'], rodar: async () => (await import('../harness/regras.mjs')).verificarRegras(raiz) },
  { nome: 'código morto da API', regras: ['G10'], rodar: () => codigoMorto('api') },
  { nome: 'código morto do front', regras: ['G10'], rodar: () => codigoMorto('web') },
  { nome: 'documentação', regras: ['P3'], rodar: async () => (await import('../harness/documentos.mjs')).verificarDocumentos(raiz) },
]

const todas = [...new Set(VERIFICACOES.flatMap((v) => v.regras))]
const pedidas = process.argv.slice(2)
const desconhecidas = pedidas.filter((p) => !todas.includes(p))
if (desconhecidas.length) {
  console.error(`Regra desconhecida: ${desconhecidas.join(', ')}. Use: ${todas.join(' ')}`)
  process.exit(2)
}
const vale = (id) => !pedidas.length || pedidas.includes(id)

try {
  instalarDependencias(raiz, ['harness', 'api', 'web'])
} catch (e) {
  console.error(e.message)
  process.exit(2)
}

const resultados = await Promise.all(
  VERIFICACOES.filter((v) => v.regras.some(vale)).map(async (v) => {
    const inicio = Date.now()
    let linhas
    try {
      linhas = (await v.rodar()).filter((l) => vale(l.id))
    } catch (e) {
      linhas = [{ id: v.regras.find(vale), arquivo: 'scripts/gates.mjs', detalhe: `a verificação "${v.nome}" quebrou: ${e.message.split('\n')[0]}` }]
    }
    console.log(`${linhas.length ? 'FALHOU' : 'ok    '} ${v.nome} (${((Date.now() - inicio) / 1000).toFixed(1)}s)`)
    return linhas
  }),
)

const violacoes = resultados.flat().sort((a, b) => todas.indexOf(a.id) - todas.indexOf(b.id) || a.arquivo.localeCompare(b.arquivo))
if (!violacoes.length) {
  console.log('\nGates: OK')
} else {
  console.log(`\nGates: ${violacoes.length} violação(ões)`)
  for (const v of violacoes) console.log(`${v.id} ${v.arquivo} - ${v.detalhe.replace(/\s+/g, ' ')}`)
}
process.exitCode = violacoes.length ? 1 : 0
