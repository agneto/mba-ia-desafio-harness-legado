# Balcão

Central de chamados. Clientes abrem chamados, uma IA faz a triagem em segundo plano, atendentes assumem, respondem e resolvem, e o admin acompanha as estatísticas.

- `api/`: API em Express + Prisma e o worker de triagem.
- `web/`: front em React + Vite.
- `blackbox/`: testes caixa-preta, o contrato da API.
- `scripts/`, `harness/` e `.githooks/`: subida, descida, gates e hook.

Agentes começam pelo [AGENTS.md](AGENTS.md).

## Como rodar

**Pré-requisitos:** Linux ou macOS, Git, Node.js LTS (22.13 ou mais novo) e Docker com `docker compose`, no ar.

| Para | Comando, na raiz |
|---|---|
| Subir | `node scripts/up.mjs` |
| Derrubar, mantendo os dados | `node scripts/down.mjs` |
| Derrubar e apagar banco e anexos | `node scripts/down.mjs --apagar-dados` |
| Rodar os gates | `node scripts/gates.mjs` |

A subida instala as dependências, sobe o Postgres, migra, carrega a seed, inicia API, worker e front e ativa o hook do Git. Não há outro passo, e rodar de novo com tudo no ar funciona. No fim ela informa os endereços do front e da API, o banco, a pasta de anexos e a de logs:

```
Balcão no ar (/caminho/copia-a)
  Front:    http://localhost:5416
  API:      http://localhost:4416
  Banco:    postgresql://balcao:balcao@127.0.0.1:15416/balcao
  Anexos:   /caminho/copia-a/.balcao/anexos
```

As portas mudam de uma cópia para outra. Os mesmos dados ficam em `.balcao/ambiente.json`.

Para ter duas cópias no ar ao mesmo tempo:

```bash
git worktree add ../copia-b
cd ../copia-b
node scripts/up.mjs
```

A IA roda em modo fake por padrão, sem chave. Com a cópia no ar, `node scripts/caixa-preta.mjs` roda a suíte `blackbox/` contra ela e `node scripts/integracao.mjs` roda os testes de integração.

## Contas da seed

| Papel | E-mail | Senha |
|---|---|---|
| admin | `admin@balcao.dev` | `Admin@123` |
| atendente | `agente@balcao.dev` | `Agente@123` |
| cliente | `cliente@balcao.dev` | `Cliente@123` |

## Gates

`node scripts/gates.mjs` roda todas as verificações, sem parar na primeira falha, e termina com uma linha por violação, no formato `G4 api/src/http/routes/stats.ts - detalhe`. Sai com código diferente de zero se houver alguma. Para rodar só algumas regras: `node scripts/gates.mjs G1 G2`. O hook de pre-commit roda as mesmas regras sobre o que está no commit.

| Regra | O que garante | Ferramenta |
|---|---|---|
| G1 | `api/` e `web/` passam na checagem de tipos | `tsc` |
| G2 | lint sem erro nem aviso: sem `any` explícito, sem variável ou import sem uso | ESLint + typescript-eslint |
| G3 | os testes unitários passam | Vitest |
| G4 | `api/src/http/` não importa Prisma nem repositórios | `harness/regras.mjs` |
| G5 | variável de ambiente só é lida em `api/src/config/` e `web/src/config/` | `harness/regras.mjs` |
| G6 | serviços não importam Express, multer nem `http/` | `harness/regras.mjs` |
| G7 | `openai` só em `api/src/integrations/` | `harness/regras.mjs` |
| G8 | o front não importa nada de `api/` | `harness/regras.mjs` |
| G9 | não há import circular | `harness/regras.mjs` |
| G10 | não há arquivo, export, tipo nem dependência sem uso | knip + `harness/regras.mjs` |
| **P1** | nenhum endereço ou pasta fixa (`localhost`, `127.0.0.1`, `/tmp`) fora da configuração | `harness/regras.mjs` |
| **P2** | `@prisma/client` só em `api/src/repositories/`, na API inteira | `harness/regras.mjs` |
| **P3** | todo comando e caminho citado na documentação para agentes existe, e o `AGENTS.md` tem até 60 linhas | `harness/documentos.mjs` |

