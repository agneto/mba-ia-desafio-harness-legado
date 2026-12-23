// Tudo que identifica ESTA cópia do repositório: nome, portas, banco, anexos e processos.
import { spawnSync } from 'node:child_process'
import crypto from 'node:crypto'
import fs from 'node:fs'
import net from 'node:net'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

export const raiz = fs.realpathSync(path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..'))
export const pastaLocal = path.join(raiz, '.balcao')
export const pastaDeAnexos = path.join(pastaLocal, 'anexos')
export const pastaDeLogs = path.join(pastaLocal, 'logs')
const arquivoDeEstado = path.join(pastaLocal, 'ambiente.json')

const hash = crypto.createHash('sha256').update(raiz).digest('hex')
const apelido = path.basename(raiz).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 30) || 'copia'
/** Nome do projeto Docker: sai do caminho da pasta, então duas cópias nunca coincidem. */
export const projeto = `balcao-${apelido}-${hash.slice(0, 8)}`

export function lerEstado() {
  if (!fs.existsSync(arquivoDeEstado)) return undefined
  const estado = JSON.parse(fs.readFileSync(arquivoDeEstado, 'utf8'))
  // Pasta copiada com cp -r traz o estado da original: as portas e os processos não são desta.
  return estado.raiz === raiz ? estado : undefined
}

export function gravarEstado(estado) {
  fs.mkdirSync(pastaLocal, { recursive: true })
  fs.writeFileSync(arquivoDeEstado, `${JSON.stringify({ raiz, ...estado }, null, 2)}\n`)
}

function escutar(porta, host) {
  return new Promise((ok) => {
    const servidor = net.createServer()
    servidor.once('error', (e) => ok(e.code === 'EAFNOSUPPORT' || e.code === 'EADDRNOTAVAIL'))
    servidor.listen({ port: porta, host, exclusive: true }, () => servidor.close(() => ok(true)))
  })
}

/** Livre em todos os endereços: no macOS, 0.0.0.0 aceita uma porta já ocupada em 127.0.0.1. */
async function portaLivre(porta) {
  for (const host of ['127.0.0.1', '::1', '0.0.0.0', '::']) if (!(await escutar(porta, host))) return false
  return true
}

const FAIXAS = { api: 4200, web: 5200, banco: 15200 }
const VAGAS = 700

/** Mantém as portas da última subida; se alguma foi tomada, procura a próxima vaga livre. */
export async function escolherPortas(anteriores) {
  const livres = async (portas) => (await Promise.all(Object.values(portas).map(portaLivre))).every(Boolean)
  if (anteriores && (await livres(anteriores))) return anteriores
  const inicio = parseInt(hash.slice(0, 8), 16) % VAGAS
  for (let i = 0; i < VAGAS; i++) {
    const vaga = (inicio + i) % VAGAS
    const portas = Object.fromEntries(Object.entries(FAIXAS).map(([nome, base]) => [nome, base + vaga]))
    if (await livres(portas)) return portas
  }
  throw new Error('Nenhuma porta livre encontrada.')
}

export function urlDoBanco(portas, banco = 'balcao') {
  return `postgresql://balcao:balcao@127.0.0.1:${portas.banco}/${banco}`
}

export function compose(args, portas) {
  const r = spawnSync('docker', ['compose', '-p', projeto, '-f', path.join(raiz, 'docker-compose.yml'), ...args], {
    cwd: raiz,
    encoding: 'utf8',
    env: { ...process.env, BALCAO_DB_PORT: String(portas?.banco ?? 1) },
  })
  if (r.error?.code === 'ENOENT') throw new Error('Docker não encontrado. Instale o Docker e tente de novo.')
  if (r.status !== 0) throw new Error(`docker compose ${args[0]} falhou:\n${(r.stderr || r.stdout).trim()}`)
  return r.stdout
}

/** Processos vivos do grupo, só se algum for mesmo desta cópia: o sistema recicla números de processo. */
function vivosDoGrupo(grupo) {
  const { stdout } = spawnSync('ps', ['-axww', '-o', 'pid=,pgid=,stat=,command='], { encoding: 'utf8', maxBuffer: 1 << 26 })
  const linhas = stdout
    .split('\n')
    .map((l) => l.trim().match(/^(\d+)\s+(\d+)\s+(\S+)\s+(.*)$/))
    .filter((m) => m && Number(m[2]) === grupo && !m[3].startsWith('Z'))
  return linhas.some((m) => m[4].includes(`${raiz}/`)) ? linhas.length : 0
}

export const estaVivo = (grupo) => vivosDoGrupo(grupo) > 0

export async function pararProcessos(processos = {}) {
  const grupos = Object.values(processos).filter(estaVivo)
  const sinal = (s) => {
    for (const g of grupos.filter(estaVivo)) {
      try {
        process.kill(-g, s)
      } catch {
        // já terminou
      }
    }
  }
  sinal('SIGTERM')
  for (let i = 0; i < 50 && grupos.some(estaVivo); i++) await new Promise((ok) => setTimeout(ok, 100))
  sinal('SIGKILL')
  return grupos.length
}
