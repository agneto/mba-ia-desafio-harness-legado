# Registro de incidentes

Erros reais de agentes neste repositório. Cada um termina em uma mudança no harness, e não em um "tomar mais cuidado".

**Como registrar:** o que aconteceu, por que ninguém viu, qual gate, hook, script ou documento mudou para não repetir e o hash do commit dessa mudança. Se der, inclua um exemplo em `harness/violacoes/`, que roda com `node scripts/testar-gates.mjs`.

Os três aconteceram com o Claude Code, ao construir os gates deste desafio. Os exemplos do `kit-gates/` já passavam, 19 de 19. Os erros só apareceram quando 132 violações, com outras formas de escrever a mesma coisa, foram plantadas de uma vez: 18 escaparam.

## 1. A regra G5 estava meio cega no front

- **O que aconteceu:** o agente escreveu a G5 para reconhecer a variável de ambiente pelo tipo, o que deveria pegar qualquer forma de leitura. Na API funcionava. No front, `const { env } = import.meta` passava, e o gate dizia "ok".
- **Causa:** o compilador foi aberto sem o caminho do `tsconfig.json`. Rodando da raiz, ele não achava os tipos do Vite, e o tipo procurado nunca aparecia. A leitura direta, `import.meta.env.X`, era pega por outra parte da regra e escondia o defeito.
- **Mudança no harness:** `harness/regras.mjs` informa o `tsconfig.json` ao compilador. O exemplo `I1` garante que a forma desestruturada é barrada.
- **Commit:** `e61bf08750`

## 2. As regras de camada só conheciam os imports que o agente lembrou

- **O que aconteceu:** o agente deu as regras por prontas com uma lista de formas de import. Ficaram de fora o tipo global `Express.Request`, que chega sem import, o `import.meta.glob` apontando para `api/`, `/// <reference>`, `new URL(...)` e `createRequire`. Na G10, escapavam a etiqueta `@public`, que faz o knip calar, a dependência opcional e arquivos fora de `src/`.
- **Causa:** o agente testou as regras só com os exemplos do kit, que são os casos mais comuns.
- **Mudança no harness:** `harness/regras.mjs` e a configuração do knip cobrem essas formas. Os exemplos `I2-a` e `I2-b` ficam no repositório.
- **Commit:** `f154e83ee2`

## 3. O gate de testes reprovava sem dizer qual arquivo, e o primeiro conserto não funcionou

- **O que aconteceu:** um erro lançado fora do teste, em um timer, reprova o Vitest sem reprovar teste nenhum. O gate mostrava só `G3 api/`, sem o arquivo. O agente passou a procurar o nome do arquivo na saída do Vitest e seguiu em frente. Rodado de novo, o caso ainda escapava.
- **Causa:** com o relatório em JSON sozinho, o Vitest não imprime esse erro em lugar nenhum. O conserto lia um texto que não existia.
- **Mudança no harness:** `scripts/gates.mjs` pede também o relatório em texto, de onde sai o arquivo. O exemplo `I3` reproduz o caso.
- **Commit:** `affc5f5398`
