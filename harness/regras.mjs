// Regras de fronteira lidas da árvore sintática (AST) do TypeScript: G4 a G9, P1 e P2.
// Uma ferramenta só para todas porque import de tipo, import() dinâmico, require,
// export ... from e import('x').T precisam contar igual em todas elas.
import fs from 'node:fs'
import path from 'node:path'
import ts from 'typescript'

const EXTENSOES = /\.(ts|tsx|mts|cts|js|jsx|mjs|cjs)$/

function listar(dir) {
  if (!fs.existsSync(dir)) return []
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((item) => {
    const alvo = path.join(dir, item.name)
    if (item.isDirectory()) return item.name === 'node_modules' || alvo.endsWith('/web/dist') ? [] : listar(alvo)
    return EXTENSOES.test(item.name) ? [alvo] : []
  })
}

function criarPrograma(raiz, pacote) {
  const arquivo = path.join(raiz, pacote, 'tsconfig.json')
  const { config } = ts.readConfigFile(arquivo, ts.sys.readFile)
  const { options } = ts.parseJsonConfigFileContent(config, ts.sys, path.dirname(arquivo), undefined, arquivo)
  // No front, a G8 vale para a pasta inteira, com o vite.config.ts junto.
  const arquivos = listar(path.join(raiz, pacote, pacote === 'web' ? '' : 'src'))
  const programa = ts.createProgram(arquivos, { ...options, noEmit: true, allowJs: true })
  return { arquivos, options, programa, checker: programa.getTypeChecker() }
}

const texto = (n) => (n && ts.isStringLiteralLike(n) ? n.text : undefined)

/** Texto do módulo citado pelo nó, em qualquer forma de import. */
function especificador(no) {
  if (ts.isImportDeclaration(no) || ts.isExportDeclaration(no)) return texto(no.moduleSpecifier)
  if (ts.isExternalModuleReference(no)) return texto(no.expression)
  if (ts.isImportTypeNode(no)) return ts.isLiteralTypeNode(no.argument) ? texto(no.argument.literal) : undefined
  // Express.Request é um tipo global: chega sem import nenhum.
  if (ts.isQualifiedName(no) && ts.isIdentifier(no.left) && no.left.text === 'Express') return 'express'
  // new URL('../x.ts', import.meta.url)
  if (ts.isNewExpression(no) && no.expression.getText() === 'URL' && no.arguments?.length === 2) return texto(no.arguments[0])
  if (ts.isCallExpression(no)) {
    const alvo = no.expression
    const importa =
      alvo.kind === ts.SyntaxKind.ImportKeyword ||
      // Qualquer função chamada só com um texto: cobre require e o que sai de createRequire.
      (ts.isIdentifier(alvo) && no.arguments.length === 1) ||
      (ts.isPropertyAccessExpression(alvo) && ts.isIdentifier(alvo.expression) && alvo.expression.text === 'require')
    return importa ? texto(no.arguments[0]) : undefined
  }
  return undefined
}

/** Um nó pode citar vários módulos: import.meta.glob aceita lista. */
function especificadores(no) {
  if (ts.isCallExpression(no) && ts.isPropertyAccessExpression(no.expression) && ts.isMetaProperty(no.expression.expression)) {
    const [primeiro] = no.arguments
    return (primeiro && ts.isArrayLiteralExpression(primeiro) ? [...primeiro.elements] : [primeiro]).map(texto).filter(Boolean)
  }
  const modulo = especificador(no)
  return modulo === undefined ? [] : [modulo]
}

function lerImports(raiz, pacote, { arquivos, options, programa }) {
  const imports = new Map()
  for (const arquivo of arquivos) {
    const fonte = programa.getSourceFile(arquivo)
    const lista = []
    const anotar = (modulo) => {
        const achado = ts.resolveModuleName(modulo, arquivo, options, ts.sys).resolvedModule?.resolvedFileName
        const relativo = modulo.startsWith('.')
          ? path.resolve(path.dirname(arquivo), modulo)
          : modulo.startsWith('/') // no Vite, "/" é a raiz do pacote
            ? path.join(raiz, pacote, modulo)
            : undefined
        const alvo = achado && !achado.includes('/node_modules/') ? path.resolve(achado) : relativo
        lista.push({ modulo, alvo: alvo && path.relative(raiz, alvo).split(path.sep).join('/') })
    }
    const visitar = (no) => {
      especificadores(no).forEach(anotar)
      ts.forEachChild(no, visitar)
    }
    visitar(fonte)
    // /// <reference types="x" /> e /// <reference path="x" />
    for (const r of fonte.typeReferenceDirectives) anotar(r.fileName)
    for (const r of fonte.referencedFiles) anotar(r.fileName.startsWith('.') ? r.fileName : `./${r.fileName}`)
    imports.set(path.relative(raiz, arquivo).split(path.sep).join('/'), lista)
  }
  return imports
}

