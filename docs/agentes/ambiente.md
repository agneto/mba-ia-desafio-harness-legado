# Ambiente: uma cópia, um mundo

`node scripts/up.mjs` pode rodar quantas vezes for preciso. Se a cópia já está no ar, ele reinicia tudo
com as mesmas portas. API e worker recarregam sozinhos quando o código muda; suba de novo depois de mudar
dependência, migration, `scripts/up.mjs` ou variável de ambiente.

## O que é de cada cópia

| O quê | Como é isolado |
|---|---|
| Portas | vaga calculada do caminho da pasta; se estiver ocupada, a próxima livre |
| Banco | um Postgres por cópia (projeto Docker com o nome da pasta e um hash do caminho) |
| Anexos | `.balcao/anexos` |
| Logs | `.balcao/logs`, um arquivo para API, worker e front |
| Endereços | `.balcao/ambiente.json` |

## Trabalhar em paralelo

```bash
git worktree add ../balcao-tarefa -b tarefa
```

Dentro da pasta nova, rode a subida. Antes de remover a worktree, apague também o banco dela:

```bash
node scripts/down.mjs --apagar-dados
```

## Testes de integração

`node scripts/integracao.mjs`, com a cópia no ar, cria e migra o banco `balcao_test` e roda `api/test/integration/`.

## IA real

O padrão é o modo fake, sem chave. Para usar a OpenAI, passe `AI_MODE=openai` e `OPENAI_API_KEY` na
linha do comando de subida. Para forçar uma falha de triagem no modo fake, ponha `[falha-ia]` no título.

## Quando algo não sobe

- A subida mostra o fim do log de quem falhou. O log inteiro está em `.balcao/logs`.
- Docker fora do ar: abra o Docker e rode de novo.
- Chamado parado em "Em triagem": leia o log do worker.
- Dados estranhos: `node scripts/down.mjs --apagar-dados` e suba de novo.
