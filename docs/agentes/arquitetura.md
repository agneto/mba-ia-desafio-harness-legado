# Arquitetura: onde pôr cada coisa

```
api/src/main.ts                 lê a configuração, monta os serviços e sobe o Express
api/src/jobs/triage-worker.ts   processo separado: classifica os chamados pendentes
api/src/config/                 um arquivo por assunto; cada um valida só as suas variáveis
api/src/domain/                 tipos e AppError; não importa outra camada
api/src/http/                   rotas, autenticação e tradução de erro em status
api/src/services/               regra de negócio; api/src/services/index.ts liga serviço e repositório
api/src/repositories/           acesso ao banco, com o Prisma
api/src/integrations/           cliente de IA, real e fake
web/src/api/                    chamadas à API e os tipos do front
web/src/pages/                  telas
```

O pedido anda em um sentido: rota → serviço → repositório.

## Receitas

**Rota nova.** Crie a função no serviço, com teste. Na rota, chame o serviço dentro de `asyncHandler`
e pegue o usuário com `currentUser(res)`. Recurso novo ganha um arquivo em `api/src/http/routes/`,
registrado em `api/src/http/app.ts`.

**Erro novo.** Acrescente o código em `api/src/domain/errors.ts`. O TypeScript obriga a dar um status
a ele em `api/src/http/errors.ts`.

**Consulta nova.** Vai em um repositório de `api/src/repositories/`, que devolve tipos de `api/src/domain/`.
O serviço recebe o repositório pelo construtor, e o teste passa um falso.

**Variável de ambiente nova.** Declare em um arquivo de `api/src/config/` e passe o valor em
`scripts/up.mjs`. Se for endereço ou caminho, não dê valor padrão: padrão é o que duas cópias dividem.

**Mudança no banco.** Edite `api/prisma/schema.prisma`, crie uma pasta nova em `api/prisma/migrations/`
com o SQL e rode a subida, que aplica a migration e gera o cliente. Não edite migration já aplicada.

**Tipo usado pelo front.** Declare em `web/src/api/`. Repetir o tipo é de propósito: o contrato
entre os dois é o HTTP, e a suíte `blackbox/` é quem o confere.