`harness/regras.mjs` lê a árvore sintática com o compilador do TypeScript, e não o texto: import de tipo, `import()`, `require` e `export ... from` contam igual.

### Por que as três regras próprias

- **P1:** o endereço da API estava escrito em três arquivos do front, e a pasta de anexos e a origem do CORS também eram fixas. A segunda cópia falaria com a API da primeira sem erro nenhum.
- **P2:** o worker abria a própria conexão com o banco, por fora dos repositórios. A G4 só olha para `api/src/http/`.
- **P3:** o `CLAUDE.md` antigo mandava rodar `npm run migrate`, que não existia, e descrevia pastas que nunca existiram.

### Como aplicar os exemplos de violação

Os exemplos ficam em `harness/violacoes/`, no formato do kit. Com o `git status` limpo:

```bash
node scripts/testar-gates.mjs
```

O comando usa o próprio `kit-gates/verificar.sh`: planta um exemplo por vez, confere se os gates acusam a regra e o arquivo e desfaz. Para uma regra só: `node scripts/testar-gates.mjs P1`. Os exemplos `P1` a `P3` são das regras próprias; os `I1` a `I3` repetem os casos do registro de incidentes. As violações da base rodam com `bash kit-gates/verificar.sh . "node scripts/gates.mjs"`.

## Decisões

**Isolamento das cópias.** O caminho da pasta gera um hash, e dele saem o nome do projeto Docker e a vaga de portas. Se alguma porta da vaga estiver ocupada, a subida usa a próxima livre e a guarda. Cada cópia tem o seu Postgres, em vez de um banco por cópia em um servidor comum: assim derrubar uma nunca afeta a outra. Anexos, logs e estado ficam em `.balcao/`, dentro da própria cópia. O código não tem endereço padrão: sem a variável, API e front param com uma mensagem, em vez de falar com a cópia errada. A descida só encerra os grupos de processos que a subida criou, e confere antes se o processo é mesmo desta pasta.

**Como as violações existentes foram corrigidas.** Nenhuma foi escondida.

- Erros de negócio viraram `AppError`, em `api/src/domain/errors.ts`, sem status HTTP. A tradução em status fica em `api/src/http/errors.ts`.
- As rotas recebem os serviços prontos. Estatísticas, saúde e sugestão de resposta ganharam serviço, e o worker passou a usar o repositório.
- O serviço de anexos recebe nome, tipo, tamanho e conteúdo, e não o objeto do multer.
- Os tipos que vinham do Prisma foram para `api/src/domain/`. O front tem os próprios tipos em `web/src/api/`.
- O ciclo entre chamados e notificação saiu com a mudança de `formatTicketRef` para o domínio.
- Código, exports e dependências sem uso foram apagados (`lodash`, `axios`, `legacy-sla.ts`).
- A API não mudou: além da caixa-preta, 100 requisições, com muitos casos de erro, foram comparadas entre a versão original e a nova, sem diferença.

**O que mudou na documentação para agentes.** O `CLAUDE.md` tinha mais de cem linhas de ordens, várias falsas ou perigosas: `kill -9` em quem estivesse na porta, `any` para não travar a entrega, comando e pastas inexistentes. O que era passo manual virou script, o que era regra virou gate, e o que era errado saiu. Ficou um índice curto, o `AGENTS.md`, para o qual o `CLAUDE.md` aponta, com o detalhe em `docs/agentes/`.

## Registro de incidentes

Os erros reais dos agentes, com a mudança no harness que impede a repetição de cada um: [docs/incidentes.md](docs/incidentes.md).
