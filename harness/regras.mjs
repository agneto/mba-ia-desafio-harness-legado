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
    if (item.isDirectory()) return item.name === 'node_modules' ? [] : listar(alvo)
    return EXTENSOES.test(item.name) ? [alvo] : []
  })
}

function criarPrograma(raiz, pacote) {
  const arquivo = path.join(raiz, pacote, 'tsconfig.json')
  const { config } = ts.readConfigFile(arquivo, ts.sys.readFile)
  const { options } = ts.parseJsonConfigFileContent(config, ts.sys, path.dirname(arquivo), undefined, arquivo)
  const arquivos = listar(path.join(raiz, pacote, 'src'))
  const programa = ts.createProgram(arquivos, { ...options, noEmit: true, allowJs: true })
  return { arquivos, options, programa, checker: programa.getTypeChecker() }
}

/** Texto do módulo citado pelo nó, em qualquer forma de import. */
function especificador(no) {
  const texto = (n) => (n && ts.isStringLiteralLike(n) ? n.text : undefined)
  if (ts.isImportDeclaration(no) || ts.isExportDeclaration(no)) return texto(no.moduleSpecifier)
  if (ts.isExternalModuleReference(no)) return texto(no.expression)
  if (ts.isImportTypeNode(no)) return ts.isLiteralTypeNode(no.argument) ? texto(no.argument.literal) : undefined
  if (ts.isCallExpression(no)) {
    const alvo = no.expression
    const importa =
      alvo.kind === ts.SyntaxKind.ImportKeyword ||
      (ts.isIdentifier(alvo) && alvo.text === 'require') ||
      // require.resolve, jest.mock/vi.mock não carregam para uso; só require.* interessa.
      (ts.isPropertyAccessExpression(alvo) && ts.isIdentifier(alvo.expression) && alvo.expression.text === 'require')
    return importa ? texto(no.arguments[0]) : undefined
  }
  return undefined
}

function lerImports(raiz, { arquivos, options, programa }) {
  const imports = new Map()
  for (const arquivo of arquivos) {
    const fonte = programa.getSourceFile(arquivo)
    const lista = []
    const visitar = (no) => {
      const modulo = especificador(no)
      if (modulo !== undefined) {
        const achado = ts.resolveModuleName(modulo, arquivo, options, ts.sys).resolvedModule?.resolvedFileName
        const relativo = modulo.startsWith('.') ? path.resolve(path.dirname(arquivo), modulo) : undefined
        const alvo = achado && !achado.includes('/node_modules/') ? path.resolve(achado) : relativo
        lista.push({ modulo, alvo: alvo && path.relative(raiz, alvo).split(path.sep).join('/') })
      }
      ts.forEachChild(no, visitar)
    }
    visitar(fonte)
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
    onde: (a) => dentro(a, 'web/src'),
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

/** G5: compara o tipo da expressão, então apelido, colchete e desestruturação também contam. */
function lerAmbiente(raiz, pacote, { arquivos, programa, checker }) {
  const nomeDoTipo = pacote === 'api' ? 'ProcessEnv' : 'ImportMetaEnv'
  const oQue = pacote === 'api' ? 'process.env' : 'import.meta.env'
  const linhas = []
  for (const arquivo of arquivos) {
    const nome = path.relative(raiz, arquivo).split(path.sep).join('/')
    if (dentro(nome, `${pacote}/src/config`)) continue
    const fonte = programa.getSourceFile(arquivo)
    let achado
    const visitar = (no) => {
      if (achado) return
      const acesso =
        (ts.isPropertyAccessExpression(no) && no.name.text === 'env') ||
        (ts.isElementAccessExpression(no) && ts.isStringLiteralLike(no.argumentExpression) && no.argumentExpression.text === 'env')
      const base = acesso ? no.expression : undefined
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

export function verificarRegras(raiz) {
  const linhas = []
  for (const pacote of ['api', 'web']) {
    const projeto = criarPrograma(raiz, pacote)
    const imports = lerImports(raiz, projeto)
    for (const [arquivo, lista] of imports) {
      for (const regra of FRONTEIRAS) {
        if (!regra.onde(arquivo)) continue
        const proibidos = [...new Set(lista.filter(regra.proibe).map((i) => i.modulo))]
        if (proibidos.length) linhas.push({ id: regra.id, arquivo, detalhe: `importa ${proibidos.join(', ')}; ${regra.dica}` })
      }
    }
    linhas.push(...lerAmbiente(raiz, pacote, projeto), ...lerCiclos(imports), ...lerEnderecos(raiz, pacote, projeto))
  }
  return linhas
}