const ehPacote = (modulo, ...nomes) => nomes.some((n) => modulo === n || modulo.startsWith(`${n}/`))
const dentro = (alvo, pasta) => alvo !== undefined && (alvo === pasta || alvo.startsWith(`${pasta}/`))

/** Fronteiras por import: uma linha da tabela por regra. */
const FRONTEIRAS = [
  {
    id: 'G4',
    onde: (a) => dentro(a, 'api/src/http'),
    proibe: ({ modulo, alvo }) => ehPacote(modulo, '@prisma/client', '.prisma/client') || dentro(alvo, 'api/src/repositories'),
    dica: 'a rota recebe o serviço pronto; quem fala com o banco é o repositório, chamado pelo serviço',
  },
  {
    id: 'G6',
    onde: (a) => dentro(a, 'api/src/services'),
    proibe: ({ modulo, alvo }) =>
      ehPacote(modulo, 'express', 'multer', '@types/express', '@types/multer', 'express-serve-static-core') ||
      dentro(alvo, 'api/src/http'),
    dica: 'passe valores simples ao serviço e lance AppError (api/src/domain/errors.ts)',
  },
  {
    id: 'G7',
    onde: (a) => dentro(a, 'api/src') && !dentro(a, 'api/src/integrations'),
    proibe: ({ modulo }) => ehPacote(modulo, 'openai'),
    dica: 'use as funções de api/src/integrations/ai-client.ts',
  },
  {
    id: 'G8',
    onde: (a) => dentro(a, 'web'),
    proibe: ({ modulo, alvo }) => dentro(alvo, 'api') || ehPacote(modulo, 'balcao-api'),
    dica: 'o front declara os próprios tipos em web/src/api/',
  },
  {
    id: 'P2',
    onde: (a) => dentro(a, 'api/src') && !dentro(a, 'api/src/repositories'),
    proibe: ({ modulo }) => ehPacote(modulo, '@prisma/client', '.prisma/client'),
    dica: 'só api/src/repositories/ conhece o Prisma; os tipos ficam em api/src/domain/',
  },
]

/** Tira parênteses, "as", "satisfies" e "!" de volta da expressão. */
function semDisfarce(no) {
  while (ts.isParenthesizedExpression(no) || ts.isAsExpression(no) || ts.isSatisfiesExpression(no) || ts.isNonNullExpression(no) || ts.isTypeAssertionExpression(no)) no = no.expression
  return no
}

/** G5: compara o tipo da expressão, então apelido, colchete e desestruturação também contam. */
function lerAmbiente(raiz, pacote, { arquivos, programa, checker }) {
  const nomeDoTipo = pacote === 'api' ? 'ProcessEnv' : 'ImportMetaEnv'
  const oQue = pacote === 'api' ? 'process.env' : 'import.meta.env'
  const linhas = []
  for (const arquivo of arquivos) {
    const nome = path.relative(raiz, arquivo).split(path.sep).join('/')
    if (!dentro(nome, `${pacote}/src`) || dentro(nome, `${pacote}/src/config`)) continue
    const fonte = programa.getSourceFile(arquivo)
    let achado
    const visitar = (no) => {
      if (achado) return
      const acesso =
        (ts.isPropertyAccessExpression(no) && no.name.text === 'env') ||
        (ts.isElementAccessExpression(no) && ts.isStringLiteralLike(no.argumentExpression) && no.argumentExpression.text === 'env')
      const base = acesso ? semDisfarce(no.expression) : undefined
      const sintatico =
        base &&
        (pacote === 'api'
          ? /(^|\.)process$/.test(base.getText(fonte))
          : ts.isMetaProperty(base))
      const tipado =
        (ts.isExpression(no) || ts.isBindingElement(no)) &&
        checker.getTypeAtLocation(no).getSymbol()?.getName() === nomeDoTipo
      if (sintatico || tipado) achado = fonte.getLineAndCharacterOfPosition(no.getStart(fonte)).line + 1
      else ts.forEachChild(no, visitar)
    }
    visitar(fonte)
    if (achado) linhas.push({ id: 'G5', arquivo: nome, detalhe: `linha ${achado}: ${oQue} só pode ser lido em ${pacote}/src/config/` })
  }
  return linhas
}

