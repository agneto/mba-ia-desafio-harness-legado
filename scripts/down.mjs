// Uso: node scripts/down.mjs [--apagar-dados]
// Encerra só o que a subida desta cópia iniciou. Banco e anexos ficam guardados, salvo com --apagar-dados.
import fs from 'node:fs'
import { compose, gravarEstado, lerEstado, pararProcessos, pastaDeAnexos, projeto } from './lib/copia.mjs'

const apagar = process.argv.includes('--apagar-dados')
try {
  const estado = lerEstado()
  const parados = await pararProcessos(estado?.processos)
  if (estado) gravarEstado({ ...estado, processos: {} })
  compose(['down', '--remove-orphans', ...(apagar ? ['--volumes'] : [])], estado?.portas)
  if (apagar) fs.rmSync(pastaDeAnexos, { recursive: true, force: true })
  console.log(`Balcão fora do ar (${projeto}): ${parados} processo(s) e o banco encerrados${apagar ? ', dados apagados' : ', dados mantidos'}.`)
} catch (e) {
  console.error(`A descida falhou: ${e.message}`)
  process.exitCode = 1
}
