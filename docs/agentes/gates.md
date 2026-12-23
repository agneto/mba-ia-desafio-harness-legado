# Gates

`node scripts/gates.mjs` roda tudo em paralelo, não para na primeira falha e termina com uma linha por
violação: `ID arquivo - detalhe`. O hook em `.githooks/pre-commit` roda as mesmas regras.

| Regra | O que barra | Ferramenta |
|---|---|---|
| G1 | erro de tipo em `api/` e `web/` | `tsc` |
| G2 | erro ou aviso de lint, `any`, nome sem uso, supressão | ESLint, `harness/eslint.config.mjs` |
| G3 | teste unitário falhando ou `.only` esquecido | Vitest |
| G4 a G8 | import que atravessa camada e variável de ambiente fora da configuração | `harness/regras.mjs` |
| G9 | import circular, inclusive só de tipo | `harness/regras.mjs` |
| G10 | arquivo, export, tipo ou dependência sem uso | knip, `harness/knip.api.json` e `harness/knip.web.json` |
| P1 | endereço ou pasta fixa fora da configuração | `harness/regras.mjs` |
| P2 | `@prisma/client` fora dos repositórios | `harness/regras.mjs` |
| P3 | comando ou caminho inexistente na documentação para agentes, índice acima de 60 linhas | `harness/documentos.mjs` |

## Por que as regras próprias existem

- **P1.** O Balcão tinha a porta da API escrita em três arquivos do front, a origem do CORS e a pasta de
  anexos fixas. Com isso, a segunda cópia falava com a API da primeira, sem erro nenhum.
- **P2.** O worker criava a própria conexão com o banco, por fora dos repositórios. G4 só protege
  `api/src/http/`; esta regra vale para a API inteira.
- **P3.** O CLAUDE.md antigo mandava rodar um comando que não existe e citava pastas que nunca existiram.

## Mudar uma regra

1. Mude a regra e ponha em `harness/violacoes/` um exemplo no formato do `kit-gates/README.md`.
2. Com o `git status` limpo, confira que as regras ainda mordem:

```bash
bash kit-gates/verificar.sh . "node scripts/gates.mjs"
node scripts/testar-gates.mjs
```

Os dois aceitam uma regra no fim, para rodar só os exemplos dela.
