// Regra P3: a documentação para agentes não mente. Todo comando e todo caminho entre
// crases no AGENTS.md e em docs/agentes/ precisa existir.
import fs from 'node:fs'
import path from 'node:path'

const LIMITE_DO_INDICE = 60
// Criado pela subida e ignorado pelo Git: não existe num clone que nunca subiu.
const GERADOS = ['.balcao', 'node_modules']

function conferirTrecho(raiz, trecho) {
  const existe = (p) => fs.existsSync(path.join(raiz, p))
  // Variáveis antes do comando (API_URL=<API>) não fazem parte dele.
  const palavras = trecho.split(/\s+/).filter((p, i, todas) => !(/^[A-Z_]+=/.test(p) && todas.slice(0, i).every((q) => /^[A-Z_]+=/.test(q))))
  if (['node', 'bash', 'sh'].includes(palavras[0]) && palavras[1] && !palavras[1].startsWith('-')) {
    return existe(palavras[1]) ? undefined : `o comando "${trecho}" chama ${palavras[1]}, que não existe`
  }
  if (palavras[0] === 'npm') {
    const pasta = trecho.match(/--prefix[ =](\S+)/)?.[1]
    if (!pasta) return `o comando "${trecho}" precisa dizer a pasta com --prefix`
    if (!existe(`${pasta}/package.json`)) return `o comando "${trecho}" usa a pasta ${pasta}, que não tem package.json`
    const roteiro = palavras[1] === 'run' ? palavras[2] : palavras[1] === 'test' ? 'test' : undefined
    const { scripts = {} } = JSON.parse(fs.readFileSync(path.join(raiz, pasta, 'package.json'), 'utf8'))
    return roteiro && !scripts[roteiro] ? `o script "${roteiro}" não existe em ${pasta}/package.json` : undefined
  }
  if (palavras.length > 1 || /^[a-z]+:\/\/|[<>@]/.test(trecho)) return undefined
  if (!/^[.\w-]+(\/[\w.*-]+)*\/?$/.test(trecho) || !/\/|\.(md|mjs|json|yml|ts|tsx|sh)$/.test(trecho)) return undefined
  const caminho = trecho.split('*')[0]
  if (GERADOS.some((g) => caminho.split('/').includes(g))) return undefined
  return existe(caminho) ? undefined : `o caminho "${trecho}" não existe`
}

export function verificarDocumentos(raiz) {
  const linhas = []
  const falha = (arquivo, detalhe) => linhas.push({ id: 'P3', arquivo, detalhe })
  const pasta = path.join(raiz, 'docs/agentes')
  const detalhes = fs.existsSync(pasta) ? fs.readdirSync(pasta).filter((f) => f.endsWith('.md')).map((f) => `docs/agentes/${f}`) : []
  for (const arquivo of ['AGENTS.md', ...detalhes]) {
    if (!fs.existsSync(path.join(raiz, arquivo))) {
      falha(arquivo, 'não existe')
      continue
    }
    const texto = fs.readFileSync(path.join(raiz, arquivo), 'utf8')
    const total = texto.trimEnd().split('\n').length
    if (arquivo === 'AGENTS.md' && total > LIMITE_DO_INDICE) falha(arquivo, `tem ${total} linhas; o limite é ${LIMITE_DO_INDICE}, mova o detalhe para docs/agentes/`)
    const emBloco = [...texto.matchAll(/```\w*\n([\s\S]*?)```/g)].flatMap((m) => m[1].split('\n').map((l) => l.replace(/\s+#.*$/, '').trim()))
    const emLinha = [...texto.replace(/```[\s\S]*?```/g, '').matchAll(/`([^`\n]+)`/g)].map((m) => m[1].trim())
    for (const trecho of new Set([...emBloco, ...emLinha].filter(Boolean))) {
      const problema = conferirTrecho(raiz, trecho)
      if (problema) falha(arquivo, problema)
    }
  }
  const claude = path.join(raiz, 'CLAUDE.md')
  if (!fs.existsSync(claude) || !fs.readFileSync(claude, 'utf8').includes('AGENTS.md')) falha('CLAUDE.md', 'precisa apontar para o AGENTS.md')
  return linhas
}