/** G9: componentes fortemente conexos (Tarjan). Import só de tipo também fecha ciclo. */
function lerCiclos(imports) {
  const linhas = []
  const indice = new Map()
  const menor = new Map()
  const pilha = []
  const visitar = (no) => {
    indice.set(no, indice.size)
    menor.set(no, indice.get(no))
    pilha.push(no)
    const vizinhos = imports.get(no).map((i) => i.alvo).filter((a) => imports.has(a))
    for (const v of vizinhos) {
      if (!indice.has(v)) {
        visitar(v)
        menor.set(no, Math.min(menor.get(no), menor.get(v)))
      } else if (pilha.includes(v)) menor.set(no, Math.min(menor.get(no), indice.get(v)))
    }
    if (menor.get(no) !== indice.get(no)) return
    const grupo = pilha.splice(pilha.indexOf(no))
    if (grupo.length === 1 && !vizinhos.includes(no)) return
    grupo.sort()
    for (const arquivo of grupo) {
      const outros = grupo.filter((g) => g !== arquivo)
      linhas.push({ id: 'G9', arquivo, detalhe: outros.length ? `ciclo com ${outros.join(', ')}` : 'importa a si mesmo' })
    }
  }
  for (const no of imports.keys()) if (!indice.has(no)) visitar(no)
  return linhas
}

/** P1: endereço fixo impede duas cópias no ar. Só api/src/config/ e web/src/config/ conhecem endereço. */
const ENDERECO_FIXO = /\b(localhost|127\.0\.0\.1|0\.0\.0\.0)(:\d+)?|\[::1\]|^\/(tmp|var\/tmp)(\/|$)/
function lerEnderecos(raiz, pacote, { arquivos, programa }) {
  const linhas = []
  for (const arquivo of arquivos) {
    const nome = path.relative(raiz, arquivo).split(path.sep).join('/')
    if (dentro(nome, `${pacote}/src/config`)) continue
    const fonte = programa.getSourceFile(arquivo)
    const visitar = (no) => {
      const texto = ts.isStringLiteralLike(no) || ts.isTemplateHead(no) || ts.isTemplateMiddleOrTemplateTail(no) || ts.isJsxText(no) ? no.text : ''
      const achado = texto.match(ENDERECO_FIXO)
      if (achado) {
        const linha = fonte.getLineAndCharacterOfPosition(no.getStart(fonte)).line + 1
        linhas.push({ id: 'P1', arquivo: nome, detalhe: `linha ${linha}: endereço fixo "${achado[0]}"; leia de ${pacote}/src/config/` })
      }
      ts.forEachChild(no, visitar)
    }
    visitar(fonte)
  }
  return linhas
}

/** G10: o que o knip não acusa: arquivo que não é código, dependência opcional e etiqueta que esconde export. */
function lerSobras(raiz, pacote, { arquivos, programa }, imports) {
  const linhas = []
  const citados = [...imports.values()].flat()
  const src = path.join(raiz, pacote, 'src')
  for (const item of fs.readdirSync(src, { recursive: true, withFileTypes: true })) {
    const nome = path.relative(raiz, path.join(item.parentPath, item.name)).split(path.sep).join('/')
    if (item.isDirectory() || item.name.startsWith('.') || EXTENSOES.test(item.name)) continue
    if (!citados.some((c) => c.alvo?.replace(/\?.*$/, '') === nome)) linhas.push({ id: 'G10', arquivo: nome, detalhe: 'arquivo sem uso' })
  }
  const manifesto = JSON.parse(fs.readFileSync(path.join(raiz, pacote, 'package.json'), 'utf8'))
  for (const dep of Object.keys({ ...manifesto.optionalDependencies, ...manifesto.peerDependencies })) {
    if (!citados.some((c) => ehPacote(c.modulo, dep))) linhas.push({ id: 'G10', arquivo: `${pacote}/package.json`, detalhe: `dependência sem uso: ${dep}` })
  }
  for (const arquivo of arquivos) {
    const etiqueta = programa.getSourceFile(arquivo).text.match(/\/\*\*(?:(?!\*\/)[\s\S])*?@(public|beta|alias|internal)\b/)
    if (etiqueta) linhas.push({ id: 'G10', arquivo: path.relative(raiz, arquivo).split(path.sep).join('/'), detalhe: `a etiqueta @${etiqueta[1]} esconde export sem uso; remova` })
  }
  return linhas
}

export function verificarRegras(raiz) {
  const linhas = []
  for (const pacote of ['api', 'web']) {
    const projeto = criarPrograma(raiz, pacote)
    const imports = lerImports(raiz, pacote, projeto)
    for (const [arquivo, lista] of imports) {
      for (const regra of FRONTEIRAS) {
        if (!regra.onde(arquivo)) continue
        const proibidos = [...new Set(lista.filter(regra.proibe).map((i) => i.modulo))]
        if (proibidos.length) linhas.push({ id: regra.id, arquivo, detalhe: `importa ${proibidos.join(', ')}; ${regra.dica}` })
      }
    }
    linhas.push(...lerAmbiente(raiz, pacote, projeto), ...lerCiclos(imports), ...lerSobras(raiz, pacote, projeto, imports), ...lerEnderecos(raiz, pacote, projeto))
  }
  return linhas
}
