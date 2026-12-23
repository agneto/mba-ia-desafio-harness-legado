import { defineConfig } from 'vitest/config'

// DATABASE_URL vem de scripts/integracao.mjs e aponta para o banco de teste desta cópia.
export default defineConfig({
  test: {
    include: ['test/integration/**/*.test.ts'],
    fileParallelism: false,
  },
})
