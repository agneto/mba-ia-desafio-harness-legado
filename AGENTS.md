# Balcão: porta de entrada para agentes

Central de chamados: API (Express + Prisma), worker de triagem (IA fake por padrão) e front (React + Vite).
Este arquivo é o índice. Abra o detalhe só quando a tarefa pedir.

## Comandos (na raiz do repositório)

| Para | Comando |
|---|---|
| Subir tudo, ou reiniciar | `node scripts/up.mjs` |
| Derrubar esta cópia | `node scripts/down.mjs` |
| Rodar todos os gates | `node scripts/gates.mjs` |
| Rodar só algumas regras | `node scripts/gates.mjs G1 G2` |
| Testar a API por fora (com a cópia no ar) | `node scripts/caixa-preta.mjs` |

A subida instala, migra, carrega a seed, liga o hook do Git e mostra os endereços **desta cópia**.
Eles ficam em `.balcao/ambiente.json`. Cada worktree tem portas, banco, anexos e worker próprios:
nunca suponha a porta e nunca mate um processo que você não iniciou.

## Contas da seed

- admin: `admin@balcao.dev` / `Admin@123`
- atendente: `agente@balcao.dev` / `Agente@123`
- cliente: `cliente@balcao.dev` / `Cliente@123`

## Fluxo de uma tarefa

1. Suba o ambiente e faça a mudança, com o teste ao lado do código (`api/src/services/ticket-service.test.ts` é o modelo).
2. Rode os gates até "Gates: OK". Cada linha traz a regra, o arquivo e o que fazer.
3. Mudou a API? Rode a caixa-preta: rotas, corpos, status e códigos de erro não mudam.
4. O commit roda os gates de novo. Não use `--no-verify`, comentário de supressão nem exclusão de arquivo.

## Regras de camada (verificadas pelos gates)

- `api/src/http/`: traduz HTTP e chama serviços. Não importa Prisma nem `api/src/repositories/` (G4).
- `api/src/services/`: regra de negócio. Não importa Express, multer nem `api/src/http/` (G6); lança `AppError`.
- `api/src/repositories/`: o único lugar com `@prisma/client` (P2).
- `api/src/integrations/`: o único lugar com `openai` (G7).
- `api/src/config/` e `web/src/config/`: os únicos que leem variável de ambiente (G5) e conhecem endereço (P1).
- `web/src/`: não importa nada de `api/`, nem tipo (G8).
- Import só de tipo conta em todas elas. Sem ciclo (G9), sem código ou dependência sem uso (G10).

## Onde está o detalhe

- `docs/agentes/arquitetura.md`: onde pôr cada coisa, com receitas (rota, variável, migration).
- `docs/agentes/ambiente.md`: worktrees, logs, dados e problemas comuns.
- `docs/agentes/gates.md`: cada regra, a ferramenta e como mudar ou testar uma regra.
- `docs/incidentes.md`: erros que agentes já cometeram aqui. Errou de um jeito novo? Mude o harness e registre.
